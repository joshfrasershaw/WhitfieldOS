import { useEffect, useState } from 'react'
import { useViewState, useReportDate } from '../lib/useViewState'
import { RefreshCw, Copy } from 'lucide-react'
import {
  bookedSummary,
  comparableDay,
  dayLabel,
  londonDay,
  monday,
  money,
  shiftDay,
  useDispatchData,
  workingDays,
} from '../lib/dispatchData'
import {
  futureUninvoiced,
  growthPercent,
  growthGap,
  invoiceTotal,
  loadInvoices,
  weeklyMetrics,
} from '../lib/revenue'
import type { InvoiceWindow } from '../lib/revenue'
import PeriodComparison from './PeriodComparison'
import './dispatch.css'
const percent = (n: number | null) =>
  n === null ? '—' : (n > 0 ? '+' : '') + n.toFixed(1) + '%'
type Windows = {
  current: InvoiceWindow | null
  prior: InvoiceWindow | null
  last: InvoiceWindow | null
  error: string
  key: string
  loading: boolean
}
export default function RevenuePerformance() {
  const [date, setDate] = useReportDate('revenue.date', londonDay)
  const [revision, setRevision] = useState(0)
  const [forward, setForward] = useViewState('revenue.forward', 0)
  const [copied, setCopied] = useState(false)
  const [forecastOpen, setForecastOpen] = useState(false)
  const start = monday(date),
    end = shiftDay(start, 6),
    priorStart = comparableDay(start),
    priorEnd = comparableDay(end)
  const cutoff =
    date < londonDay() ? date : londonDay() < start ? start : londonDay()
  const queryKey = start + '|' + cutoff + '|' + revision
  const schedule = useDispatchData(start, end, forecastOpen)
  const futureStart = shiftDay(date, 1)
  const nextDays = workingDays(futureStart, shiftDay(futureStart, 30))
  const futureEnd = nextDays[Math.max(0, forward - 1)] || futureStart
  const outlook = useDispatchData(
    futureStart,
    futureEnd,
    forecastOpen && forward > 0,
  )
  const [windows, setWindows] = useState<Windows>({
    current: null,
    prior: null,
    last: null,
    error: '',
    key: '',
    loading: true,
  })
  useEffect(() => {
    if (!forecastOpen) return
    const c = new AbortController()
    const timeout = window.setTimeout(() => {
      if (!c.signal.aborted) {
        setWindows((w) =>
          w.key === queryKey
            ? { ...w, loading: false, error: 'Invoice retrieval timed out' }
            : {
                current: null,
                prior: null,
                last: null,
                error: 'Invoice retrieval timed out',
                key: queryKey,
                loading: false,
              },
        )
        c.abort()
      }
    }, 120000)
    const run = async () => {
      let current: InvoiceWindow | null = null,
        prior: InvoiceWindow | null = null,
        last: InvoiceWindow | null = null
      const issues: string[] = []
      try {
        for (const part of ['current', 'prior', 'last'] as const) {
          if (c.signal.aborted) return
          try {
            const result =
              part === 'current'
                ? await loadInvoices(start, cutoff, c.signal)
                : part === 'prior'
                  ? await loadInvoices(priorStart, priorEnd, c.signal)
                  : await loadInvoices(
                      shiftDay(start, -7),
                      shiftDay(start, -1),
                      c.signal,
                    )
            if (part === 'current') current = result
            else if (part === 'prior') prior = result
            else last = result
            if (result.error) issues.push(part + ': ' + result.error)
          } catch (e) {
            if (c.signal.aborted) return
            issues.push(
              part + ': ' + (e instanceof Error ? e.message : 'Unavailable'),
            )
          }
          if (!c.signal.aborted)
            setWindows({
              current,
              prior,
              last,
              error: issues.join(' · '),
              key: queryKey,
              loading: true,
            })
          if (issues.some((s) => s.includes('429') || s.includes('rate limit')))
            break
        }
        if (!c.signal.aborted)
          setWindows({
            current,
            prior,
            last,
            error: issues.join(' · '),
            key: queryKey,
            loading: false,
          })
      } finally {
        window.clearTimeout(timeout)
      }
    }
    void run()
    return () => {
      c.abort()
      window.clearTimeout(timeout)
    }
  }, [forecastOpen, queryKey, start, cutoff, priorStart, priorEnd])
  const w =
    windows.key === queryKey
      ? windows
      : {
          current: null,
          prior: null,
          last: null,
          error: '',
          key: queryKey,
          loading: true,
        }
  const daily = bookedSummary(schedule.data, date, date)
  const actual = invoiceTotal(w.current, start, cutoff)
  const prior = invoiceTotal(w.prior, priorStart, priorEnd)
  const dailyPrior = invoiceTotal(
    w.prior,
    comparableDay(date),
    comparableDay(date),
  )
  const priorWtd = invoiceTotal(w.prior, priorStart, comparableDay(cutoff))
  const last = invoiceTotal(w.last, shiftDay(start, -7), shiftDay(start, -1))
  const remaining = w.current
    ? futureUninvoiced(
        schedule.data,
        start,
        end,
        new Set(w.current.rows.map((r) => r.id)),
      )
    : null
  const weekly = weeklyMetrics(actual, remaining, prior, 0)
  const dailyGrowth = growthPercent(daily.total, dailyPrior)
  const weeklyGap = growthGap(weekly.forecast, prior)
  const actualGap = growthGap(actual, prior)
  const future = bookedSummary(outlook.data, futureStart, futureEnd)
  const [forwardBaseline, setForwardBaseline] = useState<{
    key: string
    value: number | null
    error: string
  }>({ key: '', value: null, error: '' })
  const forwardKey =
    futureStart + '|' + futureEnd + '|' + forward + '|' + revision
  useEffect(() => {
    if (!forecastOpen || !forward) return
    const c = new AbortController()
    const run = async () => {
      let total = 0
      try {
        const begin = comparableDay(futureStart),
          finish = comparableDay(futureEnd)
        for (let d = begin; d <= finish; d = shiftDay(d, 7)) {
          const lastDay = shiftDay(d, 6) < finish ? shiftDay(d, 6) : finish
          const window = await loadInvoices(d, lastDay, c.signal)
          const value = invoiceTotal(window, d, lastDay)
          if (value === null) throw new Error('Prior-year billing incomplete')
          total += value
        }
        if (!c.signal.aborted)
          setForwardBaseline({ key: forwardKey, value: total, error: '' })
      } catch (e) {
        if (!c.signal.aborted)
          setForwardBaseline({
            key: forwardKey,
            value: null,
            error: e instanceof Error ? e.message : 'Comparison unavailable',
          })
      }
    }
    void run()
    return () => c.abort()
  }, [forecastOpen, forward, futureStart, futureEnd, forwardKey])
  const forwardPrior =
    forwardBaseline.key === forwardKey ? forwardBaseline.value : null
  const report = [
    'Revenue briefing — ' +
      dayLabel(date) +
      ' ' +
      date.slice(0, 4) +
      ' (ex VAT)',
    'Scheduled completion-day billing: ' + money(daily.total) + '.',
    'Equivalent weekday ' +
      comparableDay(date) +
      ': ' +
      money(dailyPrior) +
      ' invoice-dated billing; forecast comparison ' +
      percent(dailyGrowth) +
      '.',
    'Week-to-date invoice-dated billing: ' +
      money(actual) +
      '; remaining uninvoiced scheduled work: ' +
      money(remaining) +
      '.',
    'Forecast weekly close: ' +
      money(weekly.forecast) +
      '; prior-year comparable week: ' +
      money(prior) +
      '.',
    'Additional unbooked revenue to beat last year: ' + money(weeklyGap) + '.',
    weeklyGap !== null && weeklyGap > 0
      ? 'Review accepted unscheduled work, quotation follow-up, cancellations and capacity for the remaining and forward trading days.'
      : 'Review forward bookings and protect profitable delivery; do not force same-day sales.',
    daily.total === null || weekly.forecast === null
      ? 'Some data is missing or still loading; do not treat unavailable figures as zero.'
      : 'Operational billing forecast, not reconciled accounting revenue.',
  ].join('\n')
  const metric = (label: string, value: string, detail: string) => (
    <div>
      <small>{label}</small>
      <strong>{value}</strong>
      <span>{detail}</span>
    </div>
  )
  return (
    <section className="wos-revenue">
      <header className="wos-heading">
        <div>
          <h1>Revenue Performance</h1>
          <p>
            Year-on-year growth, booked work and forward commercial performance
            · ex VAT
          </p>
        </div>
        <button
          className="wos-control"
          onClick={() => {
            schedule.reload()
            setRevision((n) => n + 1)
            setCopied(false)
          }}
        >
          <RefreshCw size={16} /> Refresh
        </button>
      </header>
      <div
        className="wos-toolbar"
        style={{ borderRadius: 8, marginBottom: 14 }}
      >
        <label>
          Reporting date{' '}
          <input
            aria-label="Reporting date"
            type="date"
            max={londonDay()}
            value={date}
            onChange={(e) => {
              if (e.target.value && e.target.value <= londonDay())
                setDate(e.target.value)
            }}
          />
        </label>
      </div>
      <PeriodComparison date={date} revision={revision} />
      <button
        className="wos-control wos-forecast-toggle"
        aria-expanded={forecastOpen}
        onClick={() => setForecastOpen((v) => !v)}
      >
        {forecastOpen ? 'Hide' : 'Load'} booked work & growth forecast
      </button>
      {forecastOpen && (
        <>
          <h2 className="wos-planning-heading">
            Booked work & growth forecast
          </h2>
          <p className="wos-help" role="status">
            {schedule.loading || schedule.enriching || w.loading
              ? 'Retrieving schedule and invoice billing…'
              : 'Reporting data retrieved where available.'}{' '}
            {schedule.error} {schedule.data?.scheduleError} {w.error}
          </p>
          <div className="wos-kpis">
            {metric(
              'Expected booked value',
              money(daily.total),
              daily.complete
                ? 'Completion-day attribution'
                : daily.unknown + ' unresolved records',
            )}
            {metric(
              'Equivalent day last year',
              money(dailyPrior),
              comparableDay(date),
            )}
            {metric(
              'Expected daily variance',
              money(
                daily.total === null || dailyPrior === null
                  ? null
                  : daily.total - dailyPrior,
              ),
              'Booked value less prior-year billing',
            )}
            {metric(
              'Expected daily growth',
              percent(dailyGrowth),
              comparableDay(date) + ' · invoice-date comparison',
            )}
          </div>
          <div className="wos-kpis">
            {metric(
              'Weekly closing forecast',
              money(weekly.forecast),
              'Invoice-dated actual + uninvoiced scheduled work',
            )}
            {metric(
              'Comparable week last year',
              money(prior),
              'Full equivalent trading week',
            )}
            {metric(
              'Additional bookings to beat last year',
              money(weeklyGap),
              'Growth gap beyond existing forecast',
            )}
            {metric(
              'Forecast growth',
              percent(weekly.forecastGrowth),
              'Against 52-week earlier baseline',
            )}
          </div>
          <section className="wos-report-panel">
            <h2>
              Trading week · {dayLabel(start)}–{dayLabel(end)}
            </h2>
            <table>
              <thead>
                <tr>
                  <th>Measure</th>
                  <th>Ex VAT</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ['Invoice-dated billing to date', money(actual)],
                  ['Equivalent elapsed weekdays last year', money(priorWtd)],
                  ['Remaining scheduled uninvoiced value', money(remaining)],
                  ['Prior-year comparable full week', money(prior)],
                  ['Last week invoice-dated billing', money(last)],
                  ['Additional billing to beat last year', money(actualGap)],
                ].map(([label, value]) => (
                  <tr key={label}>
                    <td>{label}</td>
                    <td>
                      <strong>{value}</strong>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="wos-help">
              52-week weekday alignment; Christmas, bank holidays and 53-week
              trading-year exceptions require an agreed trading calendar.
              Invoice date can be populated at completion; totals use current
              billing lines and are not reconciled to Xero or credit notes.
              Pre-invoiced jobs are excluded from the remaining forecast to
              prevent duplication; staged invoices require reconciliation.
            </p>
          </section>
          <section className="wos-report-panel">
            <h2>Daily booked revenue</h2>
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Booked</th>
                  <th>Last year</th>
                  <th>Variance</th>
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: 7 }, (_, i) => shiftDay(start, i)).map(
                  (d) => {
                    const sum = bookedSummary(schedule.data, d, d)
                    const p = invoiceTotal(
                      w.prior,
                      comparableDay(d),
                      comparableDay(d),
                    )
                    return (
                      <tr key={d}>
                        <td>{dayLabel(d)}</td>
                        <td>{money(sum.total)}</td>
                        <td>{money(p)}</td>
                        <td>
                          {money(
                            sum.total === null || p === null
                              ? null
                              : sum.total - p,
                          )}
                        </td>
                      </tr>
                    )
                  },
                )}
              </tbody>
            </table>
          </section>
          <section className="wos-report-panel">
            <h2>Forward bookings</h2>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {[5, 10, 20].map((n) => (
                <button
                  key={n}
                  className="wos-control"
                  aria-pressed={forward === n}
                  onClick={() => setForward(n)}
                >
                  Next {n} working days
                </button>
              ))}
            </div>
            {forward > 0 ? (
              <p>
                {outlook.loading || outlook.enriching
                  ? 'Loading forward bookings…'
                  : money(future.total) +
                    ' booked · ' +
                    money(forwardPrior) +
                    ' equivalent period last year · ' +
                    percent(growthPercent(future.total, forwardPrior)) +
                    ' expected growth. ' +
                    (forwardBaseline.key !== forwardKey
                      ? 'Loading historical comparison…'
                      : forwardBaseline.error ||
                        (future.complete
                          ? 'Additional bookings to beat last year: ' +
                            money(growthGap(future.total, forwardPrior))
                          : future.unknown + ' unresolved records.'))}{' '}
                {outlook.error}
              </p>
            ) : (
              <p className="wos-help">
                Choose a horizon to retrieve future work without unnecessary
                upstream requests.
              </p>
            )}
          </section>
          <section className="wos-report-panel">
            <div className="wos-detail-title">
              <h2>Management briefing for George</h2>
              <button
                className="wos-control"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(report)
                    setCopied(true)
                  } catch {
                    setCopied(false)
                  }
                }}
              >
                <Copy size={16} /> {copied ? 'Copied' : 'Copy briefing'}
              </button>
            </div>
            <textarea
              readOnly
              aria-label="Daily management briefing"
              value={report}
            />
          </section>
        </>
      )}
    </section>
  )
}
