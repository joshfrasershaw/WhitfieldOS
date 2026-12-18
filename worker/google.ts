/**
 * Google reporting (Search Console + GA4), read-only.
 *
 * Auth is a Google Cloud service account: the Worker mints a short-lived
 * OAuth2 access token from a signed JWT (RS256 via WebCrypto). No user
 * OAuth, no refresh tokens, no write scopes. Credentials live only in
 * Worker secrets — never in code, never sent to the browser.
 *
 * The caller (worker/index.ts) must verify staff Cloudflare Access
 * identity BEFORE calling googleReporting(), exactly as for ServiceM8.
 */

export interface GoogleEnv {
  GOOGLE_SERVICE_ACCOUNT_EMAIL?: string
  /** PEM private key; literal "\n" escapes are accepted. Secret. */
  GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY?: string
  /** e.g. "sc-domain:whitfieldplumbing.co.uk" or "https://www.whitfieldplumbing.co.uk/" */
  GOOGLE_SEARCH_CONSOLE_SITE?: string
  /** Numeric GA4 property ID, e.g. "123456789" (not the G- measurement ID). */
  GA4_PROPERTY_ID?: string
}

export interface MetricComparison {
  value: number
  prior: number
  /** Percent change vs prior period; null when prior is 0. */
  changePercent: number | null
}

export interface DateRange {
  startDate: string
  endDate: string
}

export interface SearchConsoleReport {
  configured: boolean
  error?: string
  site?: string
  range?: DateRange
  priorRange?: DateRange
  clicks?: MetricComparison
  impressions?: MetricComparison
  ctr?: MetricComparison
  position?: MetricComparison
  topQueries?: Array<{
    query: string
    clicks: number
    impressions: number
    ctr: number
    position: number
  }>
  topPages?: Array<{
    page: string
    clicks: number
    impressions: number
    ctr: number
    position: number
  }>
}

export interface AnalyticsReport {
  configured: boolean
  error?: string
  range?: DateRange
  priorRange?: DateRange
  sessions?: MetricComparison
  totalUsers?: MetricComparison
  /** GA4 conversions, or key events where the property uses those. */
  conversions?: MetricComparison
  conversionMetric?: 'conversions' | 'keyEvents'
  channels?: Array<{ channel: string; sessions: number }>
  topPages?: Array<{ page: string; views: number; sessions: number }>
}

export interface GoogleReporting {
  generatedAt: string
  searchConsole: SearchConsoleReport
  analytics: AnalyticsReport
}

const SCOPES = [
  'https://www.googleapis.com/auth/webmasters.readonly',
  'https://www.googleapis.com/auth/analytics.readonly',
].join(' ')

const TOKEN_URL = 'https://oauth2.googleapis.com/token'

type FetchFn = typeof fetch

class GoogleApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
  }
}

/* ------------------------------------------------------------------ */
/* Dates (Europe/London)                                               */
/* ------------------------------------------------------------------ */

