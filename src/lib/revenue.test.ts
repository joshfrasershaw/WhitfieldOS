import { describe, expect, it } from 'vitest'
import { bookedSummary, comparableDay, monday } from './dispatchData'
import type { DispatchData, Job } from './dispatchData'
import {
  futureUninvoiced,
  growthPercent,
  weeklyMetrics,
  growthGap,
} from './revenue'

const date = '2026-12-09'
const job: Job = {
  id: 'job-1',
  excluded: false,
  number: '123',
  title: 'Installation',
  status: 'Work Order',
  address: '',
  area: '',
  point: null,
  valuePence: 598000,
  completionDay: '',
  scheduledEndDay: date,
  invoiceDay: '0000-00-00',
}
const data: DispatchData = {
  checkedAt: '',
  staff: [],
  jobs: [job],
  activities: [
    {
      id: 'a',
      jobId: job.id,
      staffId: 'one',
      start: date + ' 09:00:00',
      end: date + ' 12:00:00',
    },
    {
      id: 'b',
      jobId: job.id,
      staffId: 'two',
      start: date + ' 09:00:00',
      end: date + ' 12:00:00',
    },
  ],
}
describe('revenue calculations', () => {
  it('compares the equivalent weekday and starts the week on Monday', () => {
    expect(comparableDay(date)).toBe('2025-12-10')
    expect(monday(date)).toBe('2026-12-07')
  })
  it('counts a shared job once in company revenue', () => {
    expect(bookedSummary(data, date, date).total).toBe(598000)
    expect(bookedSummary(data, date, date, 'two').total).toBe(598000)
  })
  it('does not report zero when the schedule or billing is unavailable', () => {
    expect(
      bookedSummary({ ...data, scheduleError: 'unavailable' }, date, date)
        .total,
    ).toBeNull()
    expect(bookedSummary({ ...data, jobs: [] }, date, date).total).toBeNull()
    expect(
      bookedSummary(
        { ...data, jobs: [{ ...job, valuePence: null }] },
        date,
        date,
      ).total,
    ).toBeNull()
  })
  it('does not double count invoiced work in the forecast', () => {
    expect(futureUninvoiced(data, date, date, new Set([job.id]))).toBe(0)
    expect(
      futureUninvoiced(
        { ...data, jobs: [{ ...job, invoiceDay: date }] },
        date,
        date,
        new Set(),
      ),
    ).toBe(0)
    expect(futureUninvoiced(data, date, date, new Set())).toBe(598000)
  })
  it('calculates growth targets separately from booked value', () => {
    expect(weeklyMetrics(1400000, 1900000, 3500000, 10)).toMatchObject({
      forecast: 3300000,
      target: 3850000,
      required: 550000,
      remainingRequired: 2450000,
    })
    expect(weeklyMetrics(null, 1900000, 3500000, 10).forecast).toBeNull()
    expect(growthPercent(1255700, 453500)).toBeCloseTo(176.89, 2)
    expect(growthPercent(1255700, 0)).toBeNull()
  })
})

it('does not count scheduled quotes as booked or forecast revenue', () => {
  const withQuote: DispatchData = {
    ...data,
    jobs: [{ ...job, status: 'Quote', valuePence: null }],
  }
  expect(bookedSummary(withQuote, date, date).total).toBe(0)
  expect(bookedSummary(withQuote, date, date).count).toBe(0)
  expect(futureUninvoiced(withQuote, date, date, new Set())).toBe(0)
})

it('requires only enough revenue to beat the comparable period', () => {
  expect(growthGap(1255700, 453500)).toBe(0)
  expect(growthGap(453500, 453500)).toBe(1)
  expect(growthGap(400000, 453500)).toBe(53501)
  expect(growthGap(400000, null)).toBeNull()
})
