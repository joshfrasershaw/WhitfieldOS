import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  ArrowUpRight,
  ChevronRight,
  CalendarDays,
  Wrench,
  Wallet,
  PhoneIncoming,
  FileText,
  RefreshCw,
  MapPin,
  ShieldCheck,
  ChartNoAxesCombined,
  Clock3,
  Sparkles,
  Plus,
  Plug,
  Check,
  Route,
  ClipboardCheck,
} from 'lucide-react'
import { Panel, Empty, PageHeader } from '../components/ui'
import {
  bookedSummary,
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
export default function Dashboard() {
  const now = new Date()
  const date = londonDay()
  const { data, loading, enriching, error } = useDispatchData(date, date)
  const summary = bookedSummary(data, date, date)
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
        setCommercial((previous) => ({ ...previous, ...patch, day: date }))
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
    void counts()
    void month()
    return () => controller.abort()
  }, [date])
  const jobs = new Map(data?.jobs.map((j) => [j.id, j]))
  const activities = (data?.activities || []).filter((a) => {
    const j = jobs.get(a.jobId)
    return !j?.excluded && (!isJob(j) || j.status !== 'Quote')
  })
  const resolved =
    !!data &&
    !data.scheduleError &&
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
        return money(summary.total)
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
      <div className="mobile-dashboard">
        <header className="app-section-heading">
          <div>
            <h1>Today</h1>
            <p>
              {new Intl.DateTimeFormat('en-GB', {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
                timeZone: 'Europe/London',
              }).format(now)}
            </p>
          </div>
          <span className="app-source" role="status">
            {loading
              ? 'Updating…'
              : connected
                ? 'ServiceM8'
                : 'Data unavailable'}
          </span>
        </header>
        <section
          className="app-surface app-today-summary"
          aria-label="Today's business performance"
        >
          <Link className="app-revenue-hero" to="/revenue-performance">
            <span>
              Expected revenue <small>ex VAT</small>
            </span>
            <strong>{liveValue('Expected Revenue Today')}</strong>
            <small>
              {liveStatus('Expected Revenue Today')} <ChevronRight size={15} />
            </small>
          </Link>
          <div className="app-today-stats">
            <Link to="/dispatch">
              <span>Scheduled jobs</span>
              <strong>{liveValue('Jobs Scheduled Today')}</strong>
              <small>{liveStatus('Jobs Scheduled Today')}</small>
            </Link>
            <Link to="/dispatch">
              <span>Jobs remaining</span>
              <strong>{liveValue('Jobs Remaining Today')}</strong>
              <small>{liveStatus('Jobs Remaining Today')}</small>
            </Link>
          </div>
        </section>
        <section aria-label="Quick actions">
          <h2 className="app-section-label">Quick actions</h2>
          <div className="app-quick-actions">
            {[
              { label: 'Diary', to: '/dispatch', icon: CalendarDays },
              { label: 'Dispatch', to: '/dispatch?view=map', icon: MapPin },
              { label: 'Plan route', to: '/route-planner', icon: Route },
              { label: 'Call desk', to: '/call-desk', icon: PhoneIncoming },
            ].map((a) => (
              <Link key={a.label} to={a.to}>
                <span>
                  <a.icon size={23} strokeWidth={1.8} />
                </span>
                <strong>{a.label}</strong>
              </Link>
            ))}
          </div>
        </section>
        <section aria-label="Commercial performance">
          <h2 className="app-section-label">Commercial</h2>
          <div className="app-surface app-list">
            {kpis
              .filter((k) =>
                [
                  'Revenue — Month to Date',
                  'Outstanding Quotations',
                  'New Enquiries',
                  'Upcoming Service Renewals',
                ].includes(k.title),
              )
              .map((k) => (
                <Link
                  className="app-list-row"
                  key={k.title}
                  to={
                    k.title === 'Revenue — Month to Date'
                      ? '/revenue-performance?period=month'
                      : '/' + k.to
                  }
                >
                  <k.icon size={20} />
                  <span>
                    <strong>{k.title}</strong>
                    <small>{liveStatus(k.title)}</small>
                  </span>
                  <b>{liveValue(k.title)}</b>
                  <ChevronRight size={16} />
                </Link>
              ))}
          </div>
        </section>
        <section aria-label="Today’s jobs">
          <div className="app-section-heading">
            <h2 className="app-section-label">Today’s jobs</h2>
            <Link to="/dispatch">
              View diary <ChevronRight size={15} />
            </Link>
          </div>
          <div className="app-surface app-list">
            {[...activities]
              .sort((a, b) => a.start.localeCompare(b.start))
              .slice(0, 8)
              .map((a) => {
                const job = jobs.get(a.jobId)
                return (
                  <Link
                    className="app-list-row app-diary-preview"
                    to="/dispatch"
                    key={a.id}
                  >
                    <b>{timeLabel(a.start)}</b>
                    <span>
                      <strong>
                        {isJob(job)
                          ? '#' +
                            job.number +
                            ' · ' +
                            (job.area || 'Scheduled job')
                          : 'Job details pending'}
                      </strong>
                      <small>
                        {data?.staff.find((s) => s.id === a.staffId)?.name ||
                          'Engineer unavailable'}{' '}
                        · {isJob(job) ? job.status : 'Scheduled'}
                      </small>
                    </span>
                    <ChevronRight size={16} />
                  </Link>
                )
              })}
            {!activities.length && (
              <p className="app-list-empty">
                {loading
                  ? 'Loading today’s bookings…'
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
              className="kpi"
              key={k.title}
            >
              <div className="kpi-top">
                <span>{k.title}</span>
                <k.icon size={16} strokeWidth={1.6} />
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
            <div
              className="table-scroll"
              role="region"
              aria-label="Scrollable workspace"
              tabIndex={0}
            >
              <table>
                <thead>
                  <tr>
                    <th>Job / customer</th>
                    <th>Engineer</th>
                    <th>Time</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {activities.slice(0, 10).map((a) => {
                    const j = jobs.get(a.jobId)
                    return (
                      <tr key={a.id}>
                        <td>
                          {isJob(j)
                            ? '#' + j.number + ' · ' + (j.title || j.area)
                            : 'Job details pending'}
                        </td>
                        <td>
                          {data?.staff.find((s) => s.id === a.staffId)?.name ||
                            'Unavailable'}
                        </td>
                        <td>{timeLabel(a.start)}</td>
                        <td>{isJob(j) ? j.status : 'Scheduled'}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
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
          <Panel
            title="Engineer Locations"
            action={{ label: 'Open dispatch', to: '/dispatch' }}
          >
            {data?.staff.some((s) => s.point) ? (
              <div style={{ padding: 16 }}>
                {data.staff
                  .filter((s) => s.point && !s.hidden)
                  .map((s) => (
                    <p key={s.id} style={{ marginBottom: 10 }}>
                      <strong>{s.name}</strong>
                      <br />
                      <small>
                        Last reported {s.locationAt || 'timestamp unavailable'}
                      </small>
                    </p>
                  ))}
                <Link to="/dispatch">Open dispatch to see positions</Link>
              </div>
            ) : (
              <div className="location-frame">
                <div className="map-grid" />
                <div className="map-road road-one" />
                <div className="map-road road-two" />
                <div className="map-road road-three" />
                <div className="location-empty">
                  <span className="map-pin">
                    <MapPin size={22} />
                  </span>
                  <h3>Your team, in view</h3>
                  <p>
                    Location visibility will be available
                    <br />
                    when field data is connected.
                  </p>
                  <span className="map-caption">
                    LOCATION PREVIEW · NO LIVE DATA
                  </span>
                </div>
              </div>
            )}
          </Panel>
          <Panel
            title="Management Attention"
            action={{ label: 'View all', to: '/alerts' }}
          >
            <Empty
              icon={ShieldCheck}
              title="Space for what matters"
              description="Priority issues, upcoming deadlines and exceptions will be brought together here."
              compact
            />
            <div className="attention-foot">
              <Check size={14} />
              <span>No alert sources configured</span>
            </div>
          </Panel>
        </div>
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
