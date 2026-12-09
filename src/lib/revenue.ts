import { isJob, readApi, shiftDay } from './dispatchData'
import type { DispatchData } from './dispatchData'
export type InvoiceRow = {
  id: string
  day: string
  status: string
  sent: boolean
  grossPence: number | null
  valuePence: number | null
}
export type InvoiceWindow = {
  rows: InvoiceRow[]
  complete: boolean
  checkedAt: string
  error: string
}
type IndexRow = Omit<InvoiceRow, 'valuePence'>
export async function loadInvoices(
  start: string,
  end: string,
  signal: AbortSignal,
): Promise<InvoiceWindow> {
  const index = await readApi<{ rows: IndexRow[]; checkedAt: string }>(
    '/api/servicem8/invoices?' + new URLSearchParams({ start, end }),
    signal,
  )
  const rows = new Map(
    index.rows.map((r) => [r.id, { ...r, valuePence: null } as InvoiceRow]),
  )
  const ids = [...rows.keys()]
  let error = ''
  // Keep each upstream request within platform limits. Never mark partial totals complete.
  for (let i = 0; i < Math.min(ids.length, 60); i += 10) {
    const batch = ids.slice(i, i + 10)
    try {
      const result = await readApi<{
        rows: {
          id: string
          valuePence: number | null
          empty: boolean
          error: string | null
        }[]
      }>(
        '/api/servicem8/invoices/billing?' +
          new URLSearchParams({ ids: batch.join(',') }),
        signal,
      )
      for (const line of result.rows) {
        const row = rows.get(line.id)
        if (row)
          row.valuePence =
            line.valuePence === null &&
            line.empty &&
            row.grossPence === 0 &&
            row.status === 'Completed'
              ? 0
              : line.valuePence
      }
      if (result.rows.some((r) => r.error?.includes('_429'))) {
        error = 'ServiceM8 rate limit reached'
        break
      }
    } catch (e) {
      if (signal.aborted) throw e
      error = e instanceof Error ? e.message : 'Invoice billing unavailable'
      break
    }
  }
  if (ids.length > 60)
    error =
      'More than 60 invoices; use shorter reporting periods for a complete total.'
  const values = [...rows.values()]
  return {
    rows: values,
    complete: !error && values.every((r) => r.valuePence !== null),
    checkedAt: index.checkedAt,
    error,
  }
}
export function invoiceTotal(
  window: InvoiceWindow | null,
  start: string,
  end: string,
) {
  if (!window) return null
  const rows = window.rows.filter((r) => r.day >= start && r.day <= end)
  if (window.error || rows.some((r) => r.valuePence === null)) return null
  return rows.reduce((sum, r) => sum + (r.valuePence ?? 0), 0)
}
export function futureUninvoiced(
  data: DispatchData | null,
  start: string,
  end: string,
  invoiceIds: Set<string>,
) {
  if (!data || data.scheduleError) return null
  const jobs = new Map(data.jobs.map((j) => [j.id, j]))
  const ids = [
    ...new Set(
      data.activities
        .filter(
          (a) =>
            a.start < shiftDay(end, 1) + ' 00:00:00' &&
            a.end > start + ' 00:00:00',
        )
        .map((a) => a.jobId),
    ),
  ]
  let total = 0
  for (const id of ids) {
    if (invoiceIds.has(id)) continue
    const j = jobs.get(id)
    if (j?.excluded) continue
    if (!isJob(j)) return null
    if (j.status === 'Quote') continue
    // A pre-invoiced job is never added again. Deposits and staged invoices need reconciliation.
    if (j.invoiceDay >= '1900-01-01') continue
    const day = j.status === 'Completed' ? j.completionDay : j.scheduledEndDay
    if (day < '1900-01-01') return null
    if (day < start || day > end) continue
    if (j.valuePence === null) return null
    total += j.valuePence
  }
  return total
}
export function growthPercent(value: number | null, base: number | null) {
  return value === null || base === null || base <= 0
    ? null
    : (value / base - 1) * 100
}
export function weeklyMetrics(
  actual: number | null,
  remaining: number | null,
  baseline: number | null,
  growth: number | null,
) {
  const forecast =
    actual === null || remaining === null ? null : actual + remaining
  const target =
    baseline === null || growth === null
      ? null
      : Math.round(baseline * (1 + growth / 100))
  return {
    forecast,
    target,
    forecastGrowth: growthPercent(forecast, baseline),
    required:
      target === null || forecast === null
        ? null
        : Math.max(0, target - forecast),
    remainingRequired:
      target === null || actual === null ? null : Math.max(0, target - actual),
  }
}

/** Minimum additional pence required to exceed the comparable period. */
export function growthGap(value: number | null, baseline: number | null) {
  return value === null || baseline === null
    ? null
    : Math.max(0, baseline + 1 - value)
}