function londonToday(now: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/London',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

function shiftDate(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/** 28-day window ending `lagDays` before today, plus the prior 28 days. */
export function reportingRanges(now: Date, lagDays: number) {
  const endDate = shiftDate(londonToday(now), -lagDays)
  const startDate = shiftDate(endDate, -27)
  const priorEnd = shiftDate(startDate, -1)
  const priorStart = shiftDate(priorEnd, -27)
  return {
    range: { startDate, endDate } as DateRange,
    priorRange: { startDate: priorStart, endDate: priorEnd } as DateRange,
  }
}

export function compare(value: number, prior: number): MetricComparison {
  return {
    value,
    prior,
    changePercent:
      prior === 0 ? null : ((value - prior) / Math.abs(prior)) * 100,
  }
}

/* ------------------------------------------------------------------ */
/* Service-account JWT -> access token                                 */
/* ------------------------------------------------------------------ */

function base64Url(bytes: Uint8Array): string {
  let binary = ''
  for (const b of bytes) binary += String.fromCharCode(b)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function pemToDer(pem: string): Uint8Array {
  const body = pem
    .replace(/\\n/g, '\n')
    .replace(/-----BEGIN [^-]+-----/g, '')
    .replace(/-----END [^-]+-----/g, '')
    .replace(/\s+/g, '')
  const binary = atob(body)
  const der = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) der[i] = binary.charCodeAt(i)
  return der
}

export async function createServiceAccountJwt(
  email: string,
  privateKeyPem: string,
  now: Date,
): Promise<string> {
  const iat = Math.floor(now.getTime() / 1000)
  const header = { alg: 'RS256', typ: 'JWT' }
  const claims = {
    iss: email,
    scope: SCOPES,
    aud: TOKEN_URL,
    iat,
    exp: iat + 3600,
  }
  const encoder = new TextEncoder()
  const unsigned =
    base64Url(encoder.encode(JSON.stringify(header))) +
    '.' +
    base64Url(encoder.encode(JSON.stringify(claims)))
  const key = await crypto.subtle.importKey(
    'pkcs8',
    pemToDer(privateKeyPem) as BufferSource,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const signature = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    key,
    encoder.encode(unsigned) as BufferSource,
  )
  return unsigned + '.' + base64Url(new Uint8Array(signature))
}

let tokenCache: { email: string; token: string; expiresAt: number } | null =
  null

export function resetGoogleCachesForTests() {
  tokenCache = null
  reportCache = null
}

async function accessToken(
  env: GoogleEnv,
  fetchFn: FetchFn,
  now: Date,
): Promise<string> {
  const email = env.GOOGLE_SERVICE_ACCOUNT_EMAIL!
  if (
    tokenCache &&
    tokenCache.email === email &&
    tokenCache.expiresAt > now.getTime() + 60_000
  )
    return tokenCache.token
  const jwt = await createServiceAccountJwt(
    email,
    env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY!,
    now,
  )
  const response = await fetchFn(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt,
    }),
    signal: AbortSignal.timeout(15000),
  })
  if (!response.ok)
    throw new GoogleApiError(
      response.status,
      'Google sign-in was rejected. Check the service account email and private key secrets.',
    )
  const data = (await response.json()) as {
    access_token?: string
    expires_in?: number
  }
  if (!data.access_token)
    throw new GoogleApiError(502, 'Google sign-in returned no access token.')
  tokenCache = {
    email,
    token: data.access_token,
    expiresAt: now.getTime() + (data.expires_in ?? 3600) * 1000,
  }
  return data.access_token
}

async function googlePost<T>(
  fetchFn: FetchFn,
  token: string,
  url: string,
  body: unknown,
): Promise<T> {
  const response = await fetchFn(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
  })
  if (!response.ok) {
    // Sanitised: status only, never upstream bodies (may echo identifiers).
    throw new GoogleApiError(
      response.status,
      response.status === 403
        ? 'Google refused access (403). Check the service account has been added to this property and the API is enabled.'
        : response.status === 404
          ? 'Google could not find this property (404). Check the site / property ID setting.'
          : `Google reporting request failed (${response.status}).`,
    )
  }
  return (await response.json()) as T
}

/* ------------------------------------------------------------------ */
/* Search Console                                                      */
/* ------------------------------------------------------------------ */

interface GscRow {
  keys?: string[]
  clicks?: number
  impressions?: number
  ctr?: number
  position?: number
}

