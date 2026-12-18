import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  compare,
  createServiceAccountJwt,
  googleReporting,
  reportingRanges,
  resetGoogleCachesForTests,
} from './google'
import type { GoogleEnv } from './google'

let privateKeyPem = ''

beforeAll(async () => {
  const pair = await crypto.subtle.generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['sign', 'verify'],
  )
  const der = new Uint8Array(
    await crypto.subtle.exportKey('pkcs8', pair.privateKey),
  )
  let binary = ''
  for (const b of der) binary += String.fromCharCode(b)
  const base64 = btoa(binary).replace(/(.{64})/g, '$1\n')
  privateKeyPem = `-----BEGIN PRIVATE KEY-----\n${base64}\n-----END PRIVATE KEY-----\n`
})

beforeEach(() => resetGoogleCachesForTests())

const env = (): GoogleEnv => ({
  GOOGLE_SERVICE_ACCOUNT_EMAIL:
    'reporting@example-project.iam.gserviceaccount.com',
  GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY: privateKeyPem,
  GOOGLE_SEARCH_CONSOLE_SITE: 'sc-domain:whitfieldplumbing.co.uk',
  GA4_PROPERTY_ID: '123456789',
})

const NOW = new Date('2026-12-18T12:00:00Z')

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

/** Mock Google: token exchange + GSC + GA4, routed by URL/body. */
function mockGoogle(
  overrides: {
    gscStatus?: number
    ga4TotalsStatus?: number
    conversionsFail?: boolean
  } = {},
) {
  const calls: Array<{ url: string; body: string }> = []
  const fetchFn = vi.fn(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      const body =
        typeof init?.body === 'string'
          ? init.body
          : init?.body instanceof URLSearchParams
            ? init.body.toString()
            : ''
      calls.push({ url, body })
      if (url === 'https://oauth2.googleapis.com/token') {
        const params = new URLSearchParams(body)
        expect(params.get('grant_type')).toBe(
          'urn:ietf:params:oauth:grant-type:jwt-bearer',
        )
        expect(params.get('assertion')?.split('.')).toHaveLength(3)
        return jsonResponse({ access_token: 'test-token', expires_in: 3600 })
      }
      if (url.includes('webmasters')) {
        expect(url).toContain(
          encodeURIComponent('sc-domain:whitfieldplumbing.co.uk'),
        )
        if (overrides.gscStatus)
          return jsonResponse({ error: {} }, overrides.gscStatus)
        const parsed = JSON.parse(body) as {
          dimensions?: string[]
          startDate: string
        }
        if (parsed.dimensions?.[0] === 'query')
          return jsonResponse({
            rows: [
              {
                keys: ['plumber shrewsbury'],
                clicks: 40,
                impressions: 800,
                ctr: 0.05,
                position: 3.2,
              },
            ],
          })
        if (parsed.dimensions?.[0] === 'page')
          return jsonResponse({
            rows: [
              {
                keys: ['https://www.whitfieldplumbing.co.uk/'],
                clicks: 60,
                impressions: 900,
                ctr: 0.066,
                position: 2.8,
              },
            ],
          })
        // Totals: current window starts 2026-11-18, prior 2026-10-21.
        const current = parsed.startDate === '2026-11-18'
        return jsonResponse({
          rows: [
            current
              ? { clicks: 120, impressions: 3000, ctr: 0.04, position: 4.5 }
              : { clicks: 100, impressions: 2500, ctr: 0.04, position: 5.0 },
          ],
        })
      }
      if (url.includes('analyticsdata')) {
        expect(url).toContain('/properties/123456789:runReport')
        const parsed = JSON.parse(body) as {
          dimensions?: Array<{ name: string }>
          metrics: Array<{ name: string }>
          dateRanges: Array<{ startDate: string }>
        }
        if (parsed.dimensions?.[0]?.name === 'sessionDefaultChannelGroup')
          return jsonResponse({
            rows: [
              {
                dimensionValues: [{ value: 'Organic Search' }],
                metricValues: [{ value: '500' }],
              },
              {
                dimensionValues: [{ value: 'Direct' }],
                metricValues: [{ value: '120' }],
              },
            ],
          })
        if (parsed.dimensions?.[0]?.name === 'pagePath')
          return jsonResponse({
            rows: [
              {
                dimensionValues: [{ value: '/' }],
                metricValues: [{ value: '700' }, { value: '550' }],
              },
            ],
          })
        if (overrides.ga4TotalsStatus)
          return jsonResponse({ error: {} }, overrides.ga4TotalsStatus)
        if (
          overrides.conversionsFail &&
          parsed.metrics.some((m) => m.name === 'conversions')
        )
          return jsonResponse({ error: {} }, 400)
        const current = parsed.dateRanges[0].startDate === '2026-11-20'
        return jsonResponse({
          rows: [
            {
              metricValues: (current
                ? ['800', '650', '24']
                : ['640', '520', '16']
              ).map((value) => ({ value })),
            },
          ],
        })
      }
      throw new Error('Unexpected URL ' + url)
    },
  )
  return { fetchFn: fetchFn as unknown as typeof fetch, calls }
}

