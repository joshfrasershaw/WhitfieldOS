import { distanceKm } from './routing'
import type { Coordinate, PostcodePoint } from './routing'

export type GeographicStop = Coordinate & {
  fixed: boolean
  completed: boolean
  approximate: boolean
  detail: string
}
export function routeLength(stops: PostcodePoint[]) {
  return stops.reduce(
    (sum, stop, i) => (i === 0 ? sum : sum + distanceKm(stops[i - 1], stop)),
    0,
  )
}
/** Completed/fixed visits keep their positions. Between anchors, reorder only
 * flexible stops by geographic distance. No promised appointment times inferred. */
export function suggestGeographicOrder(stops: GeographicStop[]) {
  if (stops.length < 3) return [...stops]
  const next = [...stops]
  // Improve the open path without assuming a depot. Fixed/completed visits
  // remain at their original indices and cannot be crossed by a flexible visit.
  for (let pass = 0; pass < 12 && next.length <= 50; pass++) {
    let changed = false
    let i = 0
    while (i < next.length) {
      if (next[i].fixed || next[i].completed) {
        i++
        continue
      }
      let end = i
      while (end < next.length && !next[end].fixed && !next[end].completed)
        end++
      let best = routeLength(next)
      for (let from = i; from < end; from++) {
        for (let to = i; to < end; to++) {
          if (from === to) continue
          const trial = [...next]
          const [stop] = trial.splice(from, 1)
          trial.splice(to, 0, stop)
          const length = routeLength(trial)
          if (length < best - 0.000001) {
            next.splice(0, next.length, ...trial)
            best = length
            changed = true
          }
        }
      }
      i = end
    }
    if (!changed) break
  }
  return routeLength(next) <= routeLength(stops) + 0.000001 ? next : [...stops]
}
/** Compare all geographic insertion positions, not customer availability.
 * End insertions are allowed; no unverified departure or return leg assumed. */
export function geographicInsertion(
  stops: PostcodePoint[],
  candidate: PostcodePoint,
) {
  if (!stops.length) return null
  const base = routeLength(stops)
  let best: { index: number; extraKm: number } | null = null
  for (let i = 0; i <= stops.length; i++) {
    const next = [...stops]
    next.splice(i, 0, candidate)
    const extraKm = Math.max(0, routeLength(next) - base)
    if (!best || extraKm < best.extraKm - 0.000001) best = { index: i, extraKm }
  }
  return best
}
