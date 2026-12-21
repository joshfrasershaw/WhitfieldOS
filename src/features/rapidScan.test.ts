import { describe, expect, it } from 'vitest'
import { newRapidScanGate, observeRapidBarcode } from './rapidScan'

describe('continuous stocktake barcode guard', () => {
  it('accepts a barcode once, even when held in view or briefly lost', () => {
    const gate = newRapidScanGate()
    expect(observeRapidBarcode(gate, ' A123 ', 0)).toBe(true)
    expect(observeRapidBarcode(gate, 'a123', 220)).toBe(false)
    expect(observeRapidBarcode(gate, null, 440)).toBe(false)
    expect(observeRapidBarcode(gate, 'A123', 660)).toBe(false)
    expect(observeRapidBarcode(gate, 'A123', 2000)).toBe(false)
  })

  it('accepts a different barcode immediately', () => {
    const gate = newRapidScanGate()
    expect(observeRapidBarcode(gate, 'A', 0)).toBe(true)
    expect(observeRapidBarcode(gate, 'B', 220)).toBe(true)
    expect(observeRapidBarcode(gate, 'B', 440)).toBe(false)
    expect(observeRapidBarcode(gate, 'A', 660)).toBe(true)
  })

  it('rearms an identical barcode only after a sustained clear view', () => {
    const gate = newRapidScanGate()
    expect(observeRapidBarcode(gate, 'A', 0)).toBe(true)
    expect(observeRapidBarcode(gate, null, 220)).toBe(false)
    expect(observeRapidBarcode(gate, null, 960)).toBe(false)
    expect(observeRapidBarcode(gate, 'A', 970)).toBe(false)
    expect(observeRapidBarcode(gate, null, 1100)).toBe(false)
    expect(observeRapidBarcode(gate, null, 1850)).toBe(false)
    expect(observeRapidBarcode(gate, 'A', 1851)).toBe(true)
  })
})
