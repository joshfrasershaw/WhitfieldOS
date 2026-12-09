import { afterEach, describe, expect, it, vi } from 'vitest'
import { mobileRecords } from './mobileRecords'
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
