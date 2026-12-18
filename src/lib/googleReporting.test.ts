import { describe, expect, it } from 'vitest'
import {
  changeLabel,
  formatNumber,
  formatPercent,
  pageLabel,
  rangeLabel,
} from './googleReporting'

describe('google reporting formatting', () => {
  it('formats numbers and percents for en-GB', () => {
    expect(formatNumber(10159)).toBe('10,159')
    expect(formatPercent(0.0412)).toBe('4.1%')
  })

  it('labels change direction, flipping good/bad for position', () => {
    const up = { value: 120, prior: 100, changePercent: 20 }
    expect(changeLabel(up)).toEqual({
      text: '▲ 20% vs prior 28 days',
      tone: 'good',
    })
    const positionImproved = { value: 4.5, prior: 5, changePercent: -10 }
    expect(changeLabel(positionImproved, true).tone).toBe('good')
    expect(changeLabel(positionImproved).tone).toBe('bad')
    expect(changeLabel({ value: 5, prior: 0, changePercent: null }).tone).toBe(
      'flat',
    )
    expect(changeLabel(undefined).text).toBe('No prior-period data')
  })

  it('labels ranges and pages', () => {
    expect(rangeLabel({ startDate: '2026-11-18', endDate: '2026-12-15' })).toBe(
      '18 Nov – 15 Dec',
    )
    expect(pageLabel('https://www.whitfieldplumbing.co.uk/')).toBe('Homepage')
    expect(pageLabel('https://www.whitfieldplumbing.co.uk/boilers/')).toBe(
      '/boilers/',
    )
    expect(pageLabel('/')).toBe('Homepage')
  })
})
