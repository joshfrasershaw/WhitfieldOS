import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  beginProviderRequest,
  guardedFetch,
  readAggregate,
  storeAggregate,
} from './providerGuard'

afterEach(() => vi.unstubAllGlobals())
describe('ServiceM8 guard', () => {
  it('stops actual provider calls following an HTTP 429, including the next request', async () => {
    const fetcher = vi.fn(
      async () =>
        new Response(null, { status: 429, headers: { 'Retry-After': '60' } }),
    )
    vi.stubGlobal('fetch', fetcher)
    const env = await beginProviderRequest({
      SERVICEM8_API_KEY: 'test-rate-limit',
    })
    expect(
      (await guardedFetch(env, 'https://example.invalid', {})).status,
    ).toBe(429)
    expect(
      (await guardedFetch(env, 'https://example.invalid', {})).status,
    ).toBe(429)
    const next = await beginProviderRequest({
      SERVICEM8_API_KEY: 'test-rate-limit',
    })
    expect(
      (await guardedFetch(next, 'https://example.invalid', {})).status,
    ).toBe(429)
    expect(fetcher).toHaveBeenCalledTimes(1)
  })
  it('keeps complete aggregates account-scoped', async () => {
    const a = await beginProviderRequest({
      SERVICEM8_API_KEY: 'test-account-a',
    })
    const b = await beginProviderRequest({
      SERVICEM8_API_KEY: 'test-account-b',
    })
    await storeAggregate(a, 'month', { revenue: 100 })
    expect(await readAggregate(a, 'month')).toEqual({ revenue: 100 })
    expect(await readAggregate(b, 'month')).toBeNull()
  })
})
