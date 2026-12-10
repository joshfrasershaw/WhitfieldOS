import { guardedFetch } from './providerGuard'
import type { ServiceM8Env } from './servicem8'
import { comparisonPeriods, periodMetrics } from '../src/lib/periodComparison'
import type { ComparisonJob, DateRange } from '../src/lib/periodComparison'

type RecordRow = Record<string, unknown>
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const str = (value: unknown) =>
  typeof value === 'string'
    ? value
    : typeof value === 'number'
      ? String(value)
      : ''
const num = (value: unknown) =>
  (typeof value === 'number' ||
    (typeof value === 'string' && value.trim() !== '')) &&
  Number.isFinite(Number(value))
    ? Number(value)
    : null
const validId = (value: unknown) => uuidPattern.test(str(value))
const safeDate = (value: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(Date.parse(value)) &&
  new Date(value).toISOString().slice(0, 10) === value
const shift = (value: string, days: number) =>
  new Date(Date.parse(value) + days * 86400000).toISOString().slice(0, 10)
type Resource = 'staff' | 'jobactivity' | 'job' | 'jobmaterial'
// Plain response data only: never share pending fetches or Response objects across requests.
const recentReads = new Map<string, { expires: number; rows: RecordRow[] }>()
const ttl = (resource: Resource, filter: string) =>
  resource === 'staff' || resource === 'jobactivity'
    ? 30000
    : resource === 'jobmaterial' && filter === 'active eq 1'
      ? 0
      : 90000
async function read(
  env: ServiceM8Env,
  resource: Resource,
  filter: string,
  options: { maxPages?: number; consume?: (page: RecordRow[]) => void } = {},
): Promise<RecordRow[]> {
  if (!env.SERVICEM8_API_KEY) throw new Error('api_key_not_configured')
  const scope = env.SM8_GUARD?.scope
  const key =
    scope && !options.consume ? scope + '|' + resource + '|' + filter : ''
  const cached = key && !env.SM8_FRESH ? recentReads.get(key) : undefined
  if (cached && cached.expires > Date.now()) return cached.rows
  if (cached) recentReads.delete(key)
  const rows: RecordRow[] = []
  let cursor = '-1'
  for (let page = 0; page < (options.maxPages ?? 5); page++) {
    const params = new URLSearchParams({ $filter: filter, cursor })
    const started = Date.now()
    let response: Response
    try {
      response = await guardedFetch(
        env,
        'https://api.servicem8.com/api_1.0/' + resource + '.json?' + params,
        {
          method: 'GET',
          redirect: 'manual',
          signal: AbortSignal.timeout(8000),
          headers: {
            'X-API-Key': env.SERVICEM8_API_KEY,
            Accept: 'application/json',
          },
        },
      )
    } catch (e) {
      const kind =
        e instanceof Error &&
        (e.name === 'TimeoutError' || e.name === 'AbortError')
          ? 'timeout'
          : 'network'
      console.warn('dispatch upstream failure', {
        resource,
        kind,
        elapsed: Date.now() - started,
      })
      throw new Error('servicem8_' + resource + '_' + kind)
    }
    console.info('dispatch upstream response', {
      resource,
      status: response.status,
      elapsed: Date.now() - started,
    })
    if (!response.ok)
      throw new Error('servicem8_' + resource + '_' + response.status)
    let data: unknown
    try {
      data = await response.json()
    } catch {
      throw new Error('servicem8_' + resource + '_invalid_json')
    }
    if (
      !Array.isArray(data) ||
      data.some(
        (item) => !item || typeof item !== 'object' || Array.isArray(item),
      )
    )
      throw new Error('invalid_response')
    if (options.consume) options.consume(data)
    else rows.push(...data)
    const next = response.headers.get('x-next-cursor')
    if (!next) {
      // Short-lived cache stays inside the authenticated worker, not browser or CDN.
      if (key && rows.length <= 100 && JSON.stringify(rows).length <= 60000) {
        if (recentReads.size >= 200) {
          const first = recentReads.keys().next().value
          if (first) recentReads.delete(first)
        }
        recentReads.set(key, {
          expires: Date.now() + ttl(resource, filter),
          rows,
        })
      }
      return rows
    }
    if (!uuidPattern.test(next) || next === cursor)
      throw new Error('invalid_cursor')
    cursor = next
  }
  throw new Error('pagination_limit')
}
export function netPence(lines: RecordRow[]): number | null {
  if (!lines.length) return null
  let total = 0
  const seen = new Set<string>()
  for (const line of lines) {
    if (!validId(line.uuid)) return null
    const id = str(line.uuid)
    if (seen.has(id)) continue
    seen.add(id)
    const price = num(line.price),
      quantity = num(line.quantity)
    if (price === null || quantity === null) return null
    total += Math.round(price * quantity * 100)
  }
  return Number.isSafeInteger(total) ? total : null
}
const location = (lat: unknown, lng: unknown) => {
  const y = num(lat),
    x = num(lng)
  return y !== null &&
    x !== null &&
    Math.abs(y) <= 90 &&
    Math.abs(x) <= 180 &&
    (y !== 0 || x !== 0)
    ? { lat: y, lng: x }
    : null
}
const allowedStatus = (job: RecordRow) =>
  ['Work Order', 'Completed'].includes(str(job.status))
function safeError(e: unknown) {
  const message = e instanceof Error ? e.message : ''
  return /^(servicem8_[a-z]+_(?:[0-9]+|timeout|network|invalid_json)|api_key_not_configured|pagination_limit|invalid_cursor|invalid_response)$/.test(
    message,
  )
    ? message
    : 'servicem8_unavailable'
}
async function settled<T>(
  promise: Promise<T>,
): Promise<{ value: T | null; error: string | null }> {
  try {
    return { value: await promise, error: null }
  } catch (e) {
    return { value: null, error: safeError(e) }
  }
}
async function boundedMap<T, R>(
  items: T[],
  fn: (x: T) => Promise<R>,
): Promise<R[]> {
  const result: R[] = []
  for (let i = 0; i < items.length; i += 4)
    result.push(...(await Promise.all(items.slice(i, i + 4).map(fn))))
  return result
}
async function jobSummary(env: ServiceM8Env, id: string) {
  const rows = await read(env, 'job', "active eq 1 and uuid eq '" + id + "'")
  const job = rows.find((j) => j.uuid === id)
  if (!job) throw new Error('invalid_response')
  const quote = str(job.status) === 'Quote'
  if (!allowedStatus(job) && !quote) {
    const status = str(job.status)
    // Keep non-billable statuses out of revenue and routing calculations.
    if (status === 'Unsuccessful' || status.toLowerCase() === 'in progress')
      return {
        id,
        excluded: true as const,
        status,
        number: str(job.generated_job_id),
        area: str(job.geo_city),
      }
    return { id, excluded: true as const }
  }
  const bill = quote
    ? { value: null, error: null }
    : await settled(
        read(env, 'jobmaterial', "active eq 1 and job_uuid eq '" + id + "'"),
      )
  const value = bill.value
    ? !bill.value.length &&
      str(job.status) === 'Completed' &&
      num(job.total_invoice_amount) === 0
      ? 0
      : netPence(bill.value)
    : null
  return {
    id,
    excluded: false as const,
    number: str(job.generated_job_id),
    status: str(job.status),
    address: str(job.job_address).slice(0, 250),
    area: str(job.geo_city),
    point: Number(job.geo_is_valid) === 1 ? location(job.lat, job.lng) : null,
    valuePence: value,
    billingError: bill.error,
    title: str(job.job_description).split('\n')[0].slice(0, 100),
    description: str(job.job_description).slice(0, 10000),
    clientId: validId(job.company_uuid) ? str(job.company_uuid) : '',
    completionDay: str(job.completion_date).slice(0, 10),
    scheduledEndDay: str(job.job_is_scheduled_until_stamp).slice(0, 10),
    invoiceDay: str(job.invoice_date).slice(0, 10),
    invoiceSent: Number(job.invoice_sent) === 1,
    paid: Number(job.payment_received) === 1,
    grossPence:
      num(job.total_invoice_amount) === null
        ? null
        : Math.round(Number(job.total_invoice_amount) * 100),
  }
}
export async function dispatchJobs(env: ServiceM8Env, rawIds: string) {
  const ids = [...new Set(rawIds.split(',').filter(Boolean))]
  if (!ids.length || ids.length > 10 || ids.some((id) => !validId(id)))
    return { ok: false as const, status: 400, code: 'invalid_job_batch' }
  const results = await boundedMap(ids, async (id) => ({
    id,
    ...(await settled(jobSummary(env, id))),
  }))
  return {
    ok: true as const,
    data: {
      jobs: results.flatMap((r) => (r.value ? [r.value] : [])),
      errors: results.flatMap((r) =>
        r.error ? [{ id: r.id, code: r.error }] : [],
      ),
    },
  }
}
export async function dispatchStaff(env: ServiceM8Env) {
  const rows = await settled(read(env, 'staff', 'active eq 1'))
  return {
    staff: (rows.value || [])
      .filter((s) => validId(s.uuid))
      .map((s) => ({
        id: str(s.uuid),
        name:
          [str(s.first), str(s.last)].filter(Boolean).join(' ') ||
          'Unnamed staff',
        point: location(s.lat, s.lng),
        locationAt: str(s.geo_timestamp),
        status: str(s.status_message).slice(0, 100),
        navigatingTo: str(s.navigating_to_job_uuid),
        hidden: Number(s.hide_from_schedule) === 1,
      })),
    staffError: rows.error,
    checkedAt: new Date().toISOString(),
  }
}
export async function dispatchData(
  env: ServiceM8Env,
  start: string,
  end: string,
) {
  if (
    !safeDate(start) ||
    !safeDate(end) ||
    end < start ||
    end > shift(start, 30)
  )
    return { ok: false as const, status: 400, code: 'invalid_date_range' }
  const [staff, activityResult] = await Promise.all([
    dispatchStaff(env),
    settled(
      read(
        env,
        'jobactivity',
        "active eq 1 and start_date lt '" +
          shift(end, 1) +
          " 00:00:00' and end_date gt '" +
          start +
          " 00:00:00' and activity_was_scheduled eq 1",
      ),
    ),
  ])
  const selected = (activityResult.value || []).filter(
    (a) =>
      validId(a.uuid) &&
      validId(a.job_uuid) &&
      validId(a.staff_uuid) &&
      str(a.start_date) &&
      str(a.end_date),
  )
  const activities = [
    ...new Map(
      selected.map((a) => [
        str(a.uuid),
        {
          id: str(a.uuid),
          jobId: str(a.job_uuid),
          staffId: str(a.staff_uuid),
          start: str(a.start_date),
          end: str(a.end_date),
        },
      ]),
    ).values(),
  ]
  const ids = [...new Set(activities.map((a) => a.jobId))]
  const first = await boundedMap(ids.slice(0, 8), async (id) => ({
    id,
    ...(await settled(jobSummary(env, id))),
  }))
  const jobs = first.flatMap((r) => (r.value ? [r.value] : []))
  const errors = first.flatMap((r) =>
    r.error ? [{ id: r.id, code: r.error }] : [],
  )
  const visibleStaff = staff.staff.filter(
    (s) => !s.hidden || activities.some((a) => a.staffId === s.id),
  )
  for (const id of new Set(activities.map((a) => a.staffId))) {
    if (!visibleStaff.some((s) => s.id === id))
      visibleStaff.push({
        id,
        name: 'Unresolved engineer',
        point: null,
        locationAt: '',
        status: 'Staff details unavailable',
        navigatingTo: '',
        hidden: false,
      })
  }
  return {
    ok: true as const,
    data: {
      checkedAt: new Date().toISOString(),
      staff: visibleStaff,
      staffError: staff.staffError,
      scheduleError: activityResult.error,
      activities,
      jobs,
      errors,
      pendingJobIds: ids.slice(8),
      billingIncomplete:
        ids.length > 8 ||
        errors.length > 0 ||
        jobs.some(
          (j) => !j.excluded && j.status !== 'Quote' && j.valuePence === null,
        ),
    },
  }
}

/** Invoice-date selection is independent of scheduling. No VAT-rate assumption. */
export async function invoiceIndex(
  env: ServiceM8Env,
  start: string,
  end: string,
) {
  if (
    !safeDate(start) ||
    !safeDate(end) ||
    end < start ||
    end > shift(start, 30)
  )
    return { ok: false as const, status: 400, code: 'invalid_date_range' }
  const result = await settled(
    read(
      env,
      'job',
      "active eq 1 and invoice_date gt '" +
        shift(start, -1) +
        " 23:59:59' and invoice_date lt '" +
        shift(end, 1) +
        " 00:00:00'",
    ),
  )
  if (!result.value)
    return {
      ok: false as const,
      status: 502,
      code: result.error || 'invoice_index_unavailable',
    }
  const rows = [
    ...new Map(
      result.value
        .filter(
          (j) =>
            validId(j.uuid) &&
            allowedStatus(j) &&
            str(j.invoice_date).slice(0, 10) >= start &&
            str(j.invoice_date).slice(0, 10) <= end,
        )
        .map((j) => [str(j.uuid), j]),
    ).values(),
  ]
  return {
    ok: true as const,
    data: {
      checkedAt: new Date().toISOString(),
      ids: rows.map((j) => str(j.uuid)),
      count: rows.length,
      rows: rows.map((j) => ({
        id: str(j.uuid),
        day: str(j.invoice_date).slice(0, 10),
        status: str(j.status),
        sent: Number(j.invoice_sent) === 1,
        grossPence:
          num(j.total_invoice_amount) === null
            ? null
            : Math.round(Number(j.total_invoice_amount) * 100),
      })),
    },
  }
}

export async function invoiceBilling(env: ServiceM8Env, rawIds: string) {
  const ids = [...new Set(rawIds.split(',').filter(Boolean))]
  if (!ids.length || ids.length > 10 || ids.some((id) => !validId(id)))
    return { ok: false as const, status: 400, code: 'invalid_job_batch' }
  const rows = await boundedMap(ids, async (id) => {
    const result = await settled(
      read(env, 'jobmaterial', "active eq 1 and job_uuid eq '" + id + "'"),
    )
    return {
      id,
      valuePence: result.value ? netPence(result.value) : null,
      empty: result.value?.length === 0,
      error: result.error,
    }
  })
  return { ok: true as const, data: { rows } }
}

/** Aggregate only, no customer records leave the Worker for this metric. */
export async function dashboardCounts(env: ServiceM8Env) {
  const result = await settled(
    read(env, 'job', "active eq 1 and status eq 'Quote' and quote_sent eq 1"),
  )
  return {
    outstandingQuotes: result.value
      ? new Set(
          result.value
            .filter(
              (j) =>
                validId(j.uuid) &&
                str(j.status) === 'Quote' &&
                Number(j.quote_sent) === 1,
            )
            .map((j) => str(j.uuid)),
        ).size
      : null,
    quoteError: result.error,
    checkedAt: new Date().toISOString(),
  }
}

/** One bounded bulk line-item scan, not thousands of per-job requests.
 * Only aggregate financial metrics are returned to authenticated staff. */
export async function revenueComparison(
  env: ServiceM8Env,
  date: string,
  period = 'day',
  priorOnly = false,
) {
  if (
    !safeDate(date) ||
    date < '2001-01-01' ||
    (priorOnly ? shift(date, -364) : date) >
      new Date().toISOString().slice(0, 10) ||
    (priorOnly && period !== 'day')
  )
    return { ok: false as const, status: 400, code: 'invalid_reporting_date' }
  const periods = comparisonPeriods(date).filter((p) => p.key === period)
  if (!periods.length)
    return { ok: false as const, status: 400, code: 'invalid_reporting_period' }
  function envelope(ranges: DateRange[]): DateRange {
    return {
      start: ranges.map((r) => r.start).sort()[0],
      end: ranges
        .map((r) => r.end)
        .sort()
        .at(-1)!,
    }
  }
  async function index(range: DateRange) {
    const result = await settled(
      read(
        env,
        'job',
        "active eq 1 and invoice_date gt '" +
          shift(range.start, -1) +
          " 23:59:59' and invoice_date lt '" +
          shift(range.end, 1) +
          " 00:00:00'",
      ),
    )
    if (!result.value) return { rows: null, error: result.error }
    const rows = [
      ...new Map(
        result.value
          .filter(
            (j) =>
              validId(j.uuid) &&
              allowedStatus(j) &&
              str(j.invoice_date).slice(0, 10) >= range.start &&
              str(j.invoice_date).slice(0, 10) <= range.end,
          )
          .map((j) => [str(j.uuid), j]),
      ).values(),
    ]
    return { rows, error: null }
  }
  const current = priorOnly
    ? { rows: null, error: null }
    : await index(envelope(periods.map((p) => p.current)))
  const prior = await index(envelope(periods.map((p) => p.prior)))
  const jobs = new Map(
    [...(current.rows ?? []), ...(prior.rows ?? [])].map((j) => [
      str(j.uuid),
      j,
    ]),
  )
  const byJob = new Map<string, RecordRow[]>()
  const errors = [current.error, prior.error].filter((e): e is string => !!e)
  let billingComplete = true
  if (jobs.size && jobs.size <= 20) {
    for (const id of jobs.keys()) {
      const result = await settled(
        read(env, 'jobmaterial', "active eq 1 and job_uuid eq '" + id + "'"),
      )
      if (result.error) {
        errors.push(result.error)
        if (result.error.endsWith('_429')) break
        continue
      }
      if (result.value) byJob.set(id, result.value)
    }
  } else if (jobs.size) {
    const scan = await settled(
      read(env, 'jobmaterial', 'active eq 1', {
        // At most 45 upstream requests across the two indexes and billing scan.
        maxPages: 35,
        consume(page) {
          for (const line of page) {
            const id = str(line.job_uuid)
            if (!jobs.has(id)) continue
            const rows = byJob.get(id) ?? []
            rows.push({
              uuid: line.uuid,
              price: line.price,
              quantity: line.quantity,
            })
            byJob.set(id, rows)
          }
        },
      }),
    )
    if (scan.error) {
      billingComplete = false
      errors.push(scan.error)
    }
  }
  const values = new Map<string, number | null>()
  for (const [id, job] of jobs) {
    const lines = byJob.get(id) ?? []
    values.set(
      id,
      !billingComplete || (jobs.size <= 20 && !byJob.has(id))
        ? null
        : lines.length
          ? netPence(lines)
          : str(job.status) === 'Completed' &&
              num(job.total_invoice_amount) === 0
            ? 0
            : null,
    )
  }
  function normalise(rows: RecordRow[] | null): ComparisonJob[] | null {
    return (
      rows?.map((j) => ({
        id: str(j.uuid),
        day: str(j.invoice_date).slice(0, 10),
        valuePence: values.get(str(j.uuid)) ?? null,
      })) ?? null
    )
  }
  const currentRows = normalise(current.rows),
    priorRows = normalise(prior.rows)
  return {
    ok: true as const,
    data: {
      checkedAt: new Date().toISOString(),
      errors: [...new Set(errors)],
      periods: periods.map((p) => ({
        ...p,
        currentMetrics: periodMetrics(currentRows, p.current),
        priorMetrics: periodMetrics(priorRows, p.prior),
      })),
    },
  }
}
