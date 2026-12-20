import { afterEach, describe, expect, it, vi } from 'vitest'
import { customerPassport, passportDocument } from './mobileRecords'
import worker from './index'
const customer = '11111111-1111-4111-8111-111111111111'
const other = '22222222-2222-4222-8222-222222222222'
const ownJob = '33333333-3333-4333-8333-333333333333'
const testJob = '44444444-4444-4444-8444-444444444444'
const otherJob = '55555555-5555-4555-8555-555555555555'
const cert = '66666666-6666-4666-8666-666666666666'
const internal = '77777777-7777-4777-8777-777777777777'
const foreign = '88888888-8888-4888-8888-888888888888'
const env = { SERVICEM8_API_KEY: 'test', PASSPORT_CUSTOMER_UUID: customer }
const jobs = [
  {
    uuid: ownJob,
    company_uuid: customer,
    status: 'Completed',
    job_description: 'Gas boiler service',
    work_done_description: 'Service complete',
    generated_job_id: '100',
    completion_date: '2026-02-01 12:00:00',
  },
  {
    uuid: testJob,
    company_uuid: customer,
    status: 'Quote',
    job_description: 'SYSTEM TESTING',
  },
  {
    uuid: otherJob,
    company_uuid: other,
    status: 'Completed',
    job_description: 'Oil boiler service',
  },
]
const documents = [
  {
    uuid: cert,
    related_object: 'job',
    related_object_uuid: ownJob,
    file_type: '.pdf',
    attachment_name: 'Gas Safety Certificate',
    attachment_source: 'FORM',
  },
  {
    uuid: internal,
    related_object: 'job',
    related_object_uuid: ownJob,
    file_type: '.pdf',
    attachment_name: 'Internal diary notes',
  },
  {
    uuid: foreign,
    related_object: 'job',
    related_object_uuid: otherJob,
    file_type: '.pdf',
    attachment_name: 'Warranty',
  },
]

function mockProvider() {
  const f = vi.fn(async (input: string) => {
    const u = new URL(input)
    if (u.pathname.endsWith('.file'))
      return new Response(null, {
        status: 302,
        headers: { Location: 'https://example.invalid/secure.pdf' },
      })
    const filter = u.searchParams.get('$filter') || ''
    if (u.pathname.endsWith('/company.json'))
      return Response.json([
        { uuid: customer, name: 'Sample customer', address: 'Sample address' },
      ])
    const rows = u.pathname.endsWith('/job.json') ? jobs : documents
    if (filter.includes('and uuid eq'))
      return Response.json(rows.filter((r) => filter.includes(r.uuid)))
    return Response.json(rows)
  })
  vi.stubGlobal('fetch', f)
  return f
}
afterEach(() => vi.unstubAllGlobals())
describe('fixed-customer Passport', () => {
  it('returns only customer jobs and allowlisted customer PDF documents', async () => {
    mockProvider()
    const result = await customerPassport(env)
    expect(result.status).toBe(200)
    expect(result.data.jobs).toEqual([
      expect.objectContaining({ id: ownJob, title: 'Boiler service' }),
    ])
    expect(result.data.documents).toEqual([
      expect.objectContaining({ id: cert, category: 'certificate' }),
    ])
    expect(result.data.documentsIncomplete).toBe(false)
  })
  it('rejects cross-customer and internal files before downloading', async () => {
    const fetcher = mockProvider()
    const url = (job: string, id: string) =>
      new URL(
        'https://example.invalid/api/passport/document?' +
          new URLSearchParams({ job, id }),
      )
    expect((await passportDocument(env, url(otherJob, foreign))).status).toBe(
      404,
    )
    expect((await passportDocument(env, url(ownJob, internal))).status).toBe(
      404,
    )
    expect(
      fetcher.mock.calls.every(([input]) => !input.endsWith('.file')),
    ).toBe(true)
    const response = await passportDocument(env, url(ownJob, cert))
    expect(response.status).toBe(302)
    expect(response.headers.get('Cache-Control')).toBe('private, no-store')
  })
  it('fails closed when no private customer is configured', async () => {
    const f = mockProvider()
    const result = await customerPassport({ SERVICEM8_API_KEY: 'test' })
    expect(result.status).toBe(503)
    expect(f).not.toHaveBeenCalled()
  })
  it('requires existing staff authentication for every Passport endpoint', async () => {
    const f = mockProvider()
    const workerEnv = {
      ...env,
      ACCESS_TEAM_DOMAIN: 'https://example.cloudflareaccess.com',
      ACCESS_AUD: 'testaudience12345',
      ASSETS: { fetch: vi.fn(async () => new Response()) },
    }
    for (const path of ['/api/passport', '/api/passport/document']) {
      const response = await worker.fetch(
        new Request('https://example.invalid' + path),
        workerEnv,
      )
      expect(response.status).toBe(401)
    }
    expect(f).not.toHaveBeenCalled()
  })
})
