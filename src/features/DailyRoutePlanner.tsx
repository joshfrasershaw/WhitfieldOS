import type { CSSProperties } from 'react'
import { engineerTone } from '../lib/visualIdentity'
import { useEffect, useState } from 'react'
import { useViewState, useReportDate } from '../lib/useViewState'
import { loadDiaryPreferences, visibleStaff } from '../lib/diaryPreferences'
import type { RoadResult } from '../lib/roadRoute'
import {
  RefreshCw,
  Search,
  X,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  MapPin,
  HardHat,
  CalendarDays,
} from 'lucide-react'
import {
  useDispatchData,
  londonDay,
  isJob,
  shiftDay,
  timeLabel,
} from '../lib/dispatchData'
import { engineerName } from '../lib/dispatchMap'
import {
  resolvePostcode,
  distanceKm,
  normalisePostcode,
  googleMapsRouteUrl,
} from '../lib/routing'
import {
  geographicInsertion,
  routeLength,
  suggestGeographicOrder,
} from '../lib/routeGeometry'
import type { GeographicStop } from '../lib/routeGeometry'
import DispatchMap from './DispatchMap'
import type { MapRoutePlan } from './DispatchMap'
import './dispatch.css'

const postcodeOf = (s: string) =>
  s.match(/\b[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}\b/i)?.[0].toUpperCase() || ''
const miles = (km: number) => (km / 1.609344).toFixed(1)
const minutes = (seconds: number) => Math.round(seconds / 60) + ' min'
type Candidate = {
  label: string
  lat: number
  lon: number
  approximate: boolean
}

