import { describe, expect, it } from 'vitest'
import { dispatchData, netPence } from './dispatch'

describe('dispatch billing', () => {
  const line = (n: number, price: string, quantity = '1') => ({
    uuid: '00000000-0000-0000-0000-' + String(n).padStart(12, '0'),
    price,
    quantity,
  })
  it('sums ex-tax prices and deduplicates repeated line IDs', () => {
    const a = line(1, '5980')
    expect(netPence([a, a, line(2, '5980'), line(3, '199', '3')])).toBe(1255700)
  })
  it('distinguishes unknown values from zero-priced work', () => {
    expect(netPence([])).toBeNull()
    expect(netPence([line(1, '')])).toBeNull()
    expect(netPence([line(1, '0')])).toBe(0)
  })
  it('rejects invalid ranges before attempting any provider call', async () => {
    expect(await dispatchData({}, '2026-12-01', '2027-02-01')).toMatchObject({
      ok: false,
      status: 400,
    })
    expect(await dispatchData({}, '2026-02-30', '2026-03-01')).toMatchObject({
      ok: false,
      status: 400,
    })
  })
})
