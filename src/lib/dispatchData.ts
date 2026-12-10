import { useEffect, useRef, useState } from 'react'
export type Point = { lat: number; lng: number }
export type Staff = {
  id: string
  name: string
  point: Point | null
  locationAt: string
  status: string
  navigatingTo?: string
  hidden?: boolean
}
export type Job = {
  id: string
  excluded: false
  number: string
  title: string
  description?: string
  clientId?: string
  status: string
  address: string
  area: string
  point: Point | null
  valuePence: number | null
  completionDay: string
  scheduledEndDay: string
  invoiceDay: string
  invoiceSent?: boolean
  paid?: boolean
  grossPence?: number | null
  billingError?: string | null
}
export type JobRecord =
  | Job
  | {
      id: string
      excluded: true
      status?: string
      number?: string
      area?: string
    }
export type Activity = {
  id: string
  jobId: string
  staffId: string
  start: string
  end: string
}
export type DispatchData = {
  checkedAt: string
  staff: Staff[]
  jobs: JobRecord[]
  activities: Activity[]
  staffError?: string | null
  scheduleError?: string | null
  errors?: { id: string; code: string }[]
  pendingJobIds?: string[]
  billingIncomplete?: boolean
}
export const londonDay = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/London',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
export const shiftDay = (d: string, n: number) =>
  new Date(Date.parse(d + 'T12:00:00Z') + n * 86400000)
    .toISOString()
    .slice(0, 10)
export const money = (p: number | null) =>
  p === null
    ? '—'
    : (p / 100).toLocaleString('en-GB', {
        style: 'currency',
        currency: 'GBP',
        maximumFractionDigits: 2,
      })
export const dayLabel = (d: string) =>
  new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  })
