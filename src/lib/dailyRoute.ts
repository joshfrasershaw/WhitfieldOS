import { distanceKm, optimiseRoute } from './routing'
import type { Coordinate, PostcodePoint } from './routing'

export type RouteStop = Coordinate & {
  bookedStart: number
  duration: number
  locked: boolean
  approximate: boolean
}
export type RouteSettings = {
  origin: PostcodePoint
  destination: PostcodePoint
  startMinute: number
  finishMinute: number
  speed: number
}
export type RouteVisit = {
  stop: RouteStop
  arrival: number
  start: number
  end: number
  km: number
  late: number
}

export function simulateRoute(stops: RouteStop[], settings: RouteSettings) {
  let at = settings.startMinute
  let previous = settings.origin
  let km = 0
  let late = 0
  const travel = (distance: number) =>
    Math.ceil(((distance * 1.3) / settings.speed) * 60)
  const visits: RouteVisit[] = []
  for (const stop of stops) {
    const leg = distanceKm(previous, stop)
    const arrival = at + travel(leg)
    const start = stop.locked ? Math.max(arrival, stop.bookedStart) : arrival
    const delay = stop.locked ? Math.max(0, arrival - stop.bookedStart) : 0
    at = start + stop.duration
    km += leg
    late += delay
    visits.push({ stop, arrival, start, end: at, km: leg, late: delay })
    previous = stop
  }
  const last = distanceKm(previous, settings.destination)
  km += last
  const finish = at + travel(last)
  const overtime = Math.max(0, finish - settings.finishMinute)
  return {
    visits,
    km,
    finish,
    late,
    overtime,
    feasible: late === 0 && overtime === 0,
  }
}

function better(
  a: ReturnType<typeof simulateRoute>,
  b: ReturnType<typeof simulateRoute>,
) {
  return (
    a.late + a.overtime < b.late + b.overtime ||
    (a.late + a.overtime === b.late + b.overtime && a.km < b.km - 0.00001)
  )
}

/** Locked appointments retain their order; flexible stops can move around them.
 *  Improve distance without introducing extra timing conflicts in this rough model. */
export function proposeRoute(stops: RouteStop[], settings: RouteSettings) {
  let best = [...stops]
  let result = simulateRoute(best, settings)
  const lookup = new Map(stops.map((s) => [s.id, s]))
  if (!stops.some((s) => s.locked)) {
    const proposed = optimiseRoute(
      settings.origin,
      settings.destination,
      stops,
    ).map((s) => lookup.get(s.id)!)
    const candidate = simulateRoute(proposed, settings)
    if (better(candidate, result)) {
      best = proposed
      result = candidate
    }
  }
  for (let pass = 0; pass < 8 && best.length <= 30; pass++) {
    let changed = false
    for (let i = 0; i < best.length; i++) {
      if (best[i].locked) continue
      for (let j = 0; j < best.length; j++) {
        if (i === j) continue
        const next = [...best]
        const [stop] = next.splice(i, 1)
        next.splice(j, 0, stop)
        const candidate = simulateRoute(next, settings)
        if (better(candidate, result)) {
          best = next
          result = candidate
          changed = true
          break
        }
      }
    }
    if (!changed) break
  }
  return { order: best, ...result }
}

export function insertJob(
  order: RouteStop[],
  extra: RouteStop,
  settings: RouteSettings,
) {
  const base = simulateRoute(order, settings)
  const options = Array.from({ length: order.length + 1 }, (_, index) => {
    const next = [...order]
    next.splice(index, 0, extra)
    const route = simulateRoute(next, settings)
    return {
      index,
      order: next,
      ...route,
      extraKm: route.km - base.km,
      extraMinutes: route.finish - base.finish,
    }
  })
  return options.sort(
    (a, b) =>
      Number(b.feasible) - Number(a.feasible) ||
      a.late + a.overtime - (b.late + b.overtime) ||
      a.extraKm - b.extraKm ||
      a.extraMinutes - b.extraMinutes,
  )
}

export const minuteOf = (value: string) => {
  const time = value.length >= 16 ? value.slice(11, 16) : value
  const [hour, minute] = time.split(':').map(Number)
  return Number.isFinite(hour) && Number.isFinite(minute)
    ? hour * 60 + minute
    : 0
}
export const clock = (minute: number) => {
  const n = Math.max(0, Math.round(minute))
  return (
    String(Math.floor(n / 60) % 24).padStart(2, '0') +
    ':' +
    String(n % 60).padStart(2, '0') +
    (n >= 1440 ? ' (+1 day)' : '')
  )
}
