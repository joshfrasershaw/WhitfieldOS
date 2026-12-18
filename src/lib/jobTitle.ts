/**
 * ServiceM8 job titles arrive as one packed string, e.g.
 * "7am-6pm-£199+ VAT-Gas Boiler Service" or
 * "7am-6pm-paid 199 + VAT-Diagnosis dripping prv unvented".
 * Split out the parts the dashboard can label properly; anything
 * unrecognised stays in the notes so nothing is lost.
 */
export type ParsedJobTitle = {
  /** Time window written in the title, e.g. "7am–6pm". */
  window: string | null
  /** Price written in the title, e.g. "£199 + VAT". */
  price: string | null
  paid: boolean
  /** Job type/category heading, e.g. "Gas Boiler Service". */
  category: string
  /** Remaining detail after the category, or null. */
  notes: string | null
}

const WINDOW =
  /^(\d{1,2}(?::\d{2})?\s*(?:am|pm))\s*-\s*(\d{1,2}(?::\d{2})?\s*(?:am|pm))$/i
const PRICE = /^(paid\s+)?£?\s*(\d+(?:\.\d{2})?)\s*(\+\s*VAT)?$/i

export function parseJobTitle(raw: string): ParsedJobTitle {
  const segments = raw
    .split('-')
    .map((s) => s.trim())
    .filter(Boolean)
  let window: string | null = null
  let price: string | null = null
  let paid = false

  // A leading "7am-6pm" is split across two segments by the hyphen.
  if (segments.length >= 2) {
    const joined = `${segments[0]}-${segments[1]}`
    const match = joined.match(WINDOW)
    if (match) {
      window = `${match[1].replace(/\s+/g, '')}–${match[2].replace(/\s+/g, '')}`
      segments.splice(0, 2)
    }
  }

  if (segments.length) {
    const match = segments[0].match(PRICE)
    // Only treat it as a price if it mentions VAT, a £, or "paid" —
    // a bare number could be part of the job description.
    if (match && (match[1] || match[3] || segments[0].includes('£'))) {
      paid = Boolean(match[1])
      price = `£${match[2]}${match[3] ? ' + VAT' : ''}`
      segments.shift()
    }
  }

  const [first, ...rest] = segments
  return {
    window,
    price,
    paid,
    category: first || raw.trim(),
    notes: rest.length ? rest.join(' · ') : null,
  }
}