export const timeLabel = (d: string) => d.slice(11, 16)
export const isJob = (j: JobRecord | undefined): j is Job => !!j && !j.excluded
export function workingDays(start: string, end: string) {
  const dates: string[] = []
  for (let d = start; d <= end; d = shiftDay(d, 1)) {
    if (![0, 6].includes(new Date(d + 'T12:00:00Z').getUTCDay())) dates.push(d)
  }
  return dates
}
export function monday(d: string) {
  return shiftDay(d, -((new Date(d + 'T12:00:00Z').getUTCDay() + 6) % 7))
}
export function comparableDay(d: string) {
  return shiftDay(d, -364)
}
export async function readApi<T>(
  path: string,
  signal: AbortSignal,
): Promise<T> {
  const r = await fetch(path, {
    credentials: 'same-origin',
    cache: 'no-store',
    signal,
  })
  if (!r.ok) {
    const b = await r.json().catch(() => ({}))
    throw new Error(typeof b.error === 'string' ? b.error : 'HTTP ' + r.status)
  }
  return (await r.json()) as T
}
export function bookedSummary(
  data: DispatchData | null,
  start: string,
  end: string,
  staffId = '',
) {
  const map = new Map(data?.jobs.map((j) => [j.id, j]))
  const scoped = (data?.activities || []).filter(
    (a) => !staffId || a.staffId === staffId,
  )
  const relevant = new Set(
    scoped
      .filter(
        (a) =>
          a.start < shiftDay(end, 1) + ' 00:00:00' &&
          a.end > start + ' 00:00:00',
      )
      .map((a) => a.jobId),
  )
  const ids = [...new Set(scoped.map((a) => a.jobId))]
  let known = 0,
    unknown = 0,
    count = 0,
    completed = 0,
    remaining = 0
  const jobs: Job[] = []
  for (const id of ids) {
    const j = map.get(id)
    if (j?.excluded) continue
    if (!isJob(j)) {
      if (relevant.has(id)) {
        unknown++
        count++
      }
      continue
    }
    if (j.status === 'Quote') continue
    const day = j.status === 'Completed' ? j.completionDay : j.scheduledEndDay
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day < '1900-01-01') {
      if (relevant.has(id)) {
        unknown++
        count++
      }
      continue
    }
    if (day < start || day > end) continue
    count++
    jobs.push(j)
    if (j.valuePence === null) {
      unknown++
      continue
    }
    known += j.valuePence
    if (j.status === 'Completed') completed += j.valuePence
    else remaining += j.valuePence
  }
  const complete = !!data && !data.scheduleError && unknown === 0
  return {
    known,
    unknown,
    count,
    complete,
    total: complete ? known : null,
    completed: complete ? completed : null,
    remaining: complete ? remaining : null,
    jobs,
  }
}
export function useDispatchData(start: string, end: string, enabled = true) {
  const [snapshot, setSnapshot] = useState<{
    key: string
    data: DispatchData | null
    error: string
    loading: boolean
    enriching: boolean
  }>({ key: '', data: null, error: '', loading: true, enriching: false })
  const [refresh, setRefresh] = useState(0)
  const key = start + '|' + end + '|' + refresh
  const lastFresh = useRef(0)
  useEffect(() => {
    if (!enabled) return
    const fresh = refresh > lastFresh.current ? '&fresh=1' : ''
    const controller = new AbortController()
    let active = true
    const timeout = window.setTimeout(() => {
      controller.abort()
      if (active)
        setSnapshot((s) => ({
          key,
          data: s.key === key ? s.data : null,
          error: 'Request timed out; reload to retry.',
          loading: false,
          enriching: false,
        }))
    }, 90000)
    const run = async () => {
      try {
        const initial = await readApi<DispatchData>(
          '/api/servicem8/dispatch?' +
            new URLSearchParams({ start, end }) +
            fresh,
          controller.signal,
        )
        if (
          !Array.isArray(initial.jobs) ||
          !Array.isArray(initial.activities) ||
          !Array.isArray(initial.staff)
        )
          throw new Error('Invalid dispatch response')
        if (!active || controller.signal.aborted) return
        let current = initial
        let pending = [...(initial.pendingJobIds || [])]
        setSnapshot({
          key,
          data: current,
          error: '',
          loading: false,
          enriching: pending.length > 0,
        })
        // Batch requests keep the calendar visible; respect upstream rate limits.
        // At most 40 additional jobs per explicit load. Longer periods remain visibly partial.
        let batches = 0
        const limited = (d: DispatchData) =>
          !!d.scheduleError?.includes('_429') ||
          !!d.staffError?.includes('_429') ||
          !!d.errors?.some((e) => e.code.includes('_429')) ||
          d.jobs.some((j) => isJob(j) && j.billingError?.includes('_429'))
        while (
          pending.length &&
          !limited(current) &&
          batches < 4 &&
          active &&
          !controller.signal.aborted
        ) {
          const ids = pending.slice(0, 10)
          const next = await readApi<{
            jobs: JobRecord[]
            errors: { id: string; code: string }[]
          }>(
            '/api/servicem8/dispatch/jobs?' +
              new URLSearchParams({ ids: ids.join(',') }) +
              fresh,
            controller.signal,
          )
          pending = pending.slice(ids.length)
          current = {
            ...current,
            jobs: [
              ...new Map(
                [...current.jobs, ...next.jobs].map((j) => [j.id, j]),
              ).values(),
            ],
            errors: [...(current.errors || []), ...next.errors],
            pendingJobIds: pending,
          }
          if (!active || controller.signal.aborted) return
          setSnapshot({
            key,
            data: current,
            error: '',
            loading: false,
            enriching: pending.length > 0,
          })
          batches++
          if (next.errors.some((e) => e.code.includes('_429'))) break
        }
        if (active && !controller.signal.aborted)
          setSnapshot({
            key,
            data: current,
            error: limited(current)
              ? 'ServiceM8 is temporarily limiting requests. Please avoid repeated refreshes.'
              : pending.length
                ? 'Some job details remain unloaded; use a shorter date range for complete billing.'
                : '',
            loading: false,
            enriching: false,
          })
      } catch (e) {
        if (active && !controller.signal.aborted)
          setSnapshot((s) => ({
            key,
            data: s.key === key ? s.data : null,
            error: e instanceof Error ? e.message : 'Connection unavailable',
            loading: false,
            enriching: false,
          }))
      } finally {
        if (active && !controller.signal.aborted) lastFresh.current = refresh
        window.clearTimeout(timeout)
      }
    }
    void run()
    return () => {
      active = false
      controller.abort()
      window.clearTimeout(timeout)
    }
  }, [start, end, key, enabled, refresh])
  const current =
    enabled && snapshot.key === key
      ? snapshot
      : { data: null, error: '', loading: true, enriching: false }
  return { ...current, reload: () => setRefresh((n) => n + 1) }
}

export function usePlanningTarget() {
  const [value, setValue] = useState(() => {
    try {
      const raw = localStorage.getItem('wos:daily-target')
      const n = raw === null ? 8000 : Number(raw)
      return Number.isFinite(n) && n >= 0 && n <= 1000000 ? n : 8000
    } catch {
      return 8000
    }
  })
  function update(n: number) {
    const v = Math.min(1000000, Math.max(0, Number.isFinite(n) ? n : 0))
    setValue(v)
    try {
      localStorage.setItem('wos:daily-target', String(v))
    } catch {
      /* browser storage optional */
    }
  }
  return [value, update] as const
}
