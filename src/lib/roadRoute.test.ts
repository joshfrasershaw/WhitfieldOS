import { describe, expect, it } from 'vitest'
import { roadInsertion, roadOrder, routeCost } from './roadRoute'
const matrix = [
  [0, 40, 17],
  [40, 0, 42],
  [17, 28, 0],
].map((row) =>
  row.map((minutes) => ({ time: minutes * 60, distance: minutes * 1000 })),
)
describe('road time planning', () => {
  it('calculates net detour separately from time to the new job', () => {
    const result = roadInsertion([0, 1], 2, matrix)
    expect(result?.index).toBe(1)
    expect(result?.extraSeconds).toBe(5 * 60)
    expect(result?.inbound?.time).toBe(17 * 60)
    expect(result?.outbound?.time).toBe(28 * 60)
  })
  it('preserves fixed positions and optimises time, not distance', () => {
    const order = roadOrder([true, false, false], matrix)
    expect(order).toEqual([0, 2, 1])
    expect(routeCost(order, matrix).time).toBeLessThan(
      routeCost([0, 1, 2], matrix).time,
    )
  })
})
