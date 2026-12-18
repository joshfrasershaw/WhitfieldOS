/**
 * Types + formatting for GET /api/google/reporting (Search Console + GA4).
 * Mirrors worker/google.ts; the browser never sees Google credentials.
 */

export interface MetricComparison {
  value: number
  prior: number
  changePercent: number | null
}

export interface DateRange {
  startDate: string
  endDate: string
}

export interface SearchConsoleReport {
  configured: boolean
  error?: string
  site?: string
  range?: DateRange
  priorRange?: DateRange
  clicks?: MetricComparison
  impressions?: MetricComparison
  ctr?: MetricComparison
  position?: MetricComparison
  topQueries?: Array<{
    query: string
    clicks: number
    impressions: number
    ctr: number
    position: number
  }>
  topPages?: Array<{
    page: string
    clicks: number
    impressions: number
    ctr: number
    position: number
  }>
}

export interface AnalyticsReport {
  configured: boolean
  error?: string
  range?: DateRange
  priorRange?: DateRange
  sessions?: MetricComparison
  totalUsers?: MetricComparison
  conversions?: MetricComparison
  conversionMetric?: 'conversions' | 'keyEvents'
  channels?: Array<{ channel: string; sessions: number }>
  topPages?: Array<{ page: string; views: number; sessions: number }>
}

export interface GoogleReporting {
  generatedAt: string
  searchConsole: SearchConsoleReport
  analytics: AnalyticsReport
}

export const formatNumber = (value: number): string =>
  new Intl.NumberFormat('en-GB', { maximumFractionDigits: 0 }).format(value)

export const formatPercent = (fraction: number): string =>
  `${(fraction * 100).toFixed(1)}%`

export const formatPosition = (value: number): string => value.toFixed(1)

/**
 * "+12% vs prior 28 days" / "−4% vs prior 28 days" / "No prior data".
 * `lowerIsBetter` (average position) flips the good/bad direction.
 */
export function changeLabel(
  metric: MetricComparison | undefined,
  lowerIsBetter = false,
): { text: string; tone: 'good' | 'bad' | 'flat' } {
  if (!metric || metric.changePercent === null)
    return { text: 'No prior-period data', tone: 'flat' }
  const change = metric.changePercent
  if (Math.abs(change) < 0.5)
    return { text: 'Level with prior 28 days', tone: 'flat' }
  const arrow = change > 0 ? '▲' : '▼'
  const good = lowerIsBetter ? change < 0 : change > 0
  return {
    text: `${arrow} ${Math.abs(change).toFixed(0)}% vs prior 28 days`,
    tone: good ? 'good' : 'bad',
  }
}

export function rangeLabel(range: DateRange | undefined): string {
  if (!range) return ''
  const fmt = (iso: string) =>
    new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    })
  return `${fmt(range.startDate)} – ${fmt(range.endDate)}`
}

/** Trim a full page URL down to its path for display. */
export function pageLabel(page: string): string {
  try {
    const url = new URL(page)
    return url.pathname === '/' ? 'Homepage' : url.pathname
  } catch {
    return page === '/' ? 'Homepage' : page
  }
}
