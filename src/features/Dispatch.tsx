import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useViewState } from '../lib/useViewState'
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  MapPin,
  RefreshCw,
  List,
  X,
  SlidersHorizontal,
  ChevronUp,
  ChevronDown,
} from 'lucide-react'
import DispatchMap from './DispatchMap'
import AdaptiveSheet from '../components/AdaptiveSheet'
import {
  defaultVisible,
  orderedStaff,
  visibleStaff,
  moveStaff,
  loadDiaryPreferences,
  saveDiaryPreferences,
  emptyPreferences,
} from '../lib/diaryPreferences'
import type { DiaryPreferences } from '../lib/diaryPreferences'
import { engineerName } from '../lib/dispatchMap'
import { engineerTone } from '../lib/visualIdentity'
import type { CSSProperties } from 'react'
import type { MapMarker } from './DispatchMap'
import {
  bookedSummary,
  dayLabel,
  isJob,
  londonDay,
  money,
  readApi,
  shiftDay,
  timeLabel,
  useDispatchData,
} from '../lib/dispatchData'
import type { Activity, Job, Staff } from '../lib/dispatchData'
import './dispatch.css'
const minutes = (s: string) =>
  Number(s.slice(11, 13)) * 60 + Number(s.slice(14, 16))
const localMinutes = () => {
  const value = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: 'Europe/London',
  }).format(new Date())
  return Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5))
}
const overlaps = (a: Activity, d: string) =>
  a.start < shiftDay(d, 1) + ' 00:00:00' && a.end > d + ' 00:00:00'
