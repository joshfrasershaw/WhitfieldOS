import { describe, expect, it } from 'vitest'
import { parseJobTitle } from './jobTitle'

describe('parseJobTitle', () => {
  it('splits window, price and category', () => {
    expect(parseJobTitle('7am-6pm-£199+ VAT-Gas Boiler Service')).toEqual({
      window: '7am–6pm',
      price: '£199 + VAT',
      paid: false,
      category: 'Gas Boiler Service',
      notes: null,
    })
  })

  it('keeps detail after the category as notes', () => {
    const parsed = parseJobTitle(
      '7am-6pm-paid 199 + VAT-Diagnosis dripping prv unvented',
    )
    expect(parsed.paid).toBe(true)
    expect(parsed.price).toBe('£199 + VAT')
    expect(parsed.category).toBe('Diagnosis dripping prv unvented')
  })

  it('leaves plain titles untouched', () => {
    expect(parseJobTitle('Boiler service')).toEqual({
      window: null,
      price: null,
      paid: false,
      category: 'Boiler service',
      notes: null,
    })
  })

  it('does not treat a bare number as a price', () => {
    const parsed = parseJobTitle('2 cold rads-6 rad system')
    expect(parsed.price).toBeNull()
    expect(parsed.category).toBe('2 cold rads')
    expect(parsed.notes).toBe('6 rad system')
  })
})
