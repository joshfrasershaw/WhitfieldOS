import { describe, expect, it } from 'vitest'
import {
  comparisonPeriods,
  metricChange,
  periodMetrics,
  previousCalendarDate,
} from './periodComparison'

describe('like-for-like trading comparisons', () => {
  it('aligns days and weeks by weekday and months and years by calendar date', () => {
    const [day, week, month, year] = comparisonPeriods('2026-12-09')
    expect(day.prior).toEqual({ start: '2025-12-10', end: '2025-12-10' })
    expect(week.prior).toEqual({ start: '2025-12-08', end: '2025-12-10' })
    expect(month.prior).toEqual({ start: '2025-12-01', end: '2025-12-09' })
    expect(year.prior).toEqual({ start: '2025-01-01', end: '2025-12-09' })
    expect(previousCalendarDate('2024-02-29')).toBe('2023-02-28')
  })
  it('uses the same deduplicated population for billing, jobs and AJV', () => {
    const rows = Array.from({ length: 64 }, (_, i) => ({
      id: String(i),
      day: '2026-12-09',
      valuePence: i === 0 ? 652000 : 0,
    }))
    expect(
      periodMetrics([...rows, rows[0]], {
        start: '2026-12-09',
        end: '2026-12-09',
      }),
    ).toEqual({ revenue: 652000, jobs: 64, ajv: 10188 })
  })
  it('does not present missing data or zero denominators as revenue growth', () => {
    const range = { start: '2026-12-09', end: '2026-12-09' }
    expect(periodMetrics(null, range)).toEqual({
      revenue: null,
      jobs: null,
      ajv: null,
    })
    expect(
      periodMetrics([{ id: 'a', day: range.start, valuePence: null }], range),
    ).toEqual({ revenue: null, jobs: 1, ajv: null })
    expect(periodMetrics([], range)).toEqual({ revenue: 0, jobs: 0, ajv: null })
    expect(metricChange(100, 0)).toEqual({ absolute: 100, percent: null })
    expect(metricChange(120, 100).percent).toBeCloseTo(20)
  })
})
