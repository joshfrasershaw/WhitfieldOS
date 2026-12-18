import { Discrepancies } from './Inventory'
import SocialOverview from './SocialOverview'
import ThemeToggle from '../components/ThemeToggle'
import type { CSSProperties } from 'react'
import { engineerTone } from '../lib/visualIdentity'
import { parseJobTitle } from '../lib/jobTitle'
import { useEffect, useRef, useState } from 'react'
import { metricChange, comparisonPeriods } from '../lib/periodComparison'
import type { PeriodKey, PeriodResult } from '../lib/periodComparison'
import { useViewState } from '../lib/useViewState'
import { engineerName, markerStatus } from '../lib/dispatchMap'
import { loadDiaryPreferences, visibleStaff } from '../lib/diaryPreferences'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  ArrowUpRight,
  ChevronRight,
  ChevronLeft,
  CalendarDays,
  Wrench,
  Wallet,
  PhoneIncoming,
  FileText,
  RefreshCw,
  MapPin,
  ChartNoAxesCombined,
  Clock3,
  Sparkles,
  Plus,
  Plug,
  ClipboardCheck,
  Route,
} from 'lucide-react'
import { Panel, Empty, PageHeader } from '../components/ui'
import {
  bookedSummary,
  comparableDay,
  shiftDay,
  isJob,
  londonDay,
  money,
  timeLabel,
  useDispatchData,
  readApi,
} from '../lib/dispatchData'
const kpis = [
  {
    title: 'Jobs Scheduled Today',
    detail: 'Distinct jobs scheduled for today',
    icon: Wrench,
    to: 'dispatch',
  },
  {
    title: 'Expected Revenue Today',
    detail: 'Scheduled completion-day value, ex VAT',
    icon: Wallet,
    to: 'revenue-performance',
  },
  {
    title: 'Jobs Remaining Today',
    detail: 'Scheduled work orders not completed',
    icon: Clock3,
    to: 'dispatch',
  },
  {
    title: 'Revenue — Month to Date',
    detail: 'Invoice-dated job billing, ex VAT',
    icon: Wallet,
    to: 'revenue-performance',
  },
  {
    title: 'New Enquiries',
    detail: 'New opportunities to help',
    icon: PhoneIncoming,
    to: 'opportunities',
  },
  {
    title: 'Outstanding Quotations',
    detail: 'Sent quotes still in Quote status',
    icon: FileText,
    to: 'quotes',
  },
  {
    title: 'Upcoming Service Renewals',
    detail: 'Relationships worth keeping',
    icon: RefreshCw,
    to: 'renewals',
  },
]
type ReorderProduct = {
  id: string
  sku: string
  name: string
  quantity: number
  min_stock?: number | null
  max_stock?: number | null
  colour?: string | null
  size?: string | null
  supplier?: string | null
}
function ReorderPanel() {
  const [rows, setRows] = useState<ReorderProduct[] | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    let reading = false
    async function load() {
      if (reading || controller.signal.aborted) return
      reading = true
      try {
        const next: ReorderProduct[] = []
        for (let offset = 0; ; offset += 500) {
          const response = await fetch('/api/inventory?offset=' + offset, {
            cache: 'no-store',
            signal: controller.signal,
          })
          if (!response.ok) throw new Error('Inventory unavailable')
          const data = (await response.json()) as {
            products?: ReorderProduct[]
          }
          if (!Array.isArray(data.products))
            throw new Error('Invalid inventory response')
          next.push(
            ...data.products.filter(
              (p) =>
                p.min_stock != null &&
                p.max_stock != null &&
                p.quantity < p.min_stock,
            ),
          )
          if (data.products.length < 500) break
        }
        if (!controller.signal.aborted) {
          setRows(
            next.sort(
              (a, b) => a.quantity - b.quantity || a.name.localeCompare(b.name),
            ),
          )
          setFailed(false)
        }
      } catch {
        if (!controller.signal.aborted) setFailed(true)
      } finally {
        reading = false
      }
    }
    void load()
    const refresh = () => {
      if (!document.hidden) void load()
    }
    const timer = window.setInterval(refresh, 60000)
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      controller.abort()
      window.clearInterval(timer)
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])
  return (
    <section
      className={
        'stock-panel ' +
        (failed || rows === null
          ? 'stock-unknown'
          : rows.length
            ? 'stock-attention'
            : 'stock-clear')
      }
      aria-label="Stock to reorder"
      style={{
        background: 'var(--theme-surface, #fff)',
        border: '1px solid var(--theme-line, #dce3e7)',
        borderRadius: 14,
        padding: 16,
        margin: '12px 0',
        minWidth: 0,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <h2 style={{ fontSize: 18, margin: 0 }}>Stock to reorder</h2>
        <Link
          to="/inventory?view=reorder"
          style={{ color: 'var(--theme-link, #235994)', fontWeight: 600 }}
        >
          View inventory{' '}
          <ChevronRight
            size={15}
            style={{ display: 'inline', verticalAlign: 'middle' }}
          />
        </Link>
      </div>
      <p
        role="status"
        style={{
          margin: '10px 0',
          fontWeight: 600,
          color: rows?.length
            ? 'var(--theme-danger, #a52b21)'
            : 'var(--theme-muted, #565c5d)',
        }}
      >
        {failed
          ? 'Stock check unavailable'
          : rows === null
            ? 'Checking stock…'
            : rows.length === 0
              ? 'No products below their minimum'
              : rows.length +
                (rows.length === 1
                  ? ' product needs ordering'
                  : ' products need ordering')}
      </p>
      {failed && rows && (
        <small>
          Last available stock results shown. Refresh before ordering.
        </small>
      )}
      {rows && rows.length > 0 && (
        <div style={{ maxHeight: 420, overflowY: 'auto' }}>
          {rows.map((p) => (
            <div
              key={p.id}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 12,
                padding: '12px 0',
                borderTop: '1px solid #e5e8eb',
              }}
            >
              <div style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                <strong>{p.name}</strong>
                <small
                  style={{
                    display: 'block',
                    color: 'var(--theme-muted, #565c5d)',
                  }}
                >
                  {[p.colour, p.size, p.supplier].filter(Boolean).join(' · ') ||
                    p.sku}
                </small>
                <small
                  style={{
                    display: 'block',
                    color: 'var(--theme-muted, #565c5d)',
                  }}
                >
                  {p.quantity} in stock · Min {p.min_stock} · Target{' '}
                  {p.max_stock}
                </small>
              </div>
              <strong
                style={{ flexShrink: 0, color: 'var(--theme-danger, #a52b21)' }}
              >
                Order {(p.max_stock ?? 0) - p.quantity}
              </strong>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
export default function Dashboard() {
  const now = new Date()
  const today = londonDay()
  const [selectedDate, setSelectedDate] = useViewState('home.date', londonDay)
  const [mobile, setMobile] = useState(
    () => window.matchMedia('(max-width: 800px)').matches,
  )
  useEffect(() => {
    const media = window.matchMedia('(max-width: 800px)')
    const change = () => setMobile(media.matches)
    media.addEventListener('change', change)
    return () => media.removeEventListener('change', change)
  }, [])
  const date = mobile ? selectedDate : today
  const dateTitle =
    date === today
      ? 'Today'
      : date === shiftDay(today, -1)
        ? 'Yesterday'
        : date === shiftDay(today, 1)
          ? 'Tomorrow'
          : 'Daily overview'
  const touch = useRef<{ x: number; y: number } | null>(null)
  const dateQuery = '?date=' + date
  const diaryLink = '/diary/all' + dateQuery
  const revenueLink = '/revenue-performance' + dateQuery
  const { data, loading, enriching, error, reload } = useDispatchData(
    date,
    date,
  )
  const [syncVersion, setSyncVersion] = useState(0)
  const comparisonFresh = useRef(0)
  function sync() {
    reload()
    setSyncVersion((v) => v + 1)
  }
  const summary = bookedSummary(data, date, date)
  const [period, setPeriod] = useState<PeriodKey>('day')
  const reportDate = period === 'day' ? date : date > today ? today : date
  const reportKey = reportDate + '/' + period + '/' + syncVersion
  const priorDate = comparableDay(date)
  const [comparison, setComparison] = useState<{
    key: string
    result: PeriodResult | null
  } | null>(null)
  const ready = !!data && !data.scheduleError && !loading && !enriching
  useEffect(() => {
    if (!mobile || loading || enriching || (period === 'day' && !ready)) return
    const controller = new AbortController()
    const timer = window.setTimeout(
      () => {
        if (!controller.signal.aborted)
          setComparison({ key: reportKey, result: null })
        controller.abort()
      },
      period === 'day' ? 45000 : 150000,
    )
    async function run() {
      try {
        const params = new URLSearchParams({ date: reportDate, period })
        if (period === 'day') params.set('priorOnly', '1')
        if (syncVersion > comparisonFresh.current && period !== 'day')
          params.set('fresh', '1')
        const result = await readApi<{ periods: PeriodResult[] }>(
          '/api/servicem8/revenue-comparison?' + params,
          controller.signal,
        )
        const expected = comparisonPeriods(reportDate).find(
          (p) => p.key === period,
        )
        const row = result.periods.find(
          (p) =>
            p.key === period &&
            p.prior.start === expected?.prior.start &&
            p.prior.end === expected?.prior.end &&
            p.current.start === expected?.current.start &&
            p.current.end === expected?.current.end,
        )
        if (!controller.signal.aborted)
          setComparison({ key: reportKey, result: row ?? null })
      } catch {
        if (!controller.signal.aborted)
          setComparison({ key: reportKey, result: null })
      } finally {
        if (!controller.signal.aborted) comparisonFresh.current = syncVersion
        window.clearTimeout(timer)
      }
    }
    void run()
    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [
    mobile,
    period,
    reportDate,
    reportKey,
    ready,
    syncVersion,
    loading,
    enriching,
  ])
  const compared = comparison?.key === reportKey ? comparison.result : null
  const priorRevenue = compared?.priorMetrics.revenue ?? null
  const heroRevenue =
    period === 'day'
      ? ready && summary.complete
        ? summary.total
        : null
      : (compared?.currentMetrics.revenue ?? null)
  const growth = metricChange(heroRevenue, priorRevenue).percent
  const growthText =
    growth === null
      ? '—'
      : Math.abs(growth) < 0.05
        ? '0.0%'
        : (growth > 0 ? '+' : '') + growth.toFixed(1) + '%'
  const comparisonLoading =
    comparison?.key !== reportKey &&
    (period !== 'day' || (!error && !data?.scheduleError))
  const heroLabel =
    period === 'day'
      ? date === today
        ? 'Expected revenue'
        : date > today
          ? 'Booked value'
          : 'Booked revenue'
      : period === 'week'
        ? 'Week to date'
        : period === 'month'
          ? 'Month to date'
          : 'Year to date'
  const [commercial, setCommercial] = useState<{
    day: string
    quotes: number | null
    quoteStatus: string
    month: number | null
    monthStatus: string
  }>({
    day: '',
    quotes: null,
    quoteStatus: 'Loading',
    month: null,
    monthStatus: 'Loading',
  })
  useEffect(() => {
    const controller = new AbortController()
    const update = (patch: Partial<typeof commercial>) => {
      if (!controller.signal.aborted)
        setCommercial((previous) => ({
          ...(previous.day === date
            ? previous
            : {
                quotes: null,
                quoteStatus: 'Loading',
                month: null,
                monthStatus: 'Loading',
              }),
          ...patch,
          day: date,
        }))
    }
    async function counts() {
      try {
        const result = await readApi<{
          outstandingQuotes: number | null
          quoteError?: string
        }>('/api/servicem8/dashboard-counts', controller.signal)
        update({
          quotes: result.outstandingQuotes,
          quoteStatus:
            result.outstandingQuotes === null ? 'Unavailable' : 'ServiceM8',
        })
      } catch {
        update({ quotes: null, quoteStatus: 'Unavailable' })
      }
    }
    async function month() {
      try {
        const result = await readApi<{
          periods: { currentMetrics: { revenue: number | null } }[]
          checkedAt: string
        }>(
          '/api/servicem8/revenue-comparison?' +
            new URLSearchParams({ date, period: 'month', cached: '1' }),
          controller.signal,
        )
        const value = result.periods[0]?.currentMetrics.revenue ?? null
        update({
          month: value,
          monthStatus:
            value === null
              ? 'Open Revenue to load'
              : 'ServiceM8 · ' +
                new Date(result.checkedAt).toLocaleTimeString('en-GB', {
                  hour: '2-digit',
                  minute: '2-digit',
                  timeZone: 'Europe/London',
                }),
        })
      } catch {
        update({ month: null, monthStatus: 'Open Revenue to load' })
      }
    }
    if (!mobile) {
      if (date === today) void counts()
      void month()
    }
    return () => controller.abort()
  }, [date, today, mobile])
  const jobs = new Map(data?.jobs.map((j) => [j.id, j]))
  const activities = (data?.activities || []).filter((a) => {
    const j = jobs.get(a.jobId)
    return !j?.excluded && (!isJob(j) || j.status !== 'Quote')
  })
  const homeActivities = (data?.activities || []).filter((a) => {
    const job = jobs.get(a.jobId)
    return !job?.excluded || !!job.status
  })
  const resolved =
    !!data &&
    !data.scheduleError &&
    !(data.pendingJobIds || []).length &&
    !(data.errors || []).some((e) => !jobs.has(e.id)) &&
    !loading &&
    !enriching &&
    (data.activities || []).every((a) => jobs.has(a.jobId))
  const work = activities.filter((a) => isJob(jobs.get(a.jobId)))
  const activeCount = resolved ? new Set(work.map((a) => a.jobId)).size : null
  const remainingCount = resolved
    ? new Set(
        work
          .filter((a) => {
            const j = jobs.get(a.jobId)
            return isJob(j) && j.status === 'Work Order'
          })
          .map((a) => a.jobId),
      ).size
    : null
  const connected = !!data && !data.scheduleError
  const average =
    summary.complete &&
    !loading &&
    !enriching &&
    summary.total !== null &&
    summary.count > 0
      ? Math.round(summary.total / summary.count)
      : null
  const engineers = visibleStaff(data?.staff || [], loadDiaryPreferences())
  const remainingFor = (id: string) =>
    resolved && !data?.staffError
      ? new Set(
          work
            .filter((a) => {
              const job = jobs.get(a.jobId)
              return (
                a.staffId === id &&
                isJob(job) &&
                (date !== today || job.status === 'Work Order')
              )
            })
            .map((a) => a.jobId),
        ).size
      : null
  const current =
    commercial.day === date
      ? commercial
      : {
          quotes: null,
          quoteStatus: 'Loading',
          month: null,
          monthStatus: 'Loading',
        }
  const liveValue = (title: string) => {
    switch (title) {
      case 'Jobs Scheduled Today':
        return activeCount === null ? '—' : String(activeCount)
      case 'Jobs Remaining Today':
        return remainingCount === null ? '—' : String(remainingCount)
      case 'Expected Revenue Today':
        return money(loading || enriching ? null : summary.total)
      case 'Revenue — Month to Date':
        return money(current.month)
      case 'Outstanding Quotations':
        return current.quotes === null ? '—' : String(current.quotes)
      default:
        return '—'
    }
  }
  const liveStatus = (title: string) => {
    if (title === 'Revenue — Month to Date') return current.monthStatus
    if (title === 'Outstanding Quotations') return current.quoteStatus
    if (title === 'Expected Revenue Today')
      return loading || enriching
        ? 'Loading'
        : summary.complete
          ? 'ServiceM8'
          : connected
            ? 'Incomplete billing'
            : 'Unavailable'
    if (title === 'Jobs Scheduled Today' || title === 'Jobs Remaining Today')
      return loading || enriching
        ? 'Loading'
        : resolved
          ? 'ServiceM8'
          : 'Unavailable'
    return 'Source not connected'
  }
  return (
    <>
      <div className="mobile-dashboard app-daily-home">
        <header className="app-section-heading app-home-heading">
          <div>
            <h1>{dateTitle}</h1>
            <p>
              {new Date(date + 'T12:00:00Z').toLocaleDateString('en-GB', {
                weekday: 'long',
                timeZone: 'UTC',
              })}
            </p>
          </div>
          <div className="app-home-sync">
            <span className="app-source" role="status">
              {loading || enriching
                ? 'Updating…'
                : connected &&
                    data?.checkedAt &&
                    Number.isFinite(Date.parse(data.checkedAt))
                  ? 'Synced ' +
                    new Date(data.checkedAt).toLocaleTimeString('en-GB', {
                      hour: '2-digit',
                      minute: '2-digit',
                      timeZone: 'Europe/London',
                    })
                  : 'Data unavailable'}
            </span>
            <button
              type="button"
              aria-label="Refresh Home"
              title="Refresh from ServiceM8"
              disabled={loading || enriching}
              onClick={sync}
            >
              <RefreshCw size={19} />
            </button>
            <ThemeToggle />
          </div>
        </header>
        {mobile && (
          <>
            <ReorderPanel />
            <Discrepancies compact />
          </>
        )}
        <div
          className="app-home-date"
          aria-label="Daily reporting date"
          onTouchStart={(e) => {
            touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }
          }}
          onTouchCancel={() => {
            touch.current = null
          }}
          onTouchEnd={(e) => {
            const start = touch.current
            touch.current = null
            if (!start) return
            const dx = e.changedTouches[0].clientX - start.x,
              dy = e.changedTouches[0].clientY - start.y
            if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5)
              setSelectedDate((d) => shiftDay(d, dx < 0 ? 1 : -1))
          }}
        >
          <button
            type="button"
            aria-label="Previous day"
            onClick={() => setSelectedDate((d) => shiftDay(d, -1))}
          >
            <ChevronLeft size={22} />
          </button>
          <label className="app-home-date-picker">
            <CalendarDays size={18} />
            <span>
              {new Date(date + 'T12:00:00Z').toLocaleDateString('en-GB', {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
                timeZone: 'UTC',
              })}
            </span>
            <input
              type="date"
              aria-label="Home reporting date"
              value={date}
              onChange={(e) => {
                if (e.target.value) setSelectedDate(e.target.value)
              }}
            />
          </label>
          <button
            type="button"
            aria-label="Next day"
            onClick={() => setSelectedDate((d) => shiftDay(d, 1))}
          >
            <ChevronRight size={22} />
          </button>
          <button
            type="button"
            className="app-home-today"
            onClick={() => setSelectedDate(today)}
          >
            Today
          </button>
        </div>
        <section
          className="app-surface app-today-summary"
          aria-label="Daily business performance"
        >
          <div className="app-revenue-panel">
            <div
              className="app-home-periods"
              role="group"
              aria-label="Revenue period"
            >
              {(['day', 'week', 'month', 'year'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  aria-pressed={period === p}
                  onClick={() => setPeriod(p)}
                >
                  {p[0].toUpperCase() + p.slice(1)}
                </button>
              ))}
            </div>
            <Link
              className="app-revenue-hero"
              to={
                '/revenue-performance?date=' + reportDate + '&period=' + period
              }
            >
              <span>
                {heroLabel} <small>ex VAT</small>
              </span>
              <strong>{money(heroRevenue)}</strong>
              <small
                className="app-home-yoy"
                title={
                  period === 'day'
                    ? 'Equivalent weekday ' +
                      priorDate +
                      ' · prior invoice-date revenue versus booked value, ex VAT'
                    : 'Invoiced revenue for equivalent periods, ex VAT'
                }
              >
                <span>
                  Last year {comparisonLoading ? '…' : money(priorRevenue)}
                </span>
                <b
                  className={
                    growth === null || Math.abs(growth) < 0.05
                      ? 'is-neutral'
                      : growth > 0
                        ? 'is-up'
                        : 'is-down'
                  }
                  aria-label={
                    growth === null
                      ? 'Percentage change unavailable'
                      : growthText + ' versus last year'
                  }
                >
                  {growthText}
                </b>
                <ChevronRight size={17} />
              </small>
              {period !== 'day' && (
                <small className="app-home-period-note">
                  Invoiced · through{' '}
                  {new Date(reportDate + 'T12:00:00Z').toLocaleDateString(
                    'en-GB',
                    { day: 'numeric', month: 'short', timeZone: 'UTC' },
                  )}
                </small>
              )}
            </Link>
          </div>
          <div className="app-today-stats">
            <Link to={diaryLink}>
              <span>Scheduled jobs</span>
              <strong>{liveValue('Jobs Scheduled Today')}</strong>
              {activeCount === null && <small>Unavailable</small>}
            </Link>
            <Link to={revenueLink}>
              <span>Average job value</span>
              <strong>{money(average)}</strong>
              <small>
                {average !== null && summary.count !== activeCount
                  ? summary.count + ' completion-day jobs'
                  : 'Ex VAT · per job'}
              </small>
            </Link>
          </div>
          <div className="app-home-remaining-heading">
            <span>
              {date === today ? 'Jobs remaining' : 'Jobs by engineer'}
            </span>
            <small>
              {date === today && remainingCount !== null && remainingCount === 0
                ? 'All work orders complete'
                : ''}
            </small>
          </div>
          <div className="app-home-engineers">
            {engineers.map((s) => {
              const n = remainingFor(s.id)
              return (
                <Link
                  key={s.id}
                  to={'/diary/' + s.id + dateQuery}
                  state={{ mhFrom: true }}
                >
                  <span>{engineerName(s.name).split(' ')[0] || s.name}</span>
                  <strong
                    className={
                      n === null
                        ? ''
                        : n === 0 && date === today
                          ? 'is-complete'
                          : 'is-outstanding'
                    }
                  >
                    {n === null ? '—' : n}
                  </strong>
                  <small>
                    {n === null
                      ? 'Unavailable'
                      : date !== today
                        ? n === 1
                          ? 'Job'
                          : 'Jobs'
                        : n === 0
                          ? 'None remaining'
                          : 'Remaining'}
                  </small>
                </Link>
              )
            })}
            {!engineers.length && (
              <p className="app-list-empty">
                {loading
                  ? 'Loading engineers…'
                  : 'Engineer data unavailable or hidden'}
              </p>
            )}
          </div>
        </section>
        {date < today && (
          <p className="app-home-note">
            Historical diary and billing as currently recorded in ServiceM8, not
            an archived end-of-day snapshot.
          </p>
        )}
        {error && (
          <p className="app-home-note app-home-error" role="status">
            {error.includes('429') || error.includes('limit')
              ? 'ServiceM8 is limiting requests. Some figures may be unavailable.'
              : 'Some diary information is unavailable.'}
          </p>
        )}
        <Link
          className="app-home-postcode"
          to={'/route-planner?mode=diary&date=' + date}
        >
          <MapPin size={24} />
          <span>
            <strong>Check postcode</strong>
            <small>See where a new job fits into the route</small>
          </span>
          <ChevronRight size={20} />
        </Link>
        <section aria-label="Selected day jobs">
          <div className="app-section-heading">
            <h2 className="app-section-label">
              {dateTitle === 'Today'
                ? 'Today’s jobs'
                : dateTitle === 'Yesterday'
                  ? 'Yesterday’s jobs'
                  : 'Scheduled jobs'}
            </h2>
            <Link to={diaryLink}>
              View diary <ChevronRight size={15} />
            </Link>
          </div>
          <div className="app-surface app-list">
            {[...homeActivities]
              .sort((a, b) => a.start.localeCompare(b.start))
              .slice(0, 8)
              .map((a) => {
                const job = jobs.get(a.jobId)
                const staffName =
                  data?.staff.find((s) => s.id === a.staffId)?.name || ''
                const status = job?.status
                const marker =
                  status === 'Unsuccessful'
                    ? { code: 'U', name: status, className: 'problem' }
                    : status?.toLowerCase() === 'in progress'
                      ? {
                          code: 'P',
                          name: 'In progress',
                          className: 'progress',
                        }
                      : markerStatus(status)
                return (
                  <Link
                    className={
                      'app-list-row app-diary-preview home-status-' +
                      marker.className
                    }
                    style={
                      {
                        '--w-engineer-tone': engineerTone(a.staffId, staffName),
                      } as CSSProperties
                    }
                    to={job?.number ? '/records/job/' + job.id : diaryLink}
                    state={{ mhFrom: true }}
                    key={a.id}
                  >
                    <span
                      className={'app-home-status ' + marker.className}
                      aria-hidden="true"
                    >
                      {marker.code}
                    </span>
                    <span className="app-home-job-details">
                      <span className="app-home-job-heading">
                        <b>{timeLabel(a.start)}</b>
                        <strong>
                          {job?.number
                            ? '#' +
                              job.number +
                              ' · ' +
                              (job.area || 'Scheduled job')
                            : 'Job details pending'}
                        </strong>
                      </span>
                      <small className="app-home-job-meta">
                        <span
                          className="app-home-engineer-dot"
                          aria-hidden="true"
                        />
                        <span>
                          {engineerName(staffName).split(/\s+/)[0] ||
                            'Engineer unavailable'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="app-home-job-status-label">
                          {status === 'Work Order'
                            ? 'Work order'
                            : status
                              ? marker.name
                              : 'Scheduled'}
                        </span>
                      </small>
                    </span>
                    <ChevronRight size={16} />
                  </Link>
                )
              })}
            {!homeActivities.length && (
              <p className="app-list-empty">
                {loading
                  ? 'Loading selected day…'
                  : connected
                    ? 'No appointments returned'
                    : 'Diary unavailable'}
              </p>
            )}
          </div>
        </section>
        <Link className="app-settings-link" to="/integrations">
          Connections & system settings <ChevronRight size={16} />
        </Link>
      </div>
      <div className="desktop-dashboard">
        <PageHeader
          title="Dashboard"
          description="Your business. One clear picture."
          kicker="THE WHITFIELD WORKSPACE"
        >
          <div className="date-block">
            <CalendarDays size={17} />
            <span>
              {new Intl.DateTimeFormat('en-GB', {
                weekday: 'short',
                day: 'numeric',
                month: 'long',
                year: 'numeric',
                timeZone: 'Europe/London',
              }).format(now)}
            </span>
          </div>
        </PageHeader>
        <section className="welcome-banner">
          <div>
            <h2>A clear view starts here.</h2>
            <p>
              Your operational overview, drawing on the ServiceM8 diary and
              billing records where available.
            </p>
          </div>
          <Link to="/integrations">
            Explore integrations <ArrowRight size={16} />
          </Link>
          <img
            className="welcome-van"
            src="/brand/whitfield-van.jpg"
            alt="Whitfield branded service van illustration"
            width={250}
            height={125}
          />
        </section>
        {!mobile && (
          <>
            <ReorderPanel />
            <Discrepancies compact />
          </>
        )}
        <div className="section-label">
          <h2>Business at a glance</h2>
          <span>
            <span className="hollow-dot" />{' '}
            {connected
              ? 'Operational data available'
              : loading
                ? 'Checking ServiceM8'
                : 'Awaiting connected data'}
          </span>
        </div>
        <div className="kpi-grid">
          {kpis.map((k) => (
            <Link
              to={
                k.title === 'Revenue — Month to Date'
                  ? '/revenue-performance?period=month'
                  : `/${k.to}`
              }
              className={
                'kpi ' +
                (liveStatus(k.title) === 'Source not connected'
                  ? 'kpi-quiet'
                  : 'kpi-live')
              }
              key={k.title}
            >
              <div className="kpi-top">
                <span>{k.title}</span>
                <span className="kpi-icon" aria-hidden="true">
                  <k.icon size={16} strokeWidth={1.8} />
                </span>
              </div>
              <div className="kpi-value">
                {liveValue(k.title)}
                <span>{liveStatus(k.title)}</span>
              </div>
              <p>{k.detail}</p>
              <ArrowUpRight className="kpi-arrow" size={14} />
            </Link>
          ))}
        </div>
        <div className="section-label">
          <h2>Operations</h2>
          <span>Keep the day moving</span>
        </div>
        <div className="operations-grid">
          <Panel
            title="Today’s Jobs"
            eyebrow="THE DAILY PICTURE"
            action={{ label: 'View diary', to: '/dispatch' }}
            className="jobs-panel"
          >
            {activities.length > 0 && (
              <ul className="today-jobs">
                {activities.slice(0, 10).map((a) => {
                  const j = jobs.get(a.jobId)
                  const engineer =
                    data?.staff.find((s) => s.id === a.staffId)?.name ||
                    'Engineer unavailable'
                  const tone = {
                    '--w-engineer-tone': engineerTone(a.staffId, engineer),
                  } as CSSProperties
                  if (!isJob(j)) {
                    return (
                      <li className="today-job" key={a.id} style={tone}>
                        <div className="today-job-main">
                          <strong>Job details pending</strong>
                        </div>
                        <div className="today-job-side">
                          <span className="today-job-engineer">
                            <span
                              className="today-job-engineer-dot"
                              aria-hidden="true"
                            />
                            {engineer}
                          </span>
                          <span className="today-job-status status-scheduled">
                            Scheduled
                          </span>
                        </div>
                      </li>
                    )
                  }
                  const parsed = parseJobTitle(j.title || j.area)
                  const window =
                    parsed.window || `${timeLabel(a.start)}–${timeLabel(a.end)}`
                  return (
                    <li
                      className={
                        'today-job status-' +
                        j.status.toLowerCase().replace(/[^a-z]+/g, '-')
                      }
                      key={a.id}
                      style={tone}
                    >
                      <div className="today-job-main">
                        <div className="today-job-head">
                          <span className="today-job-number">#{j.number}</span>
                          <strong>{parsed.category}</strong>
                        </div>
                        {parsed.notes && (
                          <p className="today-job-notes">{parsed.notes}</p>
                        )}
                        {j.area && j.area !== parsed.category && (
                          <p className="today-job-area">{j.area}</p>
                        )}
                      </div>
                      <div className="today-job-meta">
                        <span className="today-job-window">{window}</span>
                        {parsed.price && (
                          <span className="today-job-price">
                            {parsed.price}
                            {parsed.paid ? ' · paid' : ''}
                          </span>
                        )}
                      </div>
                      <div className="today-job-side">
                        <span className="today-job-engineer">
                          <span
                            className="today-job-engineer-dot"
                            aria-hidden="true"
                          />
                          {engineer}
                        </span>
                        <span
                          className={
                            'today-job-status status-' +
                            j.status.toLowerCase().replace(/[^a-z]+/g, '-')
                          }
                        >
                          {j.status}
                        </span>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
            {!activities.length && (
              <Empty
                icon={Wrench}
                title={
                  connected ? 'No appointments returned' : 'Diary unavailable'
                }
                description={
                  loading
                    ? 'Loading today’s bookings…'
                    : error ||
                      data?.scheduleError ||
                      'No scheduled work in the returned data.'
                }
              />
            )}
            <div className="panel-foot">
              <span className="hollow-dot" />{' '}
              {connected ? 'ServiceM8 diary' : 'ServiceM8 diary unavailable'}{' '}
              <Link to="/jobs">
                Explore jobs <ArrowRight size={13} />
              </Link>
            </div>
          </Panel>
        </div>
        <SocialOverview />
        <Panel
          title="Forward Diary"
          eyebrow="AHEAD OF THE CURVE"
          action={{ label: 'Service planning', to: '/service-planning' }}
          className="capacity-panel"
        >
          <div className="capacity-body">
            <div className="capacity-copy">
              <CalendarDays size={22} />
              <h3>Make room for what’s next.</h3>
              <p>Review forward bookings and identify gaps in the diary.</p>
              <span className="subtle-label">
                FORWARD REPORTING NOT YET CONNECTED
              </span>
            </div>
            <div
              className="capacity-chart"
              aria-label="Forward diary placeholder, no forward figures"
            >
              <div className="capacity-axis">
                <span>Booked work</span>
                <span>—</span>
                <span>—</span>
              </div>
              <div className="chart-weeks">
                {[
                  'This week',
                  'Week 2',
                  'Week 3',
                  'Week 4',
                  'Week 5',
                  'Week 6',
                ].map((w, i) => (
                  <div className="chart-week" key={w}>
                    <div className="chart-space">
                      {i === 0 && (
                        <span className="chart-today">Current week</span>
                      )}
                    </div>
                    <span>{w}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </Panel>
        <div className="section-label">
          <h2>Commercial & growth</h2>
          <span>The business ahead</span>
        </div>
        <div className="commercial-grid">
          <Panel
            title="Sales Pipeline"
            action={{ label: 'View pipeline', to: '/sales-pipeline' }}
          >
            <div className="mini-pipeline">
              {['Enquiry', 'Qualified', 'Quoted', 'Decision'].map((s, i) => (
                <div key={s}>
                  <span className={`stage-line stage-${i}`} />
                  <span>{s}</span>
                  <strong>—</strong>
                </div>
              ))}
            </div>
            <div className="inline-empty">
              Your next opportunities will take shape here.
            </div>
          </Panel>
          <Panel
            title="Marketing Performance"
            action={{ label: 'Explore', to: '/marketing' }}
          >
            <div className="marketing-frame">
              <div className="empty-trend">
                <span />
                <span />
                <span />
              </div>
              <div className="chart-overlay">
                <ChartNoAxesCombined size={21} />
                <span>A clearer view of what drives demand.</span>
              </div>
            </div>
            <div className="channel-labels">
              <span>Organic search</span>
              <span>Paid search</span>
              <span>Social</span>
            </div>
          </Panel>
          <Panel
            title="Upcoming Service Renewals"
            action={{ label: 'View plans', to: '/renewals' }}
          >
            <Empty
              icon={RefreshCw}
              title="Keep the relationship going"
              description="Upcoming renewals will appear here once service plans are available."
              compact
            />
          </Panel>
          <Panel
            title="Recent Activity"
            action={{ label: 'Reporting', to: '/reporting' }}
          >
            <Empty
              icon={Clock3}
              title="A record of progress"
              description="Connected activity across your business will be brought into one timeline."
              compact
            />
          </Panel>
        </div>
        <div className="bottom-grid">
          <Panel title="Quick Actions" eyebrow="A GOOD PLACE TO START">
            <div className="quick-actions">
              {[
                {
                  label: 'Open the diary',
                  detail: 'Dispatch & scheduling',
                  to: 'dispatch',
                  icon: CalendarDays,
                },
                {
                  label: 'Explore opportunities',
                  detail: 'Commercial workspace',
                  to: 'opportunities',
                  icon: Plus,
                },
                {
                  label: 'Plan an engineer route',
                  detail: 'ServiceM8 diary and route scenarios',
                  to: 'route-planner',
                  icon: Route,
                },
                {
                  label: 'Register an installation',
                  detail: 'Manufacturer warranty links',
                  to: 'warranty-registration',
                  icon: ClipboardCheck,
                },
                {
                  label: 'Open call desk',
                  detail: 'Customer enquiry handover',
                  to: 'call-desk',
                  icon: PhoneIncoming,
                },
                {
                  label: 'Connect your systems',
                  detail: 'Integration directory',
                  to: 'integrations',
                  icon: Plug,
                },
              ].map((a) => (
                <Link key={a.to} to={`/${a.to}`}>
                  <span className="quick-icon">
                    <a.icon size={19} />
                  </span>
                  <span>
                    <strong>{a.label}</strong>
                    <small>{a.detail}</small>
                  </span>
                  <ArrowUpRight size={16} />
                </Link>
              ))}
            </div>
          </Panel>
          <section className="intelligence-panel">
            <div className="intelligence-heading">
              <span>
                <Sparkles size={18} /> BUSINESS INSIGHTS
              </span>
              <span className="not-connected">Not connected</span>
            </div>
            <h2>Ask WhitfieldOS</h2>
            <p>
              A future assistant to help you ask better questions, see
              connections and decide what comes next.
            </p>
            <Link to="/ask" className="assistant-link">
              <span>What would you like to understand?</span>
              <ArrowRight size={17} />
            </Link>
            <small>AI functionality is not enabled in this release.</small>
          </section>
        </div>
      </div>
    </>
  )
}