describe('reporting ranges and comparison', () => {
  it('builds 28-day windows with the Search Console lag', () => {
    const { range, priorRange } = reportingRanges(NOW, 3)
    expect(range).toEqual({ startDate: '2026-11-18', endDate: '2026-12-15' })
    expect(priorRange).toEqual({
      startDate: '2026-10-21',
      endDate: '2026-11-17',
    })
  })

  it('calculates change and handles a zero prior period', () => {
    expect(compare(120, 100).changePercent).toBeCloseTo(20)
    expect(compare(50, 0).changePercent).toBeNull()
  })
})

describe('service-account JWT', () => {
  it('signs a JWT with read-only scopes and accepts \\n-escaped keys', async () => {
    const escaped = privateKeyPem.replace(/\n/g, '\\n')
    const jwt = await createServiceAccountJwt(
      'reporting@example-project.iam.gserviceaccount.com',
      escaped,
      NOW,
    )
    const [header, claims] = jwt
      .split('.')
      .slice(0, 2)
      .map(
        (part) =>
          JSON.parse(
            atob(part.replace(/-/g, '+').replace(/_/g, '/')),
          ) as Record<string, unknown>,
      )
    expect(header).toEqual({ alg: 'RS256', typ: 'JWT' })
    expect(claims.iss).toBe('reporting@example-project.iam.gserviceaccount.com')
    expect(claims.scope).toContain('webmasters.readonly')
    expect(claims.scope).toContain('analytics.readonly')
    expect(claims.aud).toBe('https://oauth2.googleapis.com/token')
  })
})

describe('googleReporting', () => {
  it('reports not configured without credentials and makes no calls', async () => {
    const fetchFn = vi.fn()
    const data = await googleReporting(
      {},
      fetchFn as unknown as typeof fetch,
      NOW,
    )
    expect(data.searchConsole).toEqual({ configured: false })
    expect(data.analytics).toEqual({ configured: false })
    expect(fetchFn).not.toHaveBeenCalled()
  })

  it('parses Search Console and GA4 with prior-period changes', async () => {
    const { fetchFn, calls } = mockGoogle()
    const data = await googleReporting(env(), fetchFn, NOW)
    expect(data.searchConsole.configured).toBe(true)
    expect(data.searchConsole.clicks).toEqual({
      value: 120,
      prior: 100,
      changePercent: 20,
    })
    expect(data.searchConsole.position?.changePercent).toBeCloseTo(-10)
    expect(data.searchConsole.topQueries?.[0].query).toBe('plumber shrewsbury')
    expect(data.searchConsole.range).toEqual({
      startDate: '2026-11-18',
      endDate: '2026-12-15',
    })
    expect(data.analytics.sessions).toEqual({
      value: 800,
      prior: 640,
      changePercent: 25,
    })
    expect(data.analytics.conversions?.value).toBe(24)
    expect(data.analytics.channels?.[0]).toEqual({
      channel: 'Organic Search',
      sessions: 500,
    })
    // One token exchange shared by both sources.
    expect(
      calls.filter((c) => c.url === 'https://oauth2.googleapis.com/token'),
    ).toHaveLength(1)
    // Second call within the hour is served from cache.
    const again = await googleReporting(env(), fetchFn, NOW)
    expect(again).toBe(data)
  })

  it('falls back to keyEvents when conversions is rejected', async () => {
    const { fetchFn } = mockGoogle({ conversionsFail: true })
    const data = await googleReporting(env(), fetchFn, NOW)
    expect(data.analytics.conversionMetric).toBe('keyEvents')
    expect(data.analytics.conversions?.value).toBe(24)
  })

  it('isolates a Search Console failure from GA4', async () => {
    const { fetchFn } = mockGoogle({ gscStatus: 403 })
    const data = await googleReporting(env(), fetchFn, NOW)
    expect(data.searchConsole.configured).toBe(true)
    expect(data.searchConsole.error).toContain('403')
    expect(data.analytics.sessions?.value).toBe(800)
    expect(JSON.stringify(data)).not.toContain('test-token')
    expect(JSON.stringify(data)).not.toContain('PRIVATE KEY')
  })

  it('rejects a G- measurement ID as the GA4 property ID', async () => {
    const { fetchFn } = mockGoogle()
    const data = await googleReporting(
      { ...env(), GA4_PROPERTY_ID: 'G-ABC123' },
      fetchFn,
      NOW,
    )
    expect(data.analytics.error).toContain('numeric property ID')
    expect(data.searchConsole.clicks?.value).toBe(120)
  })
})
