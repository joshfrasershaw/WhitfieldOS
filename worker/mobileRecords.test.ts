import { afterEach, describe, expect, it, vi } from 'vitest'
import { mobileRecords, updateMobileRecord } from './mobileRecords'
const id = '123e4567-e89b-12d3-a456-426614174000'
const url = (kind: string, more = '') =>
  new URL(
    'https://example.invalid/api/servicem8/mobile-records?kind=' +
      kind +
      '&id=' +
      id +
      more,
  )
const env = { SERVICEM8_API_KEY: 'test-key' }
afterEach(() => vi.unstubAllGlobals())
describe('mobile record reads', () => {
  it('rejects invalid record IDs without contacting provider', async () => {
    const fetcher = vi.fn()
    vi.stubGlobal('fetch', fetcher)
    const result = await mobileRecords(
      env,
      new URL('https://example.invalid/?kind=job&id=not-valid'),
    )
    expect(result.status).toBe(400)
    expect(fetcher).not.toHaveBeenCalled()
  })
  it('matches postcode with or without spaces and preserves continuation', async () => {
    const fetcher = vi.fn(async () =>
      Response.json([
        { uuid: id, name: 'Test Client', address: 'Example SY2 5QE' },
      ]),
    )
    vi.stubGlobal('fetch', fetcher)
    const result = await mobileRecords(env, url('clients', '&q=sy25qe'))
    expect(result.status).toBe(200)
    expect(result.data.clients).toEqual([
      {
        id,
        name: 'Test Client',
        address: 'Example SY2 5QE',
        billingAddress: '',
      },
    ])
  })
  it('finds a customer from a normalized UK contact number', async () => {
    const fetcher = vi.fn(async (input: string) => {
      const u = new URL(input)
      if (u.pathname.endsWith('/companycontact.json'))
        return Response.json([{ company_uuid: id, mobile: '+44 7700 900123' }])
      expect(u.searchParams.get('$filter')).toBe(
        "active eq 1 and uuid eq '" + id + "'",
      )
      return Response.json([{ uuid: id, name: 'Test Client' }])
    })
    vi.stubGlobal('fetch', fetcher)
    const result = await mobileRecords(env, url('clients', '&q=07700900123'))
    expect(result.status).toBe(200)
    expect(result.data.clients).toEqual([
      { id, name: 'Test Client', address: '', billingAddress: '' },
    ])
  })
  it('filters the inbox to SMS for the requested customer', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({
          messages: [
            {
              uuid: id,
              regarding_company_uuid: id,
              message_type: 'sms',
              message_text: 'Test message',
            },
            {
              uuid: id,
              regarding_company_uuid: id,
              message_type: 'email',
              message_text: 'Not SMS',
            },
            {
              uuid: id,
              regarding_company_uuid: 'other',
              message_type: 'sms',
              message_text: 'Other customer',
            },
          ],
          pagination: { has_more: false },
        }),
      ),
    )
    const result = await mobileRecords(env, url('messages'))
    expect(result.status).toBe(200)
    expect(result.data.messages).toEqual([
      expect.objectContaining({ message: 'Test message', clientId: id }),
    ])
  })
  it('calculates itemised net value and keeps the fixed job filter', async () => {
    const fetcher = vi.fn(async (input: string) => {
      expect(new URL(input).searchParams.get('$filter')).toBe(
        "active eq 1 and job_uuid eq '" + id + "'",
      )
      return Response.json([
        {
          uuid: id,
          job_uuid: id,
          name: 'Service',
          price: '125',
          quantity: '1',
        },
      ])
    })
    vi.stubGlobal('fetch', fetcher)
    const result = await mobileRecords(env, url('billing'))
    expect(result.status).toBe(200)
    expect(result.data.netPence).toBe(12500)
  })
  it('does not show a fabricated empty record when the provider throttles', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(null, { status: 429 })),
    )
    const result = await mobileRecords(env, url('billing'))
    expect(result.status).toBe(503)
    expect(result.data).toEqual({ error: 'servicem8_jobmaterial_429' })
  })
})

describe('mobile record edits', () => {
  const customer = '123e4567-e89b-12d3-a456-426614174001'
  const edit = (
    overrides: Record<string, unknown> = {},
    origin = 'https://example.invalid',
  ) =>
    new Request('https://example.invalid/api/servicem8/mobile-edit', {
      method: 'POST',
      headers: { Origin: origin, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind: 'contact',
        clientId: customer,
        recordId: id,
        field: 'email',
        previous: 'old@example.test',
        value: 'new@example.test',
        ...overrides,
      }),
    })
  it('updates only the selected contact field and verifies the provider value', async () => {
    let email = 'old@example.test'
    const fetcher = vi.fn(async (input: string, init?: RequestInit) => {
      if (init?.method === 'POST') {
        expect(input).toBe(
          'https://api.servicem8.com/api_1.0/companycontact/' + id + '.json',
        )
        expect(JSON.parse(String(init.body))).toEqual({
          email: 'new@example.test',
        })
        email = 'new@example.test'
        return new Response(null, { status: 200 })
      }
      return Response.json([{ uuid: id, company_uuid: customer, email }])
    })
    vi.stubGlobal('fetch', fetcher)
    expect(await updateMobileRecord(env, edit())).toEqual({
      status: 200,
      data: { saved: true, value: 'new@example.test' },
    })
    expect(fetcher).toHaveBeenCalledTimes(3)
  })
  it('rejects cross-origin writes, unknown fields and malformed email before provider access', async () => {
    const fetcher = vi.fn()
    vi.stubGlobal('fetch', fetcher)
    expect(
      (await updateMobileRecord(env, edit({}, 'https://other.invalid'))).status,
    ).toBe(403)
    expect(
      (await updateMobileRecord(env, edit({ field: 'active' }))).status,
    ).toBe(400)
    expect(
      (await updateMobileRecord(env, edit({ value: 'bad email' }))).status,
    ).toBe(400)
    expect(fetcher).not.toHaveBeenCalled()
  })
  it('refuses writes to a contact belonging to another customer', async () => {
    const fetcher = vi.fn(async () =>
      Response.json([
        { uuid: id, company_uuid: id, email: 'old@example.test' },
      ]),
    )
    vi.stubGlobal('fetch', fetcher)
    expect((await updateMobileRecord(env, edit())).status).toBe(404)
    expect(fetcher).toHaveBeenCalledTimes(1)
  })
  it('refuses stale edits before performing a write', async () => {
    const fetcher = vi.fn(async () =>
      Response.json([
        { uuid: id, company_uuid: customer, email: 'changed@example.test' },
      ]),
    )
    vi.stubGlobal('fetch', fetcher)
    expect((await updateMobileRecord(env, edit())).status).toBe(409)
    expect(fetcher).toHaveBeenCalledTimes(1)
  })
})

