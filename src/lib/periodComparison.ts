export type PeriodKey = 'day' | 'week' | 'month' | 'year'
export type DateRange = { start: string; end: string }
export type ComparisonPeriod = {
  key: PeriodKey
  label: string
  current: DateRange
  prior: DateRange
}
export type ComparisonJob = {
  id: string
  day: string
  valuePence: number | null
}
export type PeriodMetrics = {
  revenue: number | null
  jobs: number | null
  ajv: number | null
}
export type PeriodResult = ComparisonPeriod & {
  currentMetrics: PeriodMetrics
  priorMetrics: PeriodMetrics
}

const shift = (date: string, days: number) =>
  new Date(Date.parse(date + 'T12:00:00Z') + days * 86400000)
    .toISOString()
    .slice(0, 10)
const monday = (date: string) =>
  shift(date, -((new Date(date + 'T12:00:00Z').getUTCDay() + 6) % 7))
export function previousCalendarDate(date: string) {
  const year = Number(date.slice(0, 4)) - 1
  const month = Number(date.slice(5, 7))
  const day = Math.min(
    Number(date.slice(8, 10)),
    new Date(Date.UTC(year, month, 0)).getUTCDate(),
  )
  return (
    String(year).padStart(4, '0') +
    '-' +
    String(month).padStart(2, '0') +
    '-' +
    String(day).padStart(2, '0')
  )
}
export function comparisonPeriods(date: string): ComparisonPeriod[] {
  const weekday = shift(date, -364)
  const calendar = previousCalendarDate(date)
  const range = (start: string, end: string) => ({ start, end })
  return [
    {
      key: 'day',
      label: 'Day',
      current: range(date, date),
      prior: range(weekday, weekday),
    },
    {
      key: 'week',
      label: 'Week to date',
      current: range(monday(date), date),
      prior: range(monday(weekday), weekday),
    },
    {
      key: 'month',
      label: 'Month to date',
      current: range(date.slice(0, 7) + '-01', date),
      prior: range(calendar.slice(0, 7) + '-01', calendar),
    },
    {
      key: 'year',
      label: 'Year to date',
      current: range(date.slice(0, 4) + '-01-01', date),
      prior: range(calendar.slice(0, 4) + '-01-01', calendar),
    },
  ]
}
export function periodMetrics(
  rows: ComparisonJob[] | null,
  range: DateRange,
): PeriodMetrics {
  if (rows === null) return { revenue: null, jobs: null, ajv: null }
  const unique = [
    ...new Map(
      rows
        .filter((r) => r.day >= range.start && r.day <= range.end)
        .map((r) => [r.id, r]),
    ).values(),
  ]
  const jobs = unique.length
  const revenue = unique.some((r) => r.valuePence === null)
    ? null
    : unique.reduce((sum, r) => sum + (r.valuePence ?? 0), 0)
  return {
    revenue,
    jobs,
    ajv: revenue === null || jobs === 0 ? null : Math.round(revenue / jobs),
  }
}
export function metricChange(current: number | null, prior: number | null) {
  return {
    absolute: current === null || prior === null ? null : current - prior,
    percent:
      current === null || prior === null || prior <= 0
        ? null
        : (current / prior - 1) * 100,
  }
}
