import { distanceKm, optimiseRoute } from './routing'
import type { Coordinate, PostcodePoint } from './routing'

export type GeographicStop = Coordinate & { fixed: boolean; completed: boolean; approximate: boolean; detail: string }
export function routeLength(stops: PostcodePoint[]) {
  return stops.reduce((sum, stop, i) => i === 0 ? sum : sum + distanceKm(stops[i - 1], stop), 0)
}
/** Completed/fixed visits keep their positions. Between anchors, reorder only
 * flexible stops by geographic distance. No promised appointment times inferred. */
export function suggestGeographicOrder(stops: GeographicStop[]) {
  if (stops.length < 3) return [...stops]
  const next = [...stops]
  // Use first and last diary locations as assumed endpoints, unless the operator changes the diary.
  let i = 1
  while (i < next.length - 1) {
    if (next[i].fixed || next[i].completed) { i++; continue }
    let end = i
    while (end < next.length - 1 && !next[end].fixed && !next[end].completed) end++
    const block = next.slice(i, end)
    const ordered = optimiseRoute(next[i - 1], next[end], block)
    const lookup = new Map(block.map(s => [s.id, s]))
    next.splice(i, block.length, ...ordered.map(s => lookup.get(s.id)!))
    i = end
  }
  return routeLength(next) <= routeLength(stops) + 0.000001 ? next : [...stops]
}
/** Compare all geographic insertion positions, not customer availability.
 * End insertions are allowed; no unverified departure or return leg assumed. */
export function geographicInsertion(stops: PostcodePoint[], candidate: PostcodePoint) {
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