describe('job parity reads', () => {
  const other = '123e4567-e89b-12d3-a456-426614174001'
  it('prioritises outstanding jobs and then newest history', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json([
          {
            uuid: id,
            company_uuid: id,
            status: 'Completed',
            date: '2026-01-01',
          },
          {
            uuid: other,
            company_uuid: id,
            status: 'Work Order',
            date: '2025-01-01',
          },
        ]),
      ),
    )
    const r = await mobileRecords(env, url('history-ordered'))
    expect(r.status).toBe(200)
    expect(r.data.jobs).toEqual([
      expect.objectContaining({ id: other }),
      expect.objectContaining({ id }),
    ])
  })
  it('returns only PDF files for the requested job', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json([
          {
            uuid: id,
            related_object: 'job',
            related_object_uuid: id,
            file_type: '.pdf',
            attachment_name: 'Certificate',
          },
          {
            uuid: other,
            related_object: 'job',
            related_object_uuid: id,
            file_type: '.jpg',
          },
        ]),
      ),
    )
    const r = await mobileRecords(env, url('job-documents'))
    expect(r.status).toBe(200)
    expect(r.data.documents).toEqual([
      expect.objectContaining({ name: 'Certificate' }),
    ])
  })
  it('rejects notes belonging to another job', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json([
          {
            uuid: id,
            related_object: 'job',
            related_object_uuid: other,
            note: 'Private',
          },
        ]),
      ),
    )
    expect((await mobileRecords(env, url('job-notes'))).status).toBe(503)
  })
})

describe('draft job selling price edits', () => {
  const jobId = '123e4567-e89b-12d3-a456-426614174001'
  const editPrice = (value = '590') =>
    new Request('https://example.invalid/api/servicem8/mobile-edit', {
      method: 'POST',
      headers: {
        Origin: 'https://example.invalid',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        kind: 'job-price',
        clientId: jobId,
        recordId: id,
        field: 'price',
        previous: '199.00',
        value,
      }),
    })
  it('writes only draft line selling price and verifies the provider result', async () => {
    let price = '199.00'
    const fetcher = vi.fn(async (input: string, init?: RequestInit) => {
      if (new URL(input).pathname.endsWith('/job.json'))
        return Response.json([
          {
            uuid: jobId,
            status: 'Work Order',
            invoice_sent: 0,
            payment_processed: 0,
            payment_received: 0,
          },
        ])
      if (init?.method === 'POST') {
        expect(JSON.parse(String(init.body))).toEqual({
          job_uuid: jobId,
          quantity: '1',
          price: '590.00',
          displayed_amount: '590.00',
          displayed_amount_is_tax_inclusive: '0',
        })
        price = '590.00'
        return new Response(null, { status: 200 })
      }
      return Response.json([
        {
          uuid: id,
          job_uuid: jobId,
          price,
          quantity: '1',
          displayed_amount: price,
          displayed_amount_is_tax_inclusive: '0',
        },
      ])
    })
    vi.stubGlobal('fetch', fetcher)
    expect(await updateMobileRecord(env, editPrice())).toEqual({
      status: 200,
      data: { saved: true, value: '590.00' },
    })
    expect(fetcher).toHaveBeenCalledTimes(4)
  })
  it('rejects invalid prices and protects an issued invoice', async () => {
    const fetcher = vi.fn(async (input: string, init?: RequestInit) => {
      expect(init?.method).not.toBe('POST')
      if (new URL(input).pathname.endsWith('/job.json'))
        return Response.json([
          {
            uuid: jobId,
            status: 'Work Order',
            invoice_sent: 1,
            payment_processed: 0,
            payment_received: 0,
          },
        ])
      return Response.json([
        {
          uuid: id,
          job_uuid: jobId,
          price: '199.00',
          quantity: '1',
          displayed_amount: '199.00',
          displayed_amount_is_tax_inclusive: '0',
        },
      ])
    })
    vi.stubGlobal('fetch', fetcher)
    expect((await updateMobileRecord(env, editPrice('-1'))).status).toBe(400)
    expect(fetcher).not.toHaveBeenCalled()
    expect((await updateMobileRecord(env, editPrice())).status).toBe(409)
    expect(fetcher).toHaveBeenCalledTimes(2)
  })
})
