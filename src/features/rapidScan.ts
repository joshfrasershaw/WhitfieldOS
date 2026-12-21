/** Hold a decoded label until a different label is read or the view stays clear.
 * A missed frame alone must never count the same item twice.
 */
export type RapidScanGate = {
  held: string | null
  clearSince: number | null
}

export const newRapidScanGate = (): RapidScanGate => ({
  held: null,
  clearSince: null,
})

export function observeRapidBarcode(
  gate: RapidScanGate,
  value: string | null,
  now: number,
): boolean {
  const code = value?.trim().toUpperCase()
  if (!code) {
    if (gate.held !== null) {
      gate.clearSince ??= now
      if (now - gate.clearSince >= 750) gate.held = null
    }
    return false
  }
  gate.clearSince = null
  if (gate.held === code) return false
  gate.held = code
  return true
}
