import { useState } from 'react'
import { RefreshCw, Lock, Route, ExternalLink } from 'lucide-react'
import {
  useDispatchData,
  londonDay,
  isJob,
  timeLabel,
  money,
  shiftDay,
} from '../lib/dispatchData'
import { engineerName } from '../lib/dispatchMap'
import { resolvePostcode, googleMapsRouteUrl } from '../lib/routing'
import {
  proposeRoute,
  simulateRoute,
  insertJob,
  minuteOf,
  clock,
} from '../lib/dailyRoute'
import type { RouteStop, RouteSettings } from '../lib/dailyRoute'
import { Panel } from '../components/ui'
import './dispatch.css'

const postcodeOf = (s: string) =>
  s.match(/\b[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}\b/i)?.[0].toUpperCase() || ''
const miles = (km: number) => (km / 1.609344).toFixed(1)

export default function DailyRoutePlanner() {
  const [date, setDate] = useState(londonDay)
  const [staffId, setStaffId] = useState('')
  const [flexible, setFlexible] = useState<Record<string, boolean>>({})
  const [durations, setDurations] = useState<Record<string, number>>({})
  const [origin, setOrigin] = useState('')
  const [destination, setDestination] = useState('')
  const [startTime, setStartTime] = useState('08:00')
  const [finishTime, setFinishTime] = useState('18:00')
  const [speed, setSpeed] = useState(35)
  const [extraPostcode, setExtraPostcode] = useState('')
  const [extraLabel, setExtraLabel] = useState('')
  const [extraDuration, setExtraDuration] = useState(60)
  const [extraTime, setExtraTime] = useState('')
  const [showExtra, setShowExtra] = useState(false)
  const { data, error, loading, enriching, reload } = useDispatchData(
    date,
    date,
  )
  const jobs = new Map(data?.jobs.map((j) => [j.id, j]))
  const people = (data?.staff || []).filter((s) =>
    data?.activities.some(
      (a) => a.staffId === s.id && !jobs.get(a.jobId)?.excluded,
    ),
  )
  const engineer = people.find((s) => s.id === staffId) || people[0]
  const seen = new Set<string>()
  const entries = (data?.activities || [])
    .filter((a) => a.staffId === engineer?.id && !jobs.get(a.jobId)?.excluded)
    .sort((a, b) => a.start.localeCompare(b.start))
    .filter((a) => {
      const key = a.jobId + '|' + a.start + '|' + a.end
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .map((a) => {
      const row = jobs.get(a.jobId)
      const job = isJob(row) ? row : null
      const postcode = postcodeOf(job?.address || '')
      const point = job?.point
        ? { lat: job.point.lat, lon: job.point.lng }
        : resolvePostcode(postcode)?.point
      const bookedStart = a.start.slice(0, 10) < date ? 0 : minuteOf(a.start)
      const bookedEnd = a.end.slice(0, 10) > date ? 1440 : minuteOf(a.end)
      const duration = durations[a.id] ?? Math.max(1, bookedEnd - bookedStart)
      const shared = !!data?.activities.some(
        (other) => other.jobId === a.jobId && other.staffId !== a.staffId,
      )
      const stop: RouteStop | null =
        point && job
          ? {
              id: a.id,
              label:
                '#' + job.number + ' · ' + (job.area || job.title || 'Job'),
              postcode:
                postcode ||
                (job.point ? job.point.lat + ',' + job.point.lng : ''),
              ...point,
              bookedStart,
              duration,
              locked: shared || !flexible[a.id],
              approximate: !job.point,
            }
          : null
      return { a, job, postcode, duration, stop, shared }
    })
  const outstanding = entries.filter((e) => e.job?.status !== 'Completed')
  const missing = outstanding.filter((e) => !e.stop)
  const stops = outstanding.flatMap((e) => (e.stop ? [e.stop] : []))
  const from = origin.trim() ? resolvePostcode(origin)?.point : stops[0]
  const to = destination.trim()
    ? resolvePostcode(destination)?.point
    : stops[stops.length - 1]
  const settings: RouteSettings | null =
    from &&
    to &&
    startTime &&
    finishTime &&
    minuteOf(finishTime) > minuteOf(startTime) &&
    speed > 0
      ? {
          origin: from,
          destination: to,
          startMinute: minuteOf(startTime),
          finishMinute: minuteOf(finishTime),
          speed: speed * 1.609344,
        }
      : null
  const ready =
    !!settings &&
    !!data &&
    !data.scheduleError &&
    !loading &&
    !enriching &&
    !missing.length &&
    stops.length > 0
  const original = ready && settings ? simulateRoute(stops, settings) : null
  const proposed = ready && settings ? proposeRoute(stops, settings) : null
  const extraPoint = resolvePostcode(extraPostcode)
  const extra: RouteStop | null =
    showExtra && extraPoint && extraDuration >= 1 && extraDuration <= 720
      ? {
          id: 'scenario-extra',
          label: extraLabel.trim() || 'Additional job',
          postcode: extraPostcode.toUpperCase(),
          ...extraPoint.point,
          bookedStart: extraTime ? minuteOf(extraTime) : 0,
          duration: extraDuration,
          locked: !!extraTime,
          approximate: extraPoint.precision === 'district',
        }
      : null
  const best =
    proposed && extra && settings
      ? insertJob(proposed.order, extra, settings)[0]
      : null
  const exportOrder = best?.order || proposed?.order
  function reset() {
    setFlexible({})
    setDurations({})
    setShowExtra(false)
  }
  function changeDate(value: string) {
    if (value) {
      setDate(value)
      reset()
    }
  }
  return (
    <section className="wos-revenue wos-route-planner">
      <div
        className="wos-toolbar"
        style={{ borderRadius: 8, marginBottom: 12 }}
      >
        <label>
          Date{' '}
          <input
            type="date"
            aria-label="Planning date"
            value={date}
            onChange={(e) => changeDate(e.target.value)}
          />
        </label>
        <button className="wos-control" onClick={() => changeDate(londonDay())}>
          Today
        </button>
        <button
          className="wos-control"
          onClick={() => changeDate(shiftDay(date, 1))}
        >
          Next day
        </button>
        <label>
          Engineer{' '}
          <select
            aria-label="Route engineer"
            value={engineer?.id || ''}
            onChange={(e) => {
              setStaffId(e.target.value)
              setOrigin('')
              setDestination('')
              reset()
            }}
          >
            {!people.length && <option value="">No booked engineers</option>}
            {people.map((s) => (
              <option key={s.id} value={s.id}>
                {engineerName(s.name) || s.name}
              </option>
            ))}
          </select>
        </label>
        <button
          className="wos-control"
          style={{ marginLeft: 'auto' }}
          onClick={reload}
        >
          <RefreshCw size={15} /> Refresh bookings
        </button>
      </div>
      <p className="wos-help" role="status">
        {loading
          ? 'Retrieving ServiceM8 diary…'
          : enriching
            ? 'Loading job locations…'
            : data?.scheduleError
              ? 'Schedule unavailable: ' + data.scheduleError
              : data
                ? entries.length + ' appointments in selected diary · ServiceM8'
                : 'Diary unavailable'}{' '}
        {error}
      </p>
      <div className="tool-grid">
        <div className="tool-stack">
          <Panel title="Actual diary">
            <p className="tool-help">
              Completed jobs stay visible but are excluded from the proposed
              run. Keep fixed appointments locked; unlock only appointments that
              can genuinely move. Shared jobs are locked automatically.
            </p>
            <button
              className="wos-control"
              onClick={() =>
                setFlexible(
                  Object.fromEntries(
                    outstanding
                      .filter((e) => !e.shared)
                      .map((e) => [e.a.id, true]),
                  ),
                )
              }
            >
              Allow flexible ordering
            </button>{' '}
            <button className="wos-control" onClick={() => setFlexible({})}>
              <Lock size={14} /> Lock all
            </button>
            <div className="job-list">
              {entries.map(({ a, job, postcode, duration, stop, shared }) => (
                <div
                  className="job-list-item"
                  key={a.id}
                  style={{ alignItems: 'flex-start', flexWrap: 'wrap' }}
                >
                  <div style={{ flex: '1 1 180px' }}>
                    <strong>
                      {timeLabel(a.start)}–{timeLabel(a.end)} ·{' '}
                      {job ? '#' + job.number : 'Details pending'} ·{' '}
                      {job?.status || 'Unknown'}
                    </strong>
                    <small>
                      {job?.title || job?.area || 'Job details unavailable'}
                    </small>
                    <small>
                      {postcode || job?.area || 'Location unavailable'} ·{' '}
                      {job?.status === 'Quote'
                        ? 'Quote'
                        : money(job?.valuePence ?? null) + ' ex VAT'}
                      {stop?.approximate ? ' · district estimate' : ''}
                    </small>
                    {job && (
                      <a
                        href={'https://go.servicem8.com/OpenJob/' + job.id}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Open in ServiceM8
                      </a>
                    )}
                  </div>
                  {job?.status !== 'Completed' && (
                    <div style={{ display: 'grid', gap: 5 }}>
                      <label>
                        <input
                          type="checkbox"
                          checked={!flexible[a.id] || shared}
                          disabled={shared}
                          onChange={(e) =>
                            setFlexible((v) => ({
                              ...v,
                              [a.id]: !e.target.checked,
                            }))
                          }
                        />{' '}
                        {shared ? 'Shared job' : 'Fixed time'}
                      </label>
                      <label>
                        Minutes{' '}
                        <input
                          aria-label={'Duration ' + a.id}
                          type="number"
                          min="1"
                          max="1440"
                          style={{ width: 76 }}
                          value={duration}
                          onChange={(e) =>
                            setDurations((v) => ({
                              ...v,
                              [a.id]: Math.max(
                                1,
                                Math.min(1440, Number(e.target.value) || 1),
                              ),
                            }))
                          }
                        />
                      </label>
                    </div>
                  )}
                </div>
              ))}
            </div>
            {!entries.length && !loading && (
              <p className="tool-help">
                No appointments returned for this engineer and date.
              </p>
            )}
          </Panel>
          <Panel title="Run assumptions">
            <div className="tool-fields two">
              <label>
                Start postcode
                <input
                  value={origin}
                  onChange={(e) => setOrigin(e.target.value)}
                  placeholder="First remaining job"
                />
              </label>
              <label>
                Finish postcode
                <input
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  placeholder="Last remaining job"
                />
              </label>
              <label>
                Departure
                <input
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                />
              </label>
              <label>
                Finish by
                <input
                  type="time"
                  value={finishTime}
                  onChange={(e) => setFinishTime(e.target.value)}
                />
              </label>
              <label>
                Assumed average speed (mph)
                <input
                  type="number"
                  min="5"
                  max="70"
                  value={speed}
                  onChange={(e) =>
                    setSpeed(
                      Math.max(5, Math.min(70, Number(e.target.value) || 35)),
                    )
                  }
                />
              </label>
            </div>
            <p className="tool-help">
              Blank endpoints use the first and last outstanding booked
              locations. Enter real departure and return points for a meaningful
              comparison. Duration defaults to scheduled appointment length;
              adjust broad customer windows or installations to realistic
              working time. Includes no breaks unless allowed for in your
              assumptions.
            </p>
          </Panel>
          <Panel title="What if we add another job?">
            <div className="tool-fields two">
              <label>
                Job description
                <input
                  value={extraLabel}
                  onChange={(e) => {
                    setExtraLabel(e.target.value)
                    setShowExtra(false)
                  }}
                  placeholder="e.g. Boiler diagnostic"
                />
              </label>
              <label>
                Postcode
                <input
                  value={extraPostcode}
                  onChange={(e) => {
                    setExtraPostcode(e.target.value)
                    setShowExtra(false)
                  }}
                  placeholder="UK postcode"
                />
              </label>
              <label>
                Job duration (minutes)
                <input
                  type="number"
                  min="1"
                  max="720"
                  value={extraDuration}
                  onChange={(e) => {
                    setExtraDuration(Number(e.target.value))
                    setShowExtra(false)
                  }}
                />
              </label>
              <label>
                Fixed appointment (optional)
                <input
                  type="time"
                  value={extraTime}
                  onChange={(e) => {
                    setExtraTime(e.target.value)
                    setShowExtra(false)
                  }}
                />
              </label>
            </div>
            <button
              className="wos-control"
              disabled={!proposed}
              onClick={() => setShowExtra(true)}
            >
              <Route size={15} /> Test best insertion
            </button>{' '}
            {showExtra && (
              <button
                className="wos-control"
                onClick={() => setShowExtra(false)}
              >
                Clear scenario
              </button>
            )}
            {showExtra && !extra && (
              <p className="tool-error" role="alert">
                Enter a recognised postcode and a duration between 1 and 720
                minutes.
              </p>
            )}
          </Panel>
        </div>
        <div className="tool-stack">
          <Panel title="Suggested engineer run">
            {missing.length > 0 && (
              <p className="tool-error" role="alert">
                {missing.length} outstanding appointments have missing locations
                or details. No complete route can be calculated.
              </p>
            )}
            {!proposed || !original ? (
              <p className="tool-help">
                Choose a diary with outstanding appointments and valid run
                assumptions to calculate a proposal.
              </p>
            ) : (
              <>
                <div className="route-summary">
                  <div>
                    <span>EXISTING ORDER</span>
                    <strong>{miles(original.km)} mi</strong>
                  </div>
                  <div>
                    <span>PROPOSED ORDER</span>
                    <strong>{miles(proposed.km)} mi</strong>
                  </div>
                  <div>
                    <span>DIFFERENCE</span>
                    <strong>{miles(original.km - proposed.km)} mi less</strong>
                  </div>
                </div>
                <p className="tool-help">
                  Straight-line miles, not driving mileage. Travel time is a
                  rough model using a 1.3 road factor and your average speed.{' '}
                  {stops.some((s) => s.approximate)
                    ? 'Some job locations use approximate district centres.'
                    : ''}
                </p>
                <p>
                  <strong>
                    {proposed.feasible
                      ? 'No conflicts in estimate'
                      : 'Timing conflicts in estimate'}
                  </strong>{' '}
                  · finish {clock(proposed.finish)} · {proposed.late} mins total
                  fixed-appointment lateness · {proposed.overtime} mins beyond
                  finish
                </p>
                <div className="route-result">
                  {proposed.visits.map((v, i) => (
                    <div className="route-step" key={v.stop.id}>
                      <span className="job-number">{i + 1}</span>
                      <div>
                        <strong>{v.stop.label}</strong>
                        <small>
                          {clock(v.start)}–{clock(v.end)} · {v.stop.postcode} ·{' '}
                          {v.stop.locked ? 'Fixed' : 'Flexible'}
                          {v.late ? ' · ' + v.late + ' mins late' : ''}
                        </small>
                      </div>
                    </div>
                  ))}
                </div>
                {best && extra && (
                  <div className="wos-report-panel" style={{ marginTop: 14 }}>
                    <h2>Additional job scenario</h2>
                    <strong>
                      {best.feasible
                        ? 'Fits in the estimate'
                        : 'Does not fit without timing conflicts'}
                    </strong>
                    <p>
                      {miles(best.extraKm)} extra straight-line miles ·{' '}
                      {best.extraMinutes} min change to finish · estimated
                      finish {clock(best.finish)}
                    </p>
                    <p>
                      {best.late} mins fixed-appointment lateness ·{' '}
                      {best.overtime} mins beyond finish. New postcode is an
                      approximate district location.
                    </p>
                    <div className="route-result">
                      {best.visits.map((v, i) => (
                        <div
                          className="route-step"
                          key={v.stop.id}
                          style={
                            v.stop.id === extra.id
                              ? { background: '#eaf3fc' }
                              : undefined
                          }
                        >
                          <span className="job-number">{i + 1}</span>
                          <div>
                            <strong>
                              {v.stop.id === extra.id ? 'NEW · ' : ''}
                              {v.stop.label}
                            </strong>
                            <small>
                              {clock(v.start)}–{clock(v.end)}
                              {v.late ? ' · ' + v.late + ' mins late' : ''}
                            </small>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {exportOrder &&
                  exportOrder.length <= 9 &&
                  exportOrder.every((s) => s.postcode) && (
                    <a
                      className="button secondary"
                      href={googleMapsRouteUrl(
                        origin || stops[0].postcode,
                        destination || stops[stops.length - 1].postcode,
                        exportOrder,
                      )}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <ExternalLink size={15} /> Check road route in Google Maps
                    </a>
                  )}
              </>
            )}
            <p className="tool-help">
              Planning only. No ServiceM8 bookings are changed. Confirm customer
              times, realistic travel, shared jobs and current engineer
              commitments before dispatch. Google Maps receives location
              waypoints only if you open the link.
            </p>
          </Panel>
        </div>
      </div>
    </section>
  )
}