export default function DailyRoutePlanner() {
  const [date, setDate] = useReportDate('routes.date', londonDay)
  const [staffId, setStaffId] = useViewState('routes.staff', '')
  const [mode, setMode] = useViewState<'suggested' | 'booked'>(
    'routes.order',
    'suggested',
  )
  const [fixed, setFixed] = useViewState<Record<string, boolean>>(
    'routes.fixed',
    {},
  )
  const [postcode, setPostcode] = useViewState('routes.postcode', '')
  const [candidate, setCandidate] = useViewState<Candidate | null>(
    'routes.candidate',
    null,
  )
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState('')
  const [selected, setSelected] = useState('')
  const { data, error, loading, enriching, reload } = useDispatchData(
    date,
    date,
  )
  const jobs = new Map(data?.jobs.map((j) => [j.id, j]))
  const people = visibleStaff(data?.staff || [], loadDiaryPreferences()).filter(
    (s) =>
      !s.hidden &&
      (!!s.point ||
        data?.activities.some(
          (a) => a.staffId === s.id && !jobs.get(a.jobId)?.excluded,
        )),
  )
  const engineer =
    people.find((s) => s.id === staffId) ||
    people.find((s) => data?.activities.some((a) => a.staffId === s.id)) ||
    people[0]
  const seen = new Set<string>()
  const entries = (data?.activities || [])
    .filter((a) => a.staffId === engineer?.id && !jobs.get(a.jobId)?.excluded)
    .sort((a, b) => a.start.localeCompare(b.start))
    .filter((a) => {
      // One geographic visit for each job, not one pin for every duplicate diary activity.
      if (seen.has(a.jobId)) return false
      seen.add(a.jobId)
      return true
    })
    .map((a) => {
      const row = jobs.get(a.jobId),
        job = isJob(row) ? row : null
      const postcode = postcodeOf(job?.address || '')
      const point = job?.point
        ? { lat: job.point.lat, lon: job.point.lng }
        : resolvePostcode(postcode)?.point
      const shared = !!data?.activities.some(
        (other) => other.jobId === a.jobId && other.staffId !== a.staffId,
      )
      const completed = job?.status === 'Completed'
      const stop: GeographicStop | null =
        job && point
          ? {
              id: a.jobId,
              label: '#' + job.number + ' · ' + (job.area || postcode || 'Job'),
              postcode: postcode || point.lat + ',' + point.lon,
              ...point,
              completed,
              fixed: shared || completed || !!fixed[a.jobId],
              approximate: !job.point,
              detail: timeLabel(a.start) + ' · ' + (job.status || 'Scheduled'),
            }
          : null
      return { a, job, postcode, shared, completed, stop }
    })
  const stops = entries.flatMap((e) => (e.stop ? [e.stop] : []))
  const complete =
    !!data &&
    !data.scheduleError &&
    !loading &&
    !enriching &&
    entries.length === stops.length
  const [roadState, setRoadState] = useState<{
    key: string
    result: RoadResult | null
    error: string
  }>({ key: '', result: null, error: '' })
  const roadKey =
    complete && stops.length > 0 && stops.length <= 12
      ? JSON.stringify({
          stops: stops.map((s) => ({ lat: s.lat, lng: s.lon })),
          fixed: stops.map((s) => s.fixed),
          suggested: mode === 'suggested',
          ...(candidate
            ? { candidate: { lat: candidate.lat, lng: candidate.lon } }
            : {}),
        })
      : ''
  useEffect(() => {
    if (!roadKey) return
    const controller = new AbortController()
    async function load() {
      try {
        const response = await fetch('/api/routing/road', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: roadKey,
          signal: controller.signal,
          cache: 'no-store',
        })
        const body = await response.json()
        if (!response.ok)
          throw new Error(body.error || 'road_routing_unavailable')
        if (!controller.signal.aborted)
          setRoadState({ key: roadKey, result: body as RoadResult, error: '' })
      } catch (e) {
        if (!controller.signal.aborted)
          setRoadState({
            key: roadKey,
            result: null,
            error: e instanceof Error ? e.message : 'road_routing_unavailable',
          })
      }
    }
    void load()
    return () => controller.abort()
  }, [roadKey])
  const road = roadState.key === roadKey ? roadState.result : null
  const roadPending = !!roadKey && roadState.key !== roadKey
  const suggested = complete ? suggestGeographicOrder(stops) : stops
  const order = road
    ? road.order.map((i) => stops[i])
    : mode === 'booked'
      ? stops
      : suggested
  const geographic =
    candidate && complete ? geographicInsertion(order, candidate) : null
  const insertion =
    road && road.insertion
      ? {
          index: road.insertion.index,
          extraKm: road.insertion.extraMetres / 1000,
        }
      : geographic
  const plan: MapRoutePlan = {
    stops: order.map((s) => ({
      id: s.id,
      label: s.label,
      lat: s.lat,
      lng: s.lon,
      completed: s.completed,
      engineerTone: engineerTone(engineer?.id || '', engineer?.name),
    })),
    candidate: candidate
      ? {
          id: 'prospective',
          label: candidate.label,
          lat: candidate.lat,
          lng: candidate.lon,
        }
      : undefined,
    insertionIndex: insertion?.index,
    roadGeometry: road?.geometry,
    roadDetour: road?.detourGeometry,
  }
  const mapKey = JSON.stringify([date, engineer?.id, mode, plan])
  const allCompleted = entries.length > 0 && entries.every((e) => e.completed)
  const selectedStop = order.find((s) => s.id === selected)
  const approximate = stops.some((s) => s.approximate)
  function changeDate(value: string) {
    if (value) {
      setDate(value)
      setSelected('')
    }
  }
  async function locate() {
    const normal = normalisePostcode(postcode)
    if (!normal || searching) return
    setSearching(true)
    setSearchError('')
    setCandidate(null)
    setSelected('')
    const full = /^[A-Z]{1,2}\d[A-Z\d]?\d[A-Z]{2}$/.test(normal)
    const district = /^[A-Z]{1,2}\d[A-Z\d]?$/.test(normal)
    try {
      if (full) {
        let response: Response | null = null
        try {
          response = await fetch(
            'https://api.postcodes.io/postcodes/' + encodeURIComponent(normal),
            {
              signal: AbortSignal.timeout(8000),
              cache: 'no-store',
              referrerPolicy: 'no-referrer',
            },
          )
        } catch {
          /* local district fallback below */
        }
        if (response?.status === 404)
          throw new Error('Postcode not found. Check the full postcode.')
        if (response?.ok) {
          const body = (await response.json()) as {
            result?: {
              latitude?: number
              longitude?: number
              postcode?: string
            }
          }
          const lat = body.result?.latitude,
            lon = body.result?.longitude
          if (
            typeof lat === 'number' &&
            typeof lon === 'number' &&
            Number.isFinite(lat) &&
            Number.isFinite(lon)
          ) {
            setCandidate({
              label: body.result?.postcode || normal,
              lat,
              lon,
              approximate: false,
            })
            return
          }
        }
      }
      if (!full && !district) throw new Error('Enter a valid UK postcode.')
      const fallback = resolvePostcode(normal)
      if (!fallback)
        throw new Error(
          'Location unavailable. Check the postcode and connection.',
        )
      setCandidate({
        label: postcode.trim().toUpperCase(),
        ...fallback.point,
        approximate: true,
      })
      if (full)
        setSearchError(
          'Full-postcode lookup unavailable; showing an approximate district centre.',
        )
    } catch (e) {
      setSearchError(
        e instanceof Error ? e.message : 'Postcode lookup unavailable',
      )
    } finally {
      setSearching(false)
    }
  }
  const position = insertion
    ? insertion.index === 0
      ? 'Before the first job'
      : insertion.index === order.length
        ? 'After the last job'
        : 'Between stops ' + insertion.index + ' and ' + (insertion.index + 1)
    : ''
  return (
    <section className="wos-geographic-planner">
      <div className="wos-route-toolbar">
        <label>
          <span>
            <HardHat size={17} /> Engineer
          </span>
          <select
            aria-label="Route engineer"
            value={engineer?.id || ''}
            onChange={(e) => {
              setStaffId(e.target.value)
              setSelected('')
            }}
          >
            {!people.length && <option value="">No engineers available</option>}
            {people.map((s) => (
              <option key={s.id} value={s.id}>
                {engineerName(s.name) || s.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>
            <CalendarDays size={17} /> Date
          </span>
          <input
            type="date"
            aria-label="Planning date"
            value={date}
            onChange={(e) => changeDate(e.target.value)}
          />
        </label>
        <div className="wos-route-date-actions">
          <button
            className="wos-control icon"
            aria-label="Previous day"
            onClick={() => changeDate(shiftDay(date, -1))}
          >
            <ChevronLeft size={17} />
          </button>
          <button
            className="wos-control"
            onClick={() => changeDate(londonDay())}
          >
            Today
          </button>
          <button
            className="wos-control icon"
            aria-label="Next day"
            onClick={() => changeDate(shiftDay(date, 1))}
          >
            <ChevronRight size={17} />
          </button>
          <button
            className="wos-control icon"
            aria-label="Refresh bookings"
            onClick={reload}
          >
            <RefreshCw size={17} />
          </button>
        </div>
      </div>
      <form
        className="wos-route-find"
        onSubmit={(e) => {
          e.preventDefault()
          void locate()
        }}
      >
        <label htmlFor="route-customer-postcode">
          <MapPin size={20} /> Check a postcode
        </label>
        <div>
          <input
            id="route-customer-postcode"
            value={postcode}
            onChange={(e) => setPostcode(e.target.value)}
            placeholder="Enter customer's postcode"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            disabled={searching}
          />
          <button
            className="wos-control wos-route-find-button"
            type="submit"
            disabled={searching || !postcode.trim()}
          >
            <Search size={17} />
            {searching ? 'Finding…' : 'Find'}
          </button>
          {candidate && (
            <button
              type="button"
              className="wos-control icon"
              aria-label="Clear prospective job"
              onClick={() => {
                setCandidate(null)
                setPostcode('')
                setSearchError('')
                setSelected('')
              }}
            >
              <X size={17} />
            </button>
          )}
        </div>
        <small>See where the new job fits into this engineer’s day.</small>
        {searchError && (
          <p role="status" className="wos-warning">
            {searchError}
          </p>
        )}
      </form>
      <div className="wos-route-view">
        <div className="wos-tabs">
          <button
            aria-pressed={mode === 'suggested'}
            onClick={() => setMode('suggested')}
          >
            Suggested
          </button>
          <button
            aria-pressed={mode === 'booked'}
            onClick={() => setMode('booked')}
          >
            Booked
          </button>
        </div>
        <small role="status">
          {loading
            ? 'Loading diary…'
            : enriching
              ? 'Loading locations…'
              : data?.scheduleError
                ? 'Diary unavailable'
                : entries.length +
                  ' jobs · ' +
                  (engineer ? engineerName(engineer.name) : 'No engineer')}
        </small>
      </div>
      {(error || data?.scheduleError) && (
        <p className="wos-warning" role="alert">
          {error || data?.scheduleError}
        </p>
      )}
      <div className="wos-geographic-map">
        <DispatchMap
          key={mapKey}
          markers={[]}
          routePlan={plan}
          onSelect={setSelected}
          selectedId={selected}
        />
      </div>
      <details className="app-route-metrics">
        <summary>Route estimates</summary>
        <div className="wos-route-quick-summary" role="status">
          <strong>
            {road
              ? minutes(road.seconds) +
                ' driving · ' +
                miles(road.metres / 1000) +
                ' mi'
              : complete
                ? miles(routeLength(order)) + ' mi straight line'
                : 'Route pending'}
          </strong>
          <span>
            {roadPending
              ? 'Calculating road estimates…'
              : road
                ? 'Estimated driving time · excludes live traffic'
                : roadState.error === 'road_routing_not_configured'
                  ? 'Road distances unavailable'
                  : 'Road estimates unavailable'}
          </span>
          {road?.insertion && (
            <strong className="wos-detour-highlight">
              {road.insertion.extraSeconds > 0 ? '+' : ''}
              {minutes(road.insertion.extraSeconds)} additional driving
            </strong>
          )}
        </div>
      </details>
      {selectedStop && (
        <div className="wos-route-selected">
          <strong>{selectedStop.label}</strong>
          <span>
            {selectedStop.detail} · {selectedStop.postcode}
          </span>
        </div>
      )}
      {candidate && (
        <div className="wos-route-fit">
          <div>
            <small>
              Prospective job ·{' '}
              {candidate.approximate
                ? 'District estimate'
                : 'Full postcode centre'}
            </small>
            <strong>{candidate.label}</strong>
          </div>
          {insertion ? (
            <div>
              <small>
                {road
                  ? 'Best road-time insertion'
                  : 'Best geographic insertion'}
              </small>
              <strong>{position}</strong>
              <span>
                {road?.insertion
                  ? (road.insertion.extraSeconds > 0 ? '+' : '') +
                    minutes(road.insertion.extraSeconds) +
                    ' additional driving · ' +
                    miles(road.insertion.extraMetres / 1000) +
                    ' mi change'
                  : '+' + miles(insertion.extraKm) + ' straight-line miles'}
              </span>
              {road?.insertion && (
                <span>
                  {road.insertion.inbound
                    ? 'From previous job: ' +
                      minutes(road.insertion.inbound.time)
                    : 'Start point not included'}{' '}
                  ·{' '}
                  {road.insertion.outbound
                    ? 'To next job: ' + minutes(road.insertion.outbound.time)
                    : 'Return journey not included'}
                </span>
              )}
            </div>
          ) : (
            <div>
              <strong>
                {complete ? 'No booked route to compare' : 'Route incomplete'}
              </strong>
              <span>Pin shown on the map.</span>
            </div>
          )}
          {allCompleted && (
            <p>
              All booked jobs are complete. This is a geographic comparison, not
              a suggestion to revisit them.
            </p>
          )}
        </div>
      )}
      <section className="wos-route-list">
        <header>
          <div>
            <h2>
              {allCompleted
                ? 'Completed diary order'
                : mode === 'suggested'
                  ? 'Suggested run'
                  : 'Booked run'}
            </h2>
            <p>
              {road
                ? minutes(road.seconds) +
                  ' estimated driving · ' +
                  miles(road.metres / 1000) +
                  ' road miles' +
                  (mode === 'suggested'
                    ? ' · ' +
                      minutes(road.bookedSeconds - road.seconds) +
                      ' saved'
                    : '')
                : complete
                  ? miles(routeLength(order)) +
                    ' straight-line miles between jobs' +
                    (mode === 'suggested'
                      ? ' · ' +
                        miles(
                          Math.max(
                            0,
                            routeLength(stops) - routeLength(suggested),
                          ),
                        ) +
                        ' miles less than booked order'
                      : '')
                  : entries.length -
                    stops.length +
                    ' jobs without resolved locations; route is partial'}
            </p>
          </div>
          {order.length > 1 && order.length <= 9 && (
            <a
              href={googleMapsRouteUrl(
                order[0].postcode,
                order[order.length - 1].postcode,
                order.slice(1, -1),
              )}
              target="_blank"
              rel="noreferrer"
              className="wos-control"
            >
              <ExternalLink size={15} /> Road route
            </a>
          )}
        </header>
        {order.map((stop, i) => {
          const entry = entries.find((e) => e.stop?.id === stop.id)
          return (
            <div
              key={stop.id}
              style={
                {
                  '--w-engineer-tone': engineerTone(
                    engineer?.id || '',
                    engineer?.name,
                  ),
                } as CSSProperties
              }
              className={
                'wos-route-list-row' + (stop.id === selected ? ' selected' : '')
              }
            >
              <button
                type="button"
                className={
                  'wos-route-number' + (stop.completed ? ' completed' : '')
                }
                onClick={() => setSelected(stop.id)}
                aria-label={'Select stop ' + (i + 1)}
              >
                {i + 1}
              </button>
              <div>
                <strong>{stop.label}</strong>
                <small>
                  {stop.postcode} · {stop.detail}
                  {stop.approximate ? ' · Approximate' : ''}
                </small>
                {i > 0 && (
                  <small className="wos-route-leg">
                    {road
                      ? minutes(road.legs[i - 1].time) +
                        ' · ' +
                        miles(road.legs[i - 1].distance / 1000) +
                        ' road mi'
                      : miles(distanceKm(order[i - 1], stop)) +
                        ' mi straight line'}{' '}
                    from stop {i}
                  </small>
                )}
              </div>
              {stop.completed ? (
                <span className="wos-route-state">Completed</span>
              ) : (
                <label className="wos-route-fixed">
                  <input
                    type="checkbox"
                    checked={stop.fixed}
                    disabled={entry?.shared}
                    onChange={(e) =>
                      setFixed((v) => ({ ...v, [stop.id]: e.target.checked }))
                    }
                  />
                  {entry?.shared ? 'Shared' : 'Fixed'}
                </label>
              )}
            </div>
          )
        })}
        {entries
          .filter((e) => !e.stop)
          .map((e) => (
            <div className="wos-route-list-row" key={e.a.id}>
              <span>—</span>
              <div>
                <strong>
                  {e.job ? '#' + e.job.number : 'Job details pending'}
                </strong>
                <small>Location unavailable</small>
              </div>
            </div>
          ))}
        {!entries.length && !loading && (
          <p className="wos-help">
            No booked jobs for this engineer on this day.
          </p>
        )}
        <p className="wos-help">
          The suggestion reorders flexible visits by road time when available;
          completed, shared and manually fixed visits retain their positions.{' '}
          {approximate
            ? 'Some existing job locations use district estimates. '
            : ''}
          {road
            ? 'Road times are estimates, not live traffic. No depot or return leg is assumed. Routing by Geoapify. '
            : 'Lines connect locations, not roads. '}{' '}
          Confirm actual travel, customer time windows and availability before
          booking. Nothing changes ServiceM8.
        </p>
      </section>
    </section>
  )
}
