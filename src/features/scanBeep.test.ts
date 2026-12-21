import { describe, expect, it } from 'vitest'
import { makeScanBeepWav } from './scanBeep'

describe('stocktake confirmation chirp', () => {
  it('produces a short, loud, valid mono PCM WAV', () => {
    const bytes = makeScanBeepWav()
    const view = new DataView(bytes)
    const text = (offset: number) =>
      String.fromCharCode(...new Uint8Array(bytes, offset, 4))
    expect(text(0)).toBe('RIFF')
    expect(text(8)).toBe('WAVE')
    expect(text(36)).toBe('data')
    expect(view.getUint32(4, true)).toBe(bytes.byteLength - 8)
    expect(view.getUint16(20, true)).toBe(1)
    expect(view.getUint16(22, true)).toBe(1)
    expect(view.getUint16(34, true)).toBe(16)
    expect(view.getUint32(40, true)).toBe(bytes.byteLength - 44)
    const samples = new Int16Array(bytes, 44)
    expect(samples.length / view.getUint32(24, true)).toBeCloseTo(0.105, 3)
    expect(Math.max(...samples)).toBeGreaterThan(26000)
    // The audible tone is a steady, short scanner beep rather than a chirp.
    let cycles = 0
    for (let i = 1; i < samples.length; i++)
      if (samples[i - 1] < 0 && samples[i] >= 0) cycles++
    expect(
      cycles / (samples.length / view.getUint32(24, true)),
    ).toBeGreaterThan(2550)
    expect(cycles / (samples.length / view.getUint32(24, true))).toBeLessThan(
      2650,
    )
    expect(samples[0]).toBe(0)
    expect(Math.abs(samples.at(-1)!)).toBeLessThan(100)
  })
})
