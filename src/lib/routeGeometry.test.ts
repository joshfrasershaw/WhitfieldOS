import { describe, expect, it } from 'vitest'
import {
  geographicInsertion,
  routeLength,
  suggestGeographicOrder,
} from './routeGeometry'
import type { GeographicStop } from './routeGeometry'

const stop = (
  id: string,
  lon: number,
  fixed = false,
  completed = false,
): GeographicStop => ({
  id,
  label: id,
  postcode: id,
  lat: 52.7,
  lon,
  fixed,
  completed,
  approximate: false,
  detail: '',
})
describe('geographic planner', () => {
  it('reorders flexible visits and never increases geographic distance', () => {
    const original = [stop('a', -2.8), stop('c', -2.6), stop('b', -2.7)]
    const result = suggestGeographicOrder(original)
    expect(result.map((s) => s.id).sort()).toEqual(['a', 'b', 'c'])
    expect(routeLength(result)).toBeLessThan(routeLength(original))
  })
  it('retains completed and fixed visits at their positions', () => {
    const original = [
      stop('a', -2.8, false, true),
      stop('c', -2.6),
      stop('b', -2.7),
      stop('d', -2.5, true),
    ]
    const result = suggestGeographicOrder(original)
    expect(result.map((s) => s.id)).toEqual(['a', 'b', 'c', 'd'])
  })
  it('finds the minimum detour and supports no bookings', () => {
    const stops = [stop('a', -2.8), stop('b', -2.6)]
    const result = geographicInsertion(stops, { lat: 52.7, lon: -2.7 })
    expect(result?.index).toBe(1)
    expect(result?.extraKm).toBeLessThan(0.01)
    expect(geographicInsertion([], { lat: 52.7, lon: -2.7 })).toBeNull()
  })
})