async function searchConsoleReport(
  env: GoogleEnv,
  fetchFn: FetchFn,
  now: Date,
  token: () => Promise<string>,
): Promise<SearchConsoleReport> {
  const site = env.GOOGLE_SEARCH_CONSOLE_SITE?.trim()
  if (!site) return { configured: false }
  // Search Console data lags ~2-3 days; end the window 3 days ago.
  const { range, priorRange } = reportingRanges(now, 3)
  const url = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(site)}/searchAnalytics/query`
  const auth = await token()
  const query = (body: Record<string, unknown>) =>
    googlePost<{ rows?: GscRow[] }>(fetchFn, auth, url, body)
  const [current, prior, queries, pages] = await Promise.all([
    query({ ...range, type: 'web' }),
    query({ ...priorRange, type: 'web' }),
    query({ ...range, type: 'web', dimensions: ['query'], rowLimit: 5 }),
    query({ ...range, type: 'web', dimensions: ['page'], rowLimit: 5 }),
  ])
  const totals = (rows?: GscRow[]) => ({
    clicks: rows?.[0]?.clicks ?? 0,
    impressions: rows?.[0]?.impressions ?? 0,
    ctr: rows?.[0]?.ctr ?? 0,
    position: rows?.[0]?.position ?? 0,
  })
  const c = totals(current.rows)
  const p = totals(prior.rows)
  const dimensionRows = (rows?: GscRow[]) =>
    (rows ?? []).map((r) => ({
      name: r.keys?.[0] ?? '',
      clicks: r.clicks ?? 0,
      impressions: r.impressions ?? 0,
      ctr: r.ctr ?? 0,
      position: r.position ?? 0,
    }))
  return {
    configured: true,
    site,
    range,
    priorRange,
    clicks: compare(c.clicks, p.clicks),
    impressions: compare(c.impressions, p.impressions),
    ctr: compare(c.ctr, p.ctr),
    position: compare(c.position, p.position),
    topQueries: dimensionRows(queries.rows).map((r) => ({
      query: r.name,
      clicks: r.clicks,
      impressions: r.impressions,
      ctr: r.ctr,
      position: r.position,
    })),
    topPages: dimensionRows(pages.rows).map((r) => ({
      page: r.name,
      clicks: r.clicks,
      impressions: r.impressions,
      ctr: r.ctr,
      position: r.position,
    })),
  }
}

/* ------------------------------------------------------------------ */
/* GA4                                                                 */
/* ------------------------------------------------------------------ */

interface Ga4Report {
  rows?: Array<{
    dimensionValues?: Array<{ value?: string }>
    metricValues?: Array<{ value?: string }>
  }>
}

async function analyticsReport(
  env: GoogleEnv,
  fetchFn: FetchFn,
  now: Date,
  token: () => Promise<string>,
): Promise<AnalyticsReport> {
  const propertyId = env.GA4_PROPERTY_ID?.trim().replace(/^properties\//, '')
  if (!propertyId) return { configured: false }
  if (!/^\d+$/.test(propertyId))
    return {
      configured: true,
      error:
        'GA4_PROPERTY_ID must be the numeric property ID (Admin → Property settings), not the G- measurement ID.',
    }
  // GA4 data is usually complete up to yesterday.
  const { range, priorRange } = reportingRanges(now, 1)
  const url = `https://analyticsdata.googleapis.com/v1beta/properties/${propertyId}:runReport`
  const auth = await token()
  const run = (body: Record<string, unknown>) =>
    googlePost<Ga4Report>(fetchFn, auth, url, body)
  const totalsFor = (r: DateRange, conversionMetric: string) =>
    run({
      dateRanges: [r],
      metrics: [
        { name: 'sessions' },
        { name: 'totalUsers' },
        { name: conversionMetric },
      ],
    })
  const metricValues = (report: Ga4Report) =>
    (report.rows?.[0]?.metricValues ?? []).map((m) => Number(m.value ?? 0))

  let conversionMetric: 'conversions' | 'keyEvents' = 'conversions'
  let current: Ga4Report
  let prior: Ga4Report
  try {
    ;[current, prior] = await Promise.all([
      totalsFor(range, conversionMetric),
      totalsFor(priorRange, conversionMetric),
    ])
  } catch (error) {
    // Newer GA4 properties renamed conversions to key events; retry once.
    if (!(error instanceof GoogleApiError) || error.status !== 400) throw error
    conversionMetric = 'keyEvents'
    ;[current, prior] = await Promise.all([
      totalsFor(range, conversionMetric),
      totalsFor(priorRange, conversionMetric),
    ])
  }
  const [channels, pages] = await Promise.all([
    run({
      dateRanges: [range],
      dimensions: [{ name: 'sessionDefaultChannelGroup' }],
      metrics: [{ name: 'sessions' }],
      orderBys: [{ metric: { metricName: 'sessions' }, desc: true }],
      limit: 6,
    }),
    run({
      dateRanges: [range],
      dimensions: [{ name: 'pagePath' }],
      metrics: [{ name: 'screenPageViews' }, { name: 'sessions' }],
      orderBys: [{ metric: { metricName: 'screenPageViews' }, desc: true }],
      limit: 5,
    }),
  ])
  const c = metricValues(current)
  const p = metricValues(prior)
  return {
    configured: true,
    range,
    priorRange,
    sessions: compare(c[0] ?? 0, p[0] ?? 0),
    totalUsers: compare(c[1] ?? 0, p[1] ?? 0),
    conversions: compare(c[2] ?? 0, p[2] ?? 0),
    conversionMetric,
    channels: (channels.rows ?? []).map((r) => ({
      channel: r.dimensionValues?.[0]?.value ?? 'Unknown',
      sessions: Number(r.metricValues?.[0]?.value ?? 0),
    })),
    topPages: (pages.rows ?? []).map((r) => ({
      page: r.dimensionValues?.[0]?.value ?? '',
      views: Number(r.metricValues?.[0]?.value ?? 0),
      sessions: Number(r.metricValues?.[1]?.value ?? 0),
    })),
  }
}

