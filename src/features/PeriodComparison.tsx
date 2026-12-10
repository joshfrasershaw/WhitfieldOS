import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useViewState } from '../lib/useViewState'
import type { PeriodKey } from '../lib/periodComparison'
import { comparisonPeriods, metricChange } from '../lib/periodComparison'
import type { PeriodResult, PeriodMetrics } from '../lib/periodComparison'
import {
  bookedSummary,
  londonDay,
  money,
  readApi,
  useDispatchData,
} from '../lib/dispatchData'

type ResponseData = {
  checkedAt: string
  errors: string[]
  periods: PeriodResult[]
}
const empty: PeriodMetrics = { revenue: null, jobs: null, ajv: null }
const dateLabel = (date: string) =>
  new Date(date + 'T12:00:00Z').toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })
const rangeLabel = (range: { start: string; end: string }) =>
  range.start === range.end
    ? dateLabel(range.end)
    : dateLabel(range.start) + ' – ' + dateLabel(range.end)
const count = (n: number | null) =>
  n === null ? '—' : n.toLocaleString('en-GB')
const pct = (n: number | null) =>
  n === null ? '—' : (n > 0 ? '+' : '') + n.toFixed(1) + '%'

export default function PeriodComparison({
  date,
  revision,
}: {
  date: string
  revision: number
}) {
  const [period, setPeriod] = useViewState<PeriodKey>('revenue.period', 'day')
  const location = useLocation()
  const requested = new URLSearchParams(location.search).get('period')
  const [override, setOverride] = useState<PeriodKey | null>(null)
  const selected =
    override ||
    (requested === 'day' ||
    requested === 'week' ||
    requested === 'month' ||
    requested === 'year'
      ? requested
      : period)
  const liveDay = selected === 'day' && date === londonDay()
  const diary = useDispatchData(date, date, liveDay)
  const expected = bookedSummary(diary.data, date, date)
  const key = date + '|' + revision + '|' + selected
  const [state, setState] = useState<{
    key: string
    data: ResponseData | null
    error: string
  }>({ key: '', data: null, error: '' })
  useEffect(() => {
    const controller = new AbortController()
    let active = true
    const timeout = window.setTimeout(() => {
      if (active) {
        setState({
          key,
          data: null,
          error: 'Comparison retrieval timed out. Refresh to retry.',
        })
        controller.abort()
      }
    }, 150000)
    async function run() {
      try {
        const result = await readApi<ResponseData>(
          '/api/servicem8/revenue-comparison?' +
            new URLSearchParams({ date, period: selected }),
          controller.signal,
        )
        if (
          !Array.isArray(result.periods) ||
          result.periods.length !== 1 ||
          result.periods[0].key !== selected
        )
          throw new Error('Invalid comparison response')
        if (active && !controller.signal.aborted)
          setState({ key, data: result, error: '' })
      } catch (e) {
        if (active && !controller.signal.aborted)
          setState({
            key,
            data: null,
            error: e instanceof Error ? e.message : 'Comparison unavailable',
          })
      } finally {
        window.clearTimeout(timeout)
      }
    }
    void run()
    return () => {
      active = false
      controller.abort()
      window.clearTimeout(timeout)
    }
  }, [date, key, selected])
  const current = state.key === key ? state : null
  const periods = comparisonPeriods(date).map(
    (p) =>
      current?.data?.periods.find((result) => result.key === p.key) || {
        ...p,
        currentMetrics: empty,
        priorMetrics: empty,
      },
  )
  return (
    <section
      className="wos-comparison"
      aria-label="Like-for-like revenue performance"
    >
      <div className="wos-comparison-heading">
        <div>
          <h2>Like-for-like performance</h2>
          <p>Invoice-dated job billing · excluding VAT</p>
        </div>
        <span role="status">
          {!current
            ? 'Retrieving comparisons…'
            : current.data
              ? 'ServiceM8 · ' +
                new Date(current.data.checkedAt).toLocaleTimeString('en-GB', {
                  timeZone: 'Europe/London',
                  hour: '2-digit',
                  minute: '2-digit',
                })
              : 'Unavailable'}
        </span>
      </div>
      {current?.error && (
        <p className="wos-warning" role="alert">
          {current.error.includes('429') || current.error.includes('rate limit')
            ? 'ServiceM8 is temporarily limiting requests. Please leave the app open without refreshing for a minute.'
            : current.error}
        </p>
      )}
      {!!current?.data?.errors.length && (
        <p className="wos-warning" role="alert">
          {current.data.errors.some((e) => e.includes('_429'))
            ? 'ServiceM8 is temporarily limiting requests. Available figures are shown; please avoid repeated refreshes.'
            : 'Some source records could not be retrieved. Incomplete totals are not shown.'}
        </p>
      )}
      <div className="app-period-tabs" aria-label="Reporting period">
        {periods.map((p) => (
          <button
            key={p.key}
            aria-pressed={selected === p.key}
            onClick={() => {
              setPeriod(p.key)
              setOverride(p.key)
            }}
          >
            {{ day: 'Day', week: 'Week', month: 'Month', year: 'Year' }[p.key]}
          </button>
        ))}
      </div>
      <div className="wos-comparison-grid">
        {periods
          .filter((p) => p.key === selected)
          .map((p) => (
            <article
              className={
                'wos-comparison-card' +
                (selected === p.key ? ' app-period-active' : '')
              }
              key={p.key}
            >
              <h3>{p.label}</h3>
              <div className="wos-comparison-dates">
                <div>
                  <span>This year</span>
                  <strong>{rangeLabel(p.current)}</strong>
                </div>
                <div>
                  <span>Last year</span>
                  <strong>{rangeLabel(p.prior)}</strong>
                </div>
              </div>
              {liveDay && (
                <div className="wos-live-booked" role="status">
                  Expected booked revenue · ex VAT
                  <strong>
                    {diary.loading || diary.enriching
                      ? 'Loading…'
                      : money(expected.total)}
                  </strong>
                  <small>
                    Scheduled value, not invoiced revenue. Today’s actuals are
                    still accumulating; prior year is a full day.
                  </small>
                </div>
              )}
              <table>
                <thead>
                  <tr>
                    <th scope="col">Metric</th>
                    <th scope="col">Current</th>
                    <th scope="col">Prior year</th>
                    <th scope="col">Change</th>
                  </tr>
                </thead>
                <tbody>
                  {(
                    [
                      { key: 'revenue', label: 'Revenue', format: money },
                      { key: 'jobs', label: 'Jobs', format: count },
                      { key: 'ajv', label: 'AJV', format: money },
                    ] as const
                  ).map((metric) => {
                    const now = p.currentMetrics[metric.key],
                      before = p.priorMetrics[metric.key]
                    const change = metricChange(liveDay ? null : now, before)
                    return (
                      <tr key={metric.key}>
                        <th scope="row">{metric.label}</th>
                        <td>
                          <strong>{metric.format(now)}</strong>
                        </td>
                        <td>{metric.format(before)}</td>
                        <td
                          className={
                            change.absolute === null || change.absolute === 0
                              ? ''
                              : change.absolute > 0
                                ? 'wos-comparison-up'
                                : 'wos-comparison-down'
                          }
                        >
                          <strong>
                            {liveDay ? 'Pending' : pct(change.percent)}
                          </strong>
                          <small>
                            {change.absolute === null
                              ? '—'
                              : (change.absolute > 0 ? '+' : '') +
                                metric.format(change.absolute)}
                          </small>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </article>
          ))}
      </div>
      <p className="wos-help">
        Day and week use the equivalent weekday 52 weeks earlier. Month and year
        use the same elapsed calendar dates, with leap-day adjustment. Today is
        a partial live day; its change is withheld until the day is complete.
        Job quantity counts distinct invoice-dated work orders or completed
        jobs, including confirmed zero-value jobs. AJV = total ex-VAT billing ÷
        that same job count. Zero jobs or incomplete billing means AJV is
        unavailable. Current billing lines are not a reconciled accounting
        ledger; holidays and closures are not adjusted.
      </p>
    </section>
  )
}