function period(a: Activity, d: string) {
  return {
    begin: a.start.slice(0, 10) < d ? 0 : minutes(a.start),
    end: a.end.slice(0, 10) > d ? 1440 : minutes(a.end),
  }
}
function JobCard({
  activity,
  job,
  onSelect,
}: {
  activity: Activity
  job?: Job
  onSelect: () => void
}) {
  return (
    <button
      className={
        'wos-job ' +
        (job?.status === 'Completed'
          ? 'completed'
          : job?.status === 'Quote'
            ? 'quote'
            : '')
      }
      onClick={onSelect}
      type="button"
    >
      <span className="wos-job-top">
        <strong>
          {timeLabel(activity.start)}–{timeLabel(activity.end)}
        </strong>
        <span>
          {job?.status === 'Quote'
            ? 'Quote'
            : job
              ? money(job.valuePence)
              : '—'}
        </span>
      </span>
      <strong className="wos-job-title">
        {job?.title || job?.area || 'Scheduled job'}
      </strong>
      <small>
        {job?.number ? '#' + job.number + ' · ' : ''}
        {job?.area || job?.address || 'Details unavailable'}
      </small>
    </button>
  )
}
export default function Dispatch() {
  const [start, setStart] = useViewState('diary.date', londonDay)
  const [days, setDays] = useViewState('diary.days', 1)
  const [staffId, setStaffId] = useViewState('diary.staff', '')
  const [preferences, setPreferences] = useState(loadDiaryPreferences)
  const [editingStaff, setEditingStaff] = useState(false)
  const [preferenceError, setPreferenceError] = useState(false)
  const [mobileTimeline, setMobileTimeline] = useViewState(
    'diary.timeline',
    false,
  )
  function changePreferences(next: DiaryPreferences) {
    setPreferences(next)
    setPreferenceError(!saveDiaryPreferences(next))
    setStaffId('')
    setSelected('')
  }
  const location = useLocation()
  const [rememberedView, setView] = useViewState<'schedule' | 'map'>(
    'diary.view',
    'schedule',
  )
  const view =
    new URLSearchParams(location.search).get('view') === 'map'
      ? 'map'
      : new URLSearchParams(location.search).get('view') === 'schedule'
        ? 'schedule'
        : rememberedView
  const navigate = useNavigate()
  function switchView(next: 'schedule' | 'map') {
    setView(next)
    if (location.search) navigate('/dispatch', { replace: true })
  }
  const [showList, setShowList] = useState(false)
  const [selected, setSelected] = useState('')
  const [liveStaff, setLiveStaff] = useState<{
    staff: Staff[]
    staffError?: string | null
    checkedAt: string
  } | null>(null)
  const [now, setNow] = useState(localMinutes)
  const end = shiftDay(start, days - 1)
  const { data, error, loading, enriching, reload } = useDispatchData(
    start,
    end,
  )
  const jobMap = new Map(data?.jobs.map((j) => [j.id, j]) || [])
  const activeStaff = (liveStaff?.staff || data?.staff || []).filter(
    (s) => !s.hidden || data?.activities.some((a) => a.staffId === s.id),
  )
  const allStaff = [
    ...activeStaff,
    ...(data?.staff || []).filter(
      (s) => !activeStaff.some((x) => x.id === s.id),
    ),
  ]
  const ordered = orderedStaff(allStaff, preferences)
  const visible = visibleStaff(allStaff, preferences)
  const staff = visible.filter((s) => !staffId || s.id === staffId)
  const displayedIds = new Set(staff.map((s) => s.id))
  const mapStaff = staff.filter(
    (s) => !!s.point || data?.activities.some((a) => a.staffId === s.id),
  )
  const activities = (data?.activities || [])
    .filter(
      (a) => displayedIds.has(a.staffId) && !jobMap.get(a.jobId)?.excluded,
    )
    .sort((a, b) => a.start.localeCompare(b.start))
  const jobFor = (id: string) => {
    const job = jobMap.get(id)
    return isJob(job) ? job : undefined
  }
  const summary = bookedSummary(data, start, end, staffId)
  const dates = Array.from({ length: days }, (_, i) => shiftDay(start, i))
  const selectedStaff = allStaff.find((s) => s.id === selected)
  const selectedJob = jobFor(selected)
  const selectedActivities = activities.filter(
    (a) => a.jobId === selected || a.staffId === selected,
  )
  const uniqueJobs = [...new Set(activities.map((a) => a.jobId))]
    .map(jobFor)
    .filter((j): j is Job => !!j)
  const markers: MapMarker[] = [
    ...mapStaff.flatMap((s) =>
      s.point
        ? [
            {
              id: s.id,
              label: s.name,
              ...s.point,
              kind: 'staff' as const,
              locationAt: s.locationAt,
              detail: [
                s.navigatingTo && jobFor(s.navigatingTo)
                  ? 'Navigating to #' + jobFor(s.navigatingTo)?.number
                  : '',
                s.locationAt && !s.locationAt.startsWith('0000')
                  ? 'Last reported ' + s.locationAt
                  : 'Location timestamp unavailable',
              ]
                .filter(Boolean)
                .join(' · '),
            },
          ]
        : [],
    ),
    ...uniqueJobs.flatMap((j) =>
      j.point
        ? [
            {
              id: j.id,
              label: '#' + j.number,
              ...j.point,
              kind: 'job' as const,
              status: j.status,
              detail: [
                j.title,
                j.area,
                j.status === 'Quote'
                  ? 'Quote appointment · not booked revenue'
                  : money(j.valuePence) + ' ex VAT',
              ]
                .filter(Boolean)
                .join(' · '),
            },
          ]
        : [],
    ),
  ]
  useEffect(() => {
    const timer = window.setInterval(() => setNow(localMinutes()), 60000)
    return () => window.clearInterval(timer)
  }, [])
  useEffect(() => {
    if (view !== 'map') return
    const controller = new AbortController()
    let busy = false
    async function update() {
      if (busy || document.hidden) return
      busy = true
      try {
        const result = await readApi<{
          staff: Staff[]
          staffError?: string | null
          checkedAt: string
        }>('/api/servicem8/dispatch/staff', controller.signal)
        if (!controller.signal.aborted) setLiveStaff(result)
      } catch {
        /* preserve last known positions with timestamp */
      } finally {
        busy = false
      }
    }
    void update()
    const timer = window.setInterval(() => void update(), 60000)
    return () => {
      controller.abort()
      window.clearInterval(timer)
    }
  }, [view])
  const dayPeriods = activities
    .filter((a) => overlaps(a, start))
    .map((a) => period(a, start))
  const fromHour = Math.max(
    0,
    Math.min(6, ...dayPeriods.map((p) => Math.floor(p.begin / 60))),
  )
  const toHour = Math.min(
    24,
    Math.max(19, ...dayPeriods.map((p) => Math.ceil(p.end / 60))),
  )
  const hours = Array.from(
    { length: toHour - fromHour + 1 },
    (_, i) => fromHour + i,
  )
  const width = (toHour - fromHour) * 90
  const percent = (min: number) =>
    ((min - fromHour * 60) / ((toHour - fromHour) * 60)) * 100
  function selectJob(id: string) {
    setSelected(id)
  }
  return (
    <section className="wos-dispatch">
      <header className="wos-heading">
        <div>
          <h1>Dispatch & Scheduling</h1>
          <p>Plan the diary, see your team and track booked revenue.</p>
        </div>
        <button
          className="wos-control"
          onClick={() => {
            setLiveStaff(null)
            reload()
          }}
        >
          <RefreshCw size={16} /> Refresh data
        </button>
      </header>
      <div className="wos-kpis">
        <div>
          <small>
            {staffId ? 'Associated job value' : 'Company booked value'} · ex VAT
          </small>
          <strong>
            {summary.complete
              ? money(summary.total)
              : data && !data.scheduleError
                ? money(summary.known) + ' + unknown'
                : '—'}
          </strong>
          <span>
            {enriching
              ? 'Loading billing details'
              : summary.complete
                ? 'Completion-day allocation'
                : 'Incomplete source data'}
          </span>
        </div>
        <div>
          <small>Completed job value</small>
          <strong>{money(summary.completed)}</strong>
          <span>Completed scheduled work · ex VAT</span>
        </div>
        <div>
          <small>Remaining booked value</small>
          <strong>{money(summary.remaining)}</strong>
          <span>Outstanding scheduled work · ex VAT</span>
        </div>
        <div>
          <small>Visible scheduled jobs</small>
          <strong>
            {data && !data.scheduleError
              ? new Set(
                  activities
                    .filter((a) => jobFor(a.jobId)?.status !== 'Quote')
                    .map((a) => a.jobId),
                ).size
              : '—'}
          </strong>
          <span>{summary.unknown} unresolved billing/date records</span>
        </div>
      </div>
      <div className="app-date-strip" aria-label="Select diary day">
        {Array.from({ length: 7 }, (_, i) => shiftDay(start, i - 3)).map(
          (d) => (
            <button
              type="button"
              key={d}
              aria-pressed={d === start}
              aria-label={dayLabel(d)}
              onClick={() => {
                setStart(d)
                setDays(1)
                setSelected('')
              }}
            >
              <span>
                {new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', {
                  weekday: 'short',
                  timeZone: 'UTC',
                })}
              </span>
              <strong>{Number(d.slice(-2))}</strong>
              <small>
                {new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', {
                  month: 'short',
                  timeZone: 'UTC',
                })}
              </small>
            </button>
          ),
        )}
      </div>
      <div className="wos-toolbar">
        <div className="wos-tabs">
          <button
            aria-pressed={view === 'schedule'}
            onClick={() => switchView('schedule')}
          >
            <CalendarDays size={17} /> Calendar
          </button>
          <button
            aria-pressed={view === 'map'}
            onClick={() => switchView('map')}
          >
            <MapPin size={17} /> Dispatch map
          </button>
        </div>
        <div className="wos-date">
          <button
            className="wos-control icon"
            aria-label="Previous period"
            onClick={() => setStart(shiftDay(start, -days))}
          >
            <ChevronLeft size={18} />
          </button>
          <input
            aria-label="Start date"
            type="date"
            value={start}
            onChange={(e) => {
              if (e.target.value) setStart(e.target.value)
            }}
          />
          <button
            className="wos-control icon"
            aria-label="Next period"
            onClick={() => setStart(shiftDay(start, days))}
          >
            <ChevronRight size={18} />
          </button>
          <button className="wos-control" onClick={() => setStart(londonDay())}>
            Today
          </button>
        </div>
        <select
          aria-label="Calendar period"
          value={days}
          onChange={(e) => setDays(Number(e.target.value))}
        >
          {[
            [1, 'Day'],
            [3, '3 days'],
            [7, 'Week'],
            [14, 'Fortnight'],
            [31, '31 days'],
          ].map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <select
          aria-label="Engineer filter"
          value={staffId}
          onChange={(e) => setStaffId(e.target.value)}
        >
          <option value="">All engineers</option>
          {visible.map((s) => (
            <option key={s.id} value={s.id}>
              {engineerName(s.name) || s.name}
            </option>
          ))}
        </select>
        <button
          className="wos-control"
          aria-expanded={editingStaff}
          aria-controls="diary-engineers"
          onClick={() => setEditingStaff((v) => !v)}
        >
          <SlidersHorizontal size={16} /> Engineers
        </button>
        <button
          className="wos-control"
          aria-expanded={showList}
          onClick={() => setShowList((x) => !x)}
        >
          <List size={17} /> Upcoming jobs
        </button>
      </div>
      {editingStaff && (
        <section
          className="wos-engineer-settings"
          id="diary-engineers"
          aria-label="Engineer display preferences"
        >
          <header>
            <div>
              <h2>Engineer display</h2>
              <p>
                Choose who appears in your diary and dispatch map. Use the
                arrows to set the order.
              </p>
            </div>
            <button
              className="wos-control icon"
              aria-label="Close engineer display"
              onClick={() => setEditingStaff(false)}
            >
              <X size={17} />
            </button>
          </header>
          {ordered.map((s, i) => (
            <div
              className="wos-engineer-setting-row"
              key={s.id}
              style={
                {
                  '--w-engineer-tone': engineerTone(s.id, s.name),
                } as CSSProperties
              }
            >
              <label>
                <input
                  type="checkbox"
                  checked={preferences.visibility[s.id] ?? defaultVisible(s)}
                  onChange={(e) =>
                    changePreferences({
                      ...preferences,
                      visibility: {
                        ...preferences.visibility,
                        [s.id]: e.target.checked,
                      },
                    })
                  }
                />
                <span>{engineerName(s.name) || s.name}</span>
              </label>
              <button
                className="wos-control icon"
                aria-label={'Move ' + s.name + ' up'}
                disabled={i === 0}
                onClick={() =>
                  changePreferences(moveStaff(allStaff, preferences, s.id, -1))
                }
              >
                <ChevronUp size={18} />
              </button>
              <button
                className="wos-control icon"
                aria-label={'Move ' + s.name + ' down'}
                disabled={i === ordered.length - 1}
                onClick={() =>
                  changePreferences(moveStaff(allStaff, preferences, s.id, 1))
                }
              >
                <ChevronDown size={18} />
              </button>
            </div>
          ))}
          <footer>
            <small>
              {visible.length} of {ordered.length} visible ·{' '}
              {preferenceError
                ? 'Could not save on this device'
                : 'Saved on this device'}
            </small>
            <button
              className="wos-control"
              onClick={() => changePreferences(emptyPreferences)}
            >
              Reset defaults
            </button>
            <button
              className="wos-control"
              onClick={() => setEditingStaff(false)}
            >
              Done
            </button>
          </footer>
        </section>
      )}
      <div className="wos-status" role="status">
        {loading
          ? 'Loading diary…'
          : enriching
            ? 'Loading remaining job details…'
            : data
              ? 'ServiceM8 snapshot ' +
                new Date(data.checkedAt).toLocaleTimeString('en-GB', {
                  timeZone: 'Europe/London',
                })
              : 'Connection not verified'}
        {error && <span className="wos-warning">{error}</span>}
        {data?.scheduleError && (
          <span className="wos-warning">
            {data.scheduleError.includes('_429')
              ? 'ServiceM8 request limit reached. Please avoid repeated refreshes.'
              : 'Calendar unavailable: ' + data.scheduleError}
          </span>
        )}
        {(liveStaff?.staffError || data?.staffError) && (
          <span className="wos-warning">
            {(liveStaff?.staffError || data?.staffError || '').includes('_429')
              ? 'Staff retrieval temporarily limited.'
              : 'Staff unavailable: ' +
                (liveStaff?.staffError || data?.staffError)}
          </span>
        )}
      </div>
      <div className={'wos-working ' + (showList ? 'with-list' : '')}>
        <div className="wos-main">
          {view === 'map' ? (
            <>
              <DispatchMap
                markers={markers}
                onSelect={setSelected}
                selectedId={selected}
              />
              <div className="wos-location-list">
                {mapStaff.map((s) => (
                  <button key={s.id} onClick={() => setSelected(s.id)}>
                    <strong>{engineerName(s.name) || s.name}</strong>
                    <span>
                      {s.point ? 'Last known position' : 'Position unavailable'}
                    </span>
                    <small>
                      {s.locationAt && !s.locationAt.startsWith('0000')
                        ? s.locationAt
                        : 'Timestamp unavailable'}
                    </small>
                  </button>
                ))}
              </div>
              <p className="wos-help">
                Locations refresh every minute while this view is open.
                Last-known positions are not continuous tracking. No customer
                addresses or identities are sent to the tile service.
              </p>
            </>
          ) : days === 1 ? (
            <>
              <div className="wos-mobile-diary-switch">
                <span>{dayLabel(start)}</span>
                <div className="wos-tabs">
                  <button
                    aria-pressed={!mobileTimeline}
                    onClick={() => setMobileTimeline(false)}
                  >
                    Agenda
                  </button>
                  <button
                    aria-pressed={mobileTimeline}
                    onClick={() => setMobileTimeline(true)}
                  >
                    Timeline
                  </button>
                </div>
              </div>
              <div
                className={
                  'wos-mobile-agenda' +
                  (mobileTimeline ? ' timeline-active' : '')
                }
                aria-label="Engineer agenda"
              >
                {staff.map((s) => {
                  const bookings = activities.filter(
                    (a) => a.staffId === s.id && overlaps(a, start),
                  )
                  return (
                    <section
                      className="wos-agenda-group"
                      key={s.id}
                      style={
                        {
                          '--w-engineer-tone': engineerTone(s.id, s.name),
                        } as CSSProperties
                      }
                    >
                      <header>
                        <strong>{engineerName(s.name) || s.name}</strong>
                        <small>
                          {bookings.length}{' '}
                          {bookings.length === 1 ? 'job' : 'jobs'}
                        </small>
                      </header>
                      {bookings.length ? (
                        bookings.map((a) => (
                          <JobCard
                            key={a.id}
                            activity={a}
                            job={jobFor(a.jobId)}
                            onSelect={() => selectJob(a.jobId)}
                          />
                        ))
                      ) : (
                        <p>No appointments booked</p>
                      )}
                    </section>
                  )
                })}
                {!staff.length && (
                  <p className="wos-calendar-empty">
                    {loading
                      ? 'Loading diary…'
                      : data?.staffError || data?.scheduleError || error
                        ? 'Engineer diary unavailable. No conclusion can be drawn about bookings.'
                        : 'No visible engineers. Use Engineers to change your view.'}
                  </p>
                )}
              </div>
              <div
                className={
                  'wos-diary' +
                  (mobileTimeline ? ' mobile-timeline-active' : '')
                }
                role="region"
                aria-label="Time based engineer diary"
                tabIndex={0}
              >
                <div className="wos-diary-head">
                  <div className="wos-engineer">{dayLabel(start)}</div>
                  <div className="wos-hours" style={{ width }}>
                    {hours.map((h) => (
                      <span key={h} style={{ left: percent(h * 60) + '%' }}>
                        {String(h).padStart(2, '0')}:00
                      </span>
                    ))}
                  </div>
                </div>
                {staff.map((s) => {
                  const bookings = activities
                    .filter((a) => a.staffId === s.id && overlaps(a, start))
                    .sort(
                      (a, b) => period(a, start).begin - period(b, start).begin,
                    )
                  const laneEnds: number[] = []
                  const layout = bookings.map((a) => {
                    const p = period(a, start)
                    let lane = laneEnds.findIndex((end) => end <= p.begin)
                    if (lane < 0) lane = laneEnds.length
                    laneEnds[lane] = p.end
                    return { a, p, lane }
                  })
                  return (
                    <div className="wos-diary-row" key={s.id}>
                      <div
                        className="wos-engineer"
                        style={
                          {
                            '--w-engineer-tone': engineerTone(s.id, s.name),
                          } as CSSProperties
                        }
                      >
                        <strong>{engineerName(s.name) || s.name}</strong>
                        <small>
                          {bookings.length} appointment
                          {bookings.length === 1 ? '' : 's'}
                        </small>
                      </div>
                      <div
                        className="wos-track"
                        style={{
                          width,
                          height: Math.max(106, laneEnds.length * 88 + 16),
                          backgroundSize: 90 + 'px 100%',
                        }}
                      >
                        {start === londonDay() &&
                          now >= fromHour * 60 &&
                          now <= toHour * 60 && (
                            <div
                              className="wos-now"
                              style={{ left: percent(now) + '%' }}
                            />
                          )}
                        {layout.map(({ a, p, lane }) => (
                          <div
                            className="wos-booking"
                            key={a.id}
                            style={{
                              left: percent(p.begin) + '%',
                              width:
                                Math.max(2, percent(p.end) - percent(p.begin)) +
                                '%',
                              top: 8 + lane * 88,
                              height: 80,
                            }}
                          >
                            <JobCard
                              activity={a}
                              job={jobFor(a.jobId)}
                              onSelect={() => selectJob(a.jobId)}
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )
                })}
                {!staff.length && (
                  <div className="wos-calendar-empty">
                    {' '}
                    {loading
                      ? 'Loading engineer diary…'
                      : data?.scheduleError || error
                        ? 'Bookings unavailable. The diary remains ready for connection.'
                        : data?.staffError || data?.scheduleError || error
                          ? 'Engineer diary unavailable. No conclusion can be drawn about bookings.'
                          : 'No visible engineers. Use Engineers to change your view.'}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div
              className="wos-multiday"
              role="region"
              aria-label="Multi-day calendar"
              tabIndex={0}
            >
              <table>
                <thead>
                  <tr>
                    <th>Engineer</th>
                    {dates.map((d) => {
                      const sum = bookedSummary(data, d, d, staffId)
                      return (
                        <th key={d}>
                          {dayLabel(d)}
                          <small>{sum.complete ? money(sum.total) : '—'}</small>
                        </th>
                      )
                    })}
                  </tr>
                </thead>
                <tbody>
                  {staff.map((s) => (
                    <tr key={s.id}>
                      <th
                        style={
                          {
                            '--w-engineer-tone': engineerTone(s.id, s.name),
                          } as CSSProperties
                        }
                      >
                        {engineerName(s.name) || s.name}
                      </th>
                      {dates.map((d) => (
                        <td key={d}>
                          {activities
                            .filter((a) => a.staffId === s.id && overlaps(a, d))
                            .map((a) => (
                              <JobCard
                                key={a.id}
                                activity={a}
                                job={jobFor(a.jobId)}
                                onSelect={() => selectJob(a.jobId)}
                              />
                            ))}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              {!staff.length && (
                <p className="wos-calendar-empty">Calendar data unavailable.</p>
              )}
            </div>
          )}
          {selected &&
            (selectedJob || selectedStaff || selectedActivities.length > 0) && (
              <AdaptiveSheet
                className="wos-detail"
                label="Appointment details"
                onClose={() => setSelected('')}
              >
                <div className="wos-detail-title">
                  <h2>
                    {selectedStaff?.name ||
                      selectedJob?.title ||
                      'Scheduled job'}
                  </h2>
                  <button
                    className="wos-control icon"
                    aria-label="Close details"
                    onClick={() => setSelected('')}
                  >
                    <X size={17} />
                  </button>
                </div>
                {selectedStaff && (
                  <p>
                    {selectedStaff.status || 'Status unavailable'} · Last
                    location: {selectedStaff.locationAt || 'unavailable'}
                    {selectedStaff.navigatingTo &&
                    jobFor(selectedStaff.navigatingTo)
                      ? ' · Destination #' +
                        jobFor(selectedStaff.navigatingTo)?.number
                      : ''}
                  </p>
                )}
                {selectedJob && (
                  <>
                    <p>
                      #{selectedJob.number} · {selectedJob.status} ·{' '}
                      {selectedJob.address}
                    </p>
                    <strong>
                      {selectedJob.status === 'Quote'
                        ? 'Quote appointment · not booked revenue'
                        : money(selectedJob.valuePence) + ' ex VAT'}
                    </strong>
                    <p>
                      <a
                        href={
                          'https://go.servicem8.com/OpenJob/' + selectedJob.id
                        }
                        target="_blank"
                        rel="noreferrer"
                      >
                        Open job in ServiceM8 ↗
                      </a>
                    </p>
                  </>
                )}
                {selectedActivities.map((a) => (
                  <p key={a.id}>
                    {dayLabel(a.start.slice(0, 10))} {timeLabel(a.start)}–
                    {timeLabel(a.end)} ·{' '}
                    {allStaff.find((s) => s.id === a.staffId)?.name ||
                      'Engineer unavailable'}{' '}
                    · {jobFor(a.jobId)?.title || 'Job details unavailable'}
                  </p>
                ))}
              </AdaptiveSheet>
            )}
        </div>
        {showList && (
          <aside className="wos-upcoming">
            <div className="wos-detail-title">
              <h2>Upcoming jobs</h2>
              <button
                className="wos-control icon"
                aria-label="Close upcoming jobs"
                onClick={() => setShowList(false)}
              >
                <X size={17} />
              </button>
            </div>
            {dates.map((d) => {
              const entries = activities.filter(
                (a) => a.start.slice(0, 10) === d,
              )
              return (
                <section key={d}>
                  <h3>
                    {dayLabel(d)} <span>{entries.length}</span>
                  </h3>
                  {entries.map((a) => (
                    <div key={a.id}>
                      <small>
                        {allStaff.find((s) => s.id === a.staffId)?.name ||
                          'Engineer unavailable'}
                      </small>
                      <JobCard
                        activity={a}
                        job={jobFor(a.jobId)}
                        onSelect={() => selectJob(a.jobId)}
                      />
                    </div>
                  ))}
                </section>
              )
            })}
          </aside>
        )}
      </div>
      <p className="wos-help">
        Job billing is allocated once to expected completion day or actual
        completion day. A shared job's full value is associated with each
        selected engineer, not additive across engineers. Company totals include
        hidden engineers; diary and map visibility do not change revenue.
      </p>
    </section>
  )
}