/* ------------------------------------------------------------------ */
/* Combined report with a short in-isolate cache                       */
/* ------------------------------------------------------------------ */

let reportCache: { key: string; at: number; data: GoogleReporting } | null =
  null
const REPORT_CACHE_MS = 60 * 60 * 1000

export async function googleReporting(
  env: GoogleEnv,
  fetchFn: FetchFn = fetch,
  now: Date = new Date(),
): Promise<GoogleReporting> {
  const hasCredentials = Boolean(
    env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim() &&
    env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY?.trim(),
  )
  if (!hasCredentials) {
    return {
      generatedAt: now.toISOString(),
      searchConsole: { configured: false },
      analytics: { configured: false },
    }
  }
  const cacheKey = [
    env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
    env.GOOGLE_SEARCH_CONSOLE_SITE ?? '',
    env.GA4_PROPERTY_ID ?? '',
    londonToday(now),
  ].join('|')
  if (
    reportCache &&
    reportCache.key === cacheKey &&
    now.getTime() - reportCache.at < REPORT_CACHE_MS
  )
    return reportCache.data

  // Lazily mint one token shared by both sources.
  let tokenPromise: Promise<string> | null = null
  const token = () => (tokenPromise ??= accessToken(env, fetchFn, now))

  const settle = async <T extends { configured: boolean }>(
    work: () => Promise<T>,
    fallback: T,
  ): Promise<T> => {
    try {
      return await work()
    } catch (error) {
      return {
        ...fallback,
        configured: true,
        error:
          error instanceof Error
            ? error.message
            : 'Google reporting request failed.',
      }
    }
  }

  const [searchConsole, analytics] = await Promise.all([
    settle(() => searchConsoleReport(env, fetchFn, now, token), {
      configured: false,
    } as SearchConsoleReport),
    settle(() => analyticsReport(env, fetchFn, now, token), {
      configured: false,
    } as AnalyticsReport),
  ])
  const data: GoogleReporting = {
    generatedAt: now.toISOString(),
    searchConsole,
    analytics,
  }
  // Only cache when at least one source actually returned data, so a
  // transient failure doesn't stick for an hour.
  if (
    (searchConsole.configured && !searchConsole.error) ||
    (analytics.configured && !analytics.error)
  )
    reportCache = { key: cacheKey, at: now.getTime(), data }
  return data
}
