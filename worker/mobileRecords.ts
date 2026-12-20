import { guardedFetch } from './providerGuard'
import { netPence } from './dispatch'
import type { ServiceM8Env } from './servicem8'

type Row = Record<string, unknown>
type Resource =
  | 'company'
  | 'companycontact'
  | 'job'
  | 'jobmaterial'
  | 'jobactivity'
  | 'sms'
  | 'attachment'
  | 'note'
  | 'jobcontact'
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const str = (v: unknown) =>
  typeof v === 'string' || typeof v === 'number' ? String(v) : ''
const id = (v: unknown) => (uuid.test(str(v)) ? str(v) : '')
const text = (v: unknown, limit = 500) => str(v).slice(0, limit)
const numeric = (v: unknown) =>
  str(v).trim() && Number.isFinite(Number(v)) ? Number(v) : null
const pence = (v: unknown) => {
  const n = numeric(v)
  return n === null ? null : Math.round(n * 100)
}
const clean = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, '')
const phoneDigits = (v: string) =>
  v
    .replace(/\D/g, '')
    .replace(/^0044/, '0')
    .replace(/^44(?=\d{10}$)/, '0')
const client = (r: Row) => ({
  id: id(r.uuid),
  name: text(r.name, 200),
  address: text(r.address),
  billingAddress: text(r.billing_address),
})
const job = (r: Row) => ({
  id: id(r.uuid),
  clientId: id(r.company_uuid),
  number: text(r.generated_job_id, 30),
  status: text(r.status, 30),
  address: text(r.job_address),
  area: text(r.geo_city, 100),
  description: text(r.job_description, 10000),
  workDone: text(r.work_done_description, 10000),
  grossPence: pence(r.total_invoice_amount),
  createdDate: text(r.date, 30),
  billingAddress: text(r.billing_address),
  invoiceSent: Number(r.invoice_sent) === 1,
  completionDate: text(r.completion_date, 30),
  invoiceDate: text(r.invoice_date, 30),
  paid: Number(r.payment_received) === 1,
})
async function page(
  env: ServiceM8Env,
  resource: Resource,
  filter: string,
  cursor = '-1',
) {
  const params = new URLSearchParams({ $filter: filter, cursor })
  const res = await guardedFetch(
    env,
    'https://api.servicem8.com/api_1.0/' + resource + '.json?' + params,
    {
      method: 'GET',
      redirect: 'manual',
      headers: {
        'X-API-Key': env.SERVICEM8_API_KEY || '',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(8000),
    },
  )
  if (!res.ok) throw new Error('servicem8_' + resource + '_' + res.status)
  const rows: unknown = await res.json()
  if (
    !Array.isArray(rows) ||
    rows.some((r) => !r || typeof r !== 'object' || Array.isArray(r))
  )
    throw new Error('invalid_response')
  const next = res.headers.get('x-next-cursor') || ''
  if (next && (!uuid.test(next) || next === cursor))
    throw new Error('invalid_cursor')
  return { rows: rows as Row[], next }
}
async function one(env: ServiceM8Env, resource: Resource, recordId: string) {
  const result = await page(
    env,
    resource,
    "active eq 1 and uuid eq '" + recordId + "'",
  )
  const row = result.rows.find((r) => id(r.uuid) === recordId)
  if (!row) throw new Error('record_not_found')
  return row
}
async function all(env: ServiceM8Env, resource: Resource, filter: string) {
  const rows: Row[] = []
  let cursor = '-1'
  for (let n = 0; n < 5; n++) {
    const p = await page(env, resource, filter, cursor)
    rows.push(...p.rows)
    if (!p.next) return rows
    cursor = p.next
  }
  throw new Error('pagination_limit')
}
export async function mobileRecords(
  env: ServiceM8Env,
  url: URL,
): Promise<{ status: number; data: Record<string, unknown> }> {
  if (!env.SERVICEM8_API_KEY)
    return { status: 503, data: { error: 'api_key_not_configured' } }
  const kind = url.searchParams.get('kind') || ''
  const recordId = url.searchParams.get('id') || ''
  const cursor = url.searchParams.get('cursor') || '-1'
  if (
    (!['clients', 'messages'].includes(kind) && !uuid.test(recordId)) ||
    (kind === 'messages' && recordId !== '' && !uuid.test(recordId)) ||
    (cursor !== '-1' && !uuid.test(cursor))
  )
    return { status: 400, data: { error: 'invalid_record_request' } }
  try {
    if (kind === 'messages') {
      const offset = Number(url.searchParams.get('offset') || '0')
      if (!Number.isInteger(offset) || offset < 0 || offset > 10000)
        return { status: 400, data: { error: 'invalid_record_request' } }
      const params = new URLSearchParams({
        limit: '50',
        offset: String(offset),
        filter: 'all',
      })
      const res = await guardedFetch(
        env,
        'https://api.servicem8.com/api_1.0/inboxmessage.json?' + params,
        {
          method: 'GET',
          redirect: 'manual',
          headers: {
            'X-API-Key': env.SERVICEM8_API_KEY,
            Accept: 'application/json',
          },
          signal: AbortSignal.timeout(8000),
        },
      )
      if (!res.ok) throw new Error('servicem8_inboxmessage_' + res.status)
      const body = (await res.json()) as {
        messages?: Row[]
        pagination?: { has_more?: boolean }
      }
      if (
        !Array.isArray(body.messages) ||
        !body.pagination ||
        typeof body.pagination.has_more !== 'boolean'
      )
        throw new Error('invalid_response')
      const messages = body.messages
        .filter(
          (r) =>
            r &&
            r.active !== false &&
            r.message_type === 'sms' &&
            (!recordId || id(r.regarding_company_uuid) === recordId),
        )
        .map((r) => ({
          id: id(r.uuid),
          clientId: id(r.regarding_company_uuid),
          jobId: id(r.converted_to_job_uuid),
          from: text(r.from_name, 200),
          subject: text(r.subject, 200),
          message: text(r.message_text, 10000),
          timestamp: text(r.timestamp, 40),
          unread: !r.read_timestamp,
        }))
        .filter((r) => r.id)
      return {
        status: 200,
        data: {
          messages,
          nextOffset: body.pagination.has_more ? offset + 50 : null,
        },
      }
    }
    if (kind === 'clients') {
      const query = (url.searchParams.get('q') || '').trim()
      if (query.length > 100)
        return { status: 400, data: { error: 'invalid_search' } }
      if (/^[+\d\s().-]+$/.test(query) && phoneDigits(query).length >= 7) {
        const digits = phoneDigits(query)
        const p = await page(env, 'companycontact', 'active eq 1', cursor)
        const ids = [
          ...new Set(
            p.rows
              .filter((r) =>
                [r.phone, r.mobile].some((v) =>
                  phoneDigits(str(v)).includes(digits),
                ),
              )
              .map((r) => id(r.company_uuid))
              .filter(Boolean),
          ),
        ]
        if (ids.length > 10)
          return { status: 400, data: { error: 'phone_search_too_broad' } }
        const clients: ReturnType<typeof client>[] = []
        for (const companyId of ids) {
          const record = await page(
            env,
            'company',
            "active eq 1 and uuid eq '" + companyId + "'",
          )
          const row = record.rows.find((r) => id(r.uuid) === companyId)
          if (row) clients.push(client(row))
        }
        return { status: 200, data: { clients, next: p.next } }
      }
      // Provider supports equality and ranges, not substring queries. Scan bounded pages only, with explicit continuation.
      let next = cursor
      const matches: ReturnType<typeof client>[] = []
      for (let n = 0; n < (query ? 3 : 1); n++) {
        const p = await page(env, 'company', 'active eq 1', next)
        matches.push(
          ...p.rows
            .map(client)
            .filter(
              (c) =>
                c.id &&
                (!query ||
                  clean(c.name + ' ' + c.address).includes(clean(query))),
            ),
        )
        next = p.next
        if (!next || matches.length >= 30) break
      }
      return { status: 200, data: { clients: matches, next } }
    }
    if (kind === 'client')
      return {
        status: 200,
        data: { client: client(await one(env, 'company', recordId)) },
      }
    if (kind === 'contacts') {
      const rows = await all(
        env,
        'companycontact',
        "active eq 1 and company_uuid eq '" + recordId + "'",
      )
      return {
        status: 200,
        data: {
          contacts: rows.map((r) => ({
            id: id(r.uuid),
            name: [text(r.first, 100), text(r.last, 100)]
              .filter(Boolean)
              .join(' '),
            email: text(r.email, 200),
            phone: text(r.phone, 40),
            mobile: text(r.mobile, 40),
            type: text(r.type, 30),
          })),
        },
      }
    }
    if (kind === 'job-contacts') {
      const rows = await all(
        env,
        'jobcontact',
        "active eq 1 and job_uuid eq '" + recordId + "'",
      )
      if (rows.some((r) => id(r.job_uuid) !== recordId))
        throw new Error('invalid_response')
      return {
        status: 200,
        data: {
          contacts: rows
            .filter((r) => id(r.uuid))
            .map((r) => ({
              id: id(r.uuid),
              name: [text(r.first, 100), text(r.last, 100)]
                .filter(Boolean)
                .join(' '),
              email: text(r.email, 200),
              phone: text(r.phone, 40),
              mobile: text(r.mobile, 40),
              type: text(r.type, 30),
            })),
        },
      }
    }
    if (kind === 'history-ordered') {
      const rows = await all(
        env,
        'job',
        "active eq 1 and company_uuid eq '" + recordId + "'",
      )
      const rank = (s: string) => (['Work Order', 'Quote'].includes(s) ? 0 : 1)
      const jobs = rows.map(job).filter((j) => j.id && j.clientId === recordId)
      jobs.sort(
        (a, b) =>
          rank(a.status) - rank(b.status) ||
          (b.createdDate || b.completionDate).localeCompare(
            a.createdDate || a.completionDate,
          ) ||
          b.number.localeCompare(a.number, 'en', { numeric: true }),
      )
      return {
        status: 200,
        data: {
          jobs: [...new Map(jobs.map((j) => [j.id, j])).values()],
          next: '',
        },
      }
    }
    if (kind === 'job-notes' || kind === 'job-documents') {
      const p = await page(
        env,
        kind === 'job-notes' ? 'note' : 'attachment',
        "active eq 1 and related_object eq 'job' and related_object_uuid eq '" +
          recordId +
          "'",
        cursor,
      )
      if (
        p.rows.some(
          (r) =>
            id(r.related_object_uuid) !== recordId ||
            r.related_object !== 'job',
        )
      )
        throw new Error('invalid_response')
      if (kind === 'job-notes')
        return {
          status: 200,
          data: {
            notes: p.rows
              .filter((r) => id(r.uuid))
              .map((r) => ({
                id: id(r.uuid),
                note: text(r.note, 10000),
                timestamp: text(r.create_date || r.edit_date, 40),
              })),
            next: p.next,
          },
        }
      return {
        status: 200,
        data: {
          documents: p.rows
            .filter((r) => id(r.uuid) && /^\.pdf$/i.test(str(r.file_type)))
            .map((r) => ({
              id: id(r.uuid),
              name: text(r.attachment_name, 200),
              source: text(r.attachment_source, 60),
              timestamp: text(r.timestamp || r.edit_date, 40),
            })),
          next: p.next,
        },
      }
    }
    if (kind === 'history') {
      const p = await page(
        env,
        'job',
        "active eq 1 and company_uuid eq '" + recordId + "'",
        cursor,
      )
      return {
        status: 200,
        data: {
          jobs: p.rows.map(job).filter((j) => j.id && j.clientId === recordId),
          next: p.next,
        },
      }
    }
    if (kind === 'job')
      return {
        status: 200,
        data: { job: job(await one(env, 'job', recordId)) },
      }
    if (kind === 'job-sms') {
      const p = await page(
        env,
        'sms',
        'related_object eq job and related_object_uuid eq ' + recordId,
        cursor,
      )
      if (p.rows.some((r) => id(r.related_object_uuid) !== recordId))
        throw new Error('invalid_response')
      return {
        status: 200,
        data: {
          messages: p.rows
            .filter(
              (r) =>
                id(r.uuid) &&
                ['inbound', 'outbound'].includes(str(r.direction)),
            )
            .map((r) => ({
              id: id(r.uuid),
              message: text(r.message, 10000),
              direction: str(r.direction),
              timestamp: text(r.timestamp, 40),
              fromPhone: text(r.from_phone, 40),
              toPhone: text(r.to_phone, 40),
            })),
          next: p.next,
        },
      }
    }
    if (kind === 'job-photos') {
      const p = await page(
        env,
        'attachment',
        "active eq 1 and related_object eq 'job' and related_object_uuid eq '" +
          recordId +
          "'",
        cursor,
      )
      if (
        p.rows.some(
          (r) =>
            id(r.related_object_uuid) !== recordId ||
            r.related_object !== 'job',
        )
      )
        throw new Error('invalid_response')
      return {
        status: 200,
        data: {
          photos: p.rows
            .filter(
              (r) =>
                id(r.uuid) &&
                /^\.(jpg|jpeg|png|webp|gif)$/i.test(str(r.file_type)),
            )
            .map((r) => ({
              id: id(r.uuid),
              name: text(r.attachment_name, 200),
              timestamp: text(r.timestamp, 40),
            })),
          next: p.next,
        },
      }
    }
    if (kind === 'billing') {
      const rows = await all(
        env,
        'jobmaterial',
        "active eq 1 and job_uuid eq '" + recordId + "'",
      )
      const valid = rows.filter((r) => id(r.job_uuid) === recordId)
      if (valid.length !== rows.length) throw new Error('invalid_response')
      const unique = [...new Map(valid.map((r) => [id(r.uuid), r])).values()]
      if (unique.some((r) => !id(r.uuid))) throw new Error('invalid_response')
      return {
        status: 200,
        data: {
          lines: unique.map((r) => ({
            id: id(r.uuid),
            name: text(r.name, 500),
            quantity: numeric(r.quantity),
            unitPence: pence(r.price),
            totalPence: netPence([r]),
          })),
          netPence: netPence(unique),
        },
      }
    }
    if (kind === 'appointments') {
      const rows = await all(
        env,
        'jobactivity',
        "active eq 1 and job_uuid eq '" +
          recordId +
          "' and activity_was_scheduled eq 1",
      )
      return {
        status: 200,
        data: {
          appointments: rows.map((r) => ({
            id: id(r.uuid),
            start: text(r.start_date, 30),
            end: text(r.end_date, 30),
          })),
        },
      }
    }
    return { status: 400, data: { error: 'invalid_record_request' } }
  } catch (e) {
    const code = e instanceof Error ? e.message : ''
    const safe =
      /^(servicem8_[a-z]+_\d+|invalid_response|invalid_cursor|pagination_limit|record_not_found)$/.test(
        code,
      )
        ? code
        : 'servicem8_unavailable'
    return {
      status: safe === 'record_not_found' ? 404 : 503,
      data: { error: safe },
    }
  }
}

/** Explicit, field-level edits only. Never accept arbitrary provider paths or payloads. */
export async function updateMobileRecord(
  env: ServiceM8Env,
  request: Request,
): Promise<{ status: number; data: Record<string, unknown> }> {
  const fail = (status: number, error: string) => ({ status, data: { error } })
  if (!env.SERVICEM8_API_KEY) return fail(503, 'api_key_not_configured')
  if (request.headers.get('Origin') !== new URL(request.url).origin)
    return fail(403, 'invalid_origin')
  if (
    !request.headers
      .get('Content-Type')
      ?.toLowerCase()
      .startsWith('application/json')
  )
    return fail(415, 'json_required')
  let body: Row
  try {
    const raw = await request.text()
    if (raw.length > 4096) return fail(413, 'request_too_large')
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
      return fail(400, 'invalid_edit')
    body = parsed as Row
  } catch {
    return fail(400, 'invalid_edit')
  }
  const { kind, clientId, recordId, field, value, previous } = body
  if (
    typeof clientId !== 'string' ||
    !uuid.test(clientId) ||
    typeof recordId !== 'string' ||
    !uuid.test(recordId) ||
    typeof field !== 'string' ||
    typeof value !== 'string' ||
    typeof previous !== 'string'
  )
    return fail(400, 'invalid_edit')
  const resource =
    kind === 'client'
      ? 'company'
      : kind === 'contact'
        ? 'companycontact'
        : kind === 'job-contact'
          ? 'jobcontact'
          : null
  const allowed =
    resource === 'company'
      ? ['name', 'address', 'billing_address']
      : ['email', 'phone', 'mobile']
  if (
    !resource ||
    !allowed.includes(field) ||
    (resource === 'company' && clientId !== recordId)
  )
    return fail(400, 'invalid_edit')
  const next = value.trim()
  const limit =
    field === 'name'
      ? 100
      : field === 'email'
        ? 200
        : ['phone', 'mobile'].includes(field)
          ? 40
          : 500
  if (
    next.length > limit ||
    (field === 'name' && !next) ||
    (field === 'email' && next && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(next)) ||
    (['phone', 'mobile'].includes(field) &&
      next &&
      !/^[+\d\s().-]+$/.test(next))
  )
    return fail(400, 'invalid_field_value')
  try {
    const before = await one(env, resource, recordId)
    if (resource === 'companycontact' && id(before.company_uuid) !== clientId)
      return fail(404, 'contact_not_found')
    if (resource === 'jobcontact' && id(before.job_uuid) !== clientId)
      return fail(404, 'contact_not_found')
    if (str(before[field]) !== previous)
      return fail(409, 'record_changed_refresh_first')
    if (next === previous)
      return { status: 200, data: { saved: true, value: next } }
    // Client updates require name; preserve the current provider value.
    const patch: Row =
      resource === 'company'
        ? { name: str(before.name), [field]: next }
        : { [field]: next }
    const res = await guardedFetch(
      env,
      'https://api.servicem8.com/api_1.0/' +
        resource +
        '/' +
        recordId +
        '.json',
      {
        method: 'POST',
        redirect: 'manual',
        headers: {
          'X-API-Key': env.SERVICEM8_API_KEY,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(patch),
        signal: AbortSignal.timeout(8000),
      },
    )
    if (!res.ok)
      return fail(
        res.status === 403 || res.status === 401
          ? 403
          : res.status === 429
            ? 429
            : 502,
        'servicem8_write_' + res.status,
      )
    // Never automatically retry a write; verify via a fresh read.
    try {
      const after = await one(env, resource, recordId)
      if (str(after[field]) !== next)
        return fail(409, 'write_not_verified_refresh_record')
      return { status: 200, data: { saved: true, value: str(after[field]) } }
    } catch {
      return fail(503, 'write_not_verified_refresh_record')
    }
  } catch {
    return fail(503, 'edit_unavailable_refresh_record')
  }
}

/** Return a short-lived provider file redirect only after staff authentication. */
export async function mobilePhoto(
  env: ServiceM8Env,
  url: URL,
  document = false,
): Promise<Response> {
  const fail = (status: number, error: string) =>
    Response.json(
      { error },
      {
        status,
        headers: {
          'Cache-Control': 'private, no-store',
          'X-Content-Type-Options': 'nosniff',
        },
      },
    )
  const attachmentId = url.searchParams.get('id') || '',
    jobId = url.searchParams.get('job') || ''
  if (!uuid.test(attachmentId) || !uuid.test(jobId))
    return fail(400, 'invalid_photo')
  if (!env.SERVICEM8_API_KEY) return fail(503, 'api_key_not_configured')
  try {
    const row = await one(env, 'attachment', attachmentId)
    if (
      row.related_object !== 'job' ||
      id(row.related_object_uuid) !== jobId ||
      !(document ? /^\.pdf$/i : /^\.(jpg|jpeg|png|webp|gif)$/i).test(
        str(row.file_type),
      )
    )
      return fail(404, 'photo_not_found')
    const result = await guardedFetch(
      env,
      'https://api.servicem8.com/api_1.0/attachment/' + attachmentId + '.file',
      {
        method: 'GET',
        redirect: 'manual',
        headers: { 'X-API-Key': env.SERVICEM8_API_KEY },
        signal: AbortSignal.timeout(8000),
      },
    )
    if (result.status !== 302)
      return fail(result.status === 429 ? 429 : 502, 'photo_unavailable')
    const target = new URL(result.headers.get('Location') || '')
    if (target.protocol !== 'https:' || target.username || target.password)
      return fail(502, 'invalid_photo_location')
    // Redirect without forwarding API credentials. The storage URL is issued by ServiceM8.
    return new Response(null, {
      status: 302,
      headers: {
        Location: target.href,
        'Cache-Control': 'private, no-store',
        'Referrer-Policy': 'no-referrer',
      },
    })
  } catch {
    return fail(503, 'photo_unavailable')
  }
}

// Passport is a single-customer, read-only preview. The customer identity is
// a private runtime binding, never an input from the browser or a public asset.
type PassportEnv = ServiceM8Env & { PASSPORT_CUSTOMER_UUID?: string }

function passportCategory(r: Row) {
  if (!/^\.pdf$/i.test(str(r.file_type))) return ''
  const name = str(r.attachment_name)
  const source = str(r.attachment_source).toUpperCase()
  if (source === 'INVOICE' || /\binvoice\b/i.test(name)) return 'invoice'
  if (source === 'QUOTE' || /\b(quote|quotation)\b/i.test(name)) return 'quote'
  if (/\b(warranty|guarantee)\b/i.test(name)) return 'warranty'
  if (/\b(certificate|commissioning|benchmark|gas safety|cp12)\b/i.test(name))
    return 'certificate'
  if (
    /\b(service (record|report|checklist)|service sheet|maintenance report|boiler service)\b/i.test(
      name,
    )
  )
    return 'service'
  if (/\b(user manual|operating instructions|user guide)\b/i.test(name))
    return 'manual'
  return ''
}

function passportJobAllowed(r: Row, customer: string) {
  return (
    id(r.company_uuid) === customer &&
    !!id(r.uuid) &&
    ['Completed', 'Work Order', 'Quote'].includes(str(r.status)) &&
    !/\bsystem testing\b/i.test(
      str(r.job_description) + ' ' + str(r.work_done_description),
    )
  )
}

function passportTitle(r: Row) {
  const description =
    str(r.job_description) + ' ' + str(r.work_done_description)
  if (/\b(service|servicing|maintenance)\b/i.test(description)) {
    if (/\boil\b/i.test(description)) return 'Oil boiler service'
    if (/\b(gas|boiler)\b/i.test(description)) return 'Boiler service'
    if (/\b(air conditioning|air con)\b/i.test(description))
      return 'Air conditioning service'
    if (/\bheat pump\b/i.test(description)) return 'Heat pump service'
    return 'Service visit'
  }
  if (/\b(install|installation|replacement)\b/i.test(description))
    return 'Installation'
  if (/\b(diagnostics?|repair|breakdown)\b/i.test(description))
    return 'Repair & diagnostics'
  if (r.status === 'Quote') return 'Quotation'
  return 'Property visit'
}

export async function customerPassport(
  env: PassportEnv,
): Promise<{ status: number; data: Record<string, unknown> }> {
  const customer = env.PASSPORT_CUSTOMER_UUID || ''
  if (!env.SERVICEM8_API_KEY || !uuid.test(customer))
    return { status: 503, data: { error: 'passport_not_configured' } }
  try {
    const property = await one(env, 'company', customer)
    const rows = await all(
      env,
      'job',
      "active eq 1 and company_uuid eq '" + customer + "'",
    )
    const relevant = [
      ...new Map(
        rows
          .filter((r) => passportJobAllowed(r, customer))
          .map((r) => [id(r.uuid), r]),
      ).values(),
    ]
    const jobs = relevant
      .map((r) => {
        const j = job(r)
        return {
          id: j.id,
          number: j.number,
          title: passportTitle(r),
          status: j.status,
          date:
            j.completionDate && !j.completionDate.startsWith('0000-')
              ? j.completionDate
              : j.createdDate,
          completedDate: j.completionDate,
          invoiceDate: j.invoiceDate,
          invoiceSent: j.invoiceSent,
          grossPence: j.invoiceSent ? j.grossPence : null,
          paid: j.paid,
          workDone: j.status === 'Completed' ? j.workDone : '',
        }
      })
      .sort((a, b) => b.date.localeCompare(a.date))
    const documents: {
      id: string
      jobId: string
      jobNumber: string
      name: string
      category: string
      date: string
    }[] = []
    const appointments: {
      id: string
      jobId: string
      title: string
      start: string
      end: string
    }[] = []
    let documentsIncomplete = false
    let appointmentsIncomplete = false
    for (const j of jobs) {
      try {
        const attachments = await all(
          env,
          'attachment',
          "active eq 1 and related_object eq 'job' and related_object_uuid eq '" +
            j.id +
            "'",
        )
        for (const a of attachments) {
          const category = passportCategory(a)
          if (
            a.related_object !== 'job' ||
            id(a.related_object_uuid) !== j.id ||
            !id(a.uuid) ||
            !category
          )
            continue
          documents.push({
            id: id(a.uuid),
            jobId: j.id,
            jobNumber: j.number,
            name: text(a.attachment_name, 200),
            category,
            date: text(a.timestamp || a.edit_date, 40),
          })
        }
      } catch {
        documentsIncomplete = true
      }
      if (j.status === 'Work Order') {
        try {
          const activities = await all(
            env,
            'jobactivity',
            "active eq 1 and job_uuid eq '" +
              j.id +
              "' and activity_was_scheduled eq 1",
          )
          const now = new Date().toISOString().slice(0, 10)
          for (const a of activities) {
            if (
              id(a.job_uuid) !== j.id ||
              !id(a.uuid) ||
              Number(a.activity_was_scheduled) !== 1 ||
              str(a.start_date).slice(0, 10) < now
            )
              continue
            appointments.push({
              id: id(a.uuid),
              jobId: j.id,
              title: j.title,
              start: text(a.start_date, 30),
              end: text(a.end_date, 30),
            })
          }
        } catch {
          appointmentsIncomplete = true
        }
      }
    }
    return {
      status: 200,
      data: {
        customer: {
          name: text(property.name, 200),
          address: text(property.address),
        },
        jobs,
        documents: [...new Map(documents.map((d) => [d.id, d])).values()].sort(
          (a, b) => b.date.localeCompare(a.date),
        ),
        appointments: [
          ...new Map(appointments.map((a) => [a.id, a])).values(),
        ].sort((a, b) => a.start.localeCompare(b.start)),
        documentsIncomplete,
        appointmentsIncomplete,
        checkedAt: new Date().toISOString(),
      },
    }
  } catch {
    return { status: 503, data: { error: 'passport_unavailable' } }
  }
}

export async function passportDocument(
  env: PassportEnv,
  url: URL,
): Promise<Response> {
  const fail = (status: number, error: string) =>
    Response.json(
      { error },
      {
        status,
        headers: {
          'Cache-Control': 'private, no-store',
          'X-Content-Type-Options': 'nosniff',
        },
      },
    )
  const customer = env.PASSPORT_CUSTOMER_UUID || ''
  const jobId = url.searchParams.get('job') || ''
  const attachmentId = url.searchParams.get('id') || ''
  if (!env.SERVICEM8_API_KEY || !uuid.test(customer))
    return fail(503, 'passport_not_configured')
  if (!uuid.test(jobId) || !uuid.test(attachmentId))
    return fail(400, 'invalid_document')
  try {
    const record = await one(env, 'job', jobId)
    if (!passportJobAllowed(record, customer))
      return fail(404, 'document_not_found')
    const attachment = await one(env, 'attachment', attachmentId)
    if (
      attachment.related_object !== 'job' ||
      id(attachment.related_object_uuid) !== jobId ||
      !passportCategory(attachment)
    )
      return fail(404, 'document_not_found')
    // Reuse the existing authenticated, short-lived PDF delivery path.
    return mobilePhoto(env, url, true)
  } catch {
    return fail(503, 'document_unavailable')
  }
}
