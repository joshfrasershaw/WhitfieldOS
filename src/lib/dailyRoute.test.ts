import { describe, expect, it } from 'vitest'
import { proposeRoute, simulateRoute, insertJob } from './dailyRoute'
import type { RouteStop, RouteSettings } from './dailyRoute'

const settings: RouteSettings = {
  origin: { lat: 52.7, lon: -2.75 },
  destination: { lat: 52.7, lon: -2.75 },
  startMinute: 480,
  finishMinute: 1080,
  speed: 55,
}
const stop = (
  id: string,
  lat: number,
  lon: number,
  locked = false,
  bookedStart = 600,
): RouteStop => ({
  id,
  label: id,
  postcode: id,
  lat,
  lon,
  locked,
  bookedStart,
  duration: 60,
  approximate: false,
})
describe('daily route planner', () => {
  it('never loses appointments and preserves fixed appointment order', () => {
    const stops = [
      stop('first', 52.75, -2.7, true, 540),
      stop('flex', 52.95, -2.5),
      stop('last', 52.77, -2.75, true, 840),
    ]
    const proposed = proposeRoute(stops, settings)
    expect(proposed.order.map((s) => s.id).sort()).toEqual([
      'first',
      'flex',
      'last',
    ])
    expect(proposed.order.filter((s) => s.locked).map((s) => s.id)).toEqual([
      'first',
      'last',
    ])
    expect(proposed.late + proposed.overtime).toBeLessThanOrEqual(
      simulateRoute(stops, settings).late +
        simulateRoute(stops, settings).overtime,
    )
  })
  it('tests every insertion without reordering existing stops', () => {
    const stops = [stop('a', 52.75, -2.7), stop('b', 52.8, -2.6)]
    const extra = stop('new', 52.76, -2.69)
    const options = insertJob(stops, extra, settings)
    expect(options).toHaveLength(3)
    expect(
      options[0].order.filter((s) => s.id !== 'new').map((s) => s.id),
    ).toEqual(['a', 'b'])
    expect(options[0].feasible).toBe(true)
    expect(
      insertJob(stops, { ...extra, duration: 1440 }, settings).every(
        (r) => !r.feasible,
      ),
    ).toBe(true)
  })
})
