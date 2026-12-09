// Worker-internal only. No customer data is persisted in the shared edge cache.
type Guard = { scope: string; remaining: number; cooldown: boolean }
export type GuardedEnv = {
  SERVICEM8_API_KEY?: string
  SM8_GUARD?: Guard
  SM8_FRESH?: boolean
}
const aggregates = new Map<string, { expires: number; value: unknown }>()
const states = new Map<string, { until: number; calls: number[] }>()
function state(scope: string) {
  let value = states.get(scope)
  if (!value) {
    value = { until: 0, calls: [] }
    states.set(scope, value)
  }
  return value
}
function edgeCache(): Cache | undefined {
  return typeof caches === 'undefined'
    ? undefined
    : (caches as CacheStorage & { default?: Cache }).default
}
function internalKey(scope: string, key: string) {
  return new Request(
    'https://whitfieldos-cache.invalid/v2/' +
      scope +
      '/' +
      encodeURIComponent(key),
  )
}
export async function beginProviderRequest<T extends GuardedEnv>(
  env: T,
): Promise<T> {
  if (!env.SERVICEM8_API_KEY) return env
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(env.SERVICEM8_API_KEY),
  )
  const scope = Array.from(new Uint8Array(digest), (v) =>
    v.toString(16).padStart(2, '0'),
  ).join('')
  try {
    const marker = await edgeCache()?.match(internalKey(scope, 'cooldown'))
    if (marker) {
      const until = Number(await marker.text())
      if (Number.isFinite(until))
        state(scope).until = Math.max(state(scope).until, until)
    }
  } catch {
    /* regional cache optional; local guard stays active */
  }
  return { ...env, SM8_GUARD: { scope, remaining: 43, cooldown: false } }
}
export async function guardedFetch(
  env: GuardedEnv,
  url: string,
  init: RequestInit,
): Promise<Response> {
  const guard = env.SM8_GUARD
  if (!guard) return fetch(url, init)
  const current = state(guard.scope),
    now = Date.now()
  current.calls = current.calls.filter((t) => t > now - 60000)
  if (
    guard.cooldown ||
    current.until > now ||
    current.calls.length >= 100 ||
    guard.remaining <= 0
  ) {
    return new Response(null, { status: 429 })
  }
  guard.remaining--
  current.calls.push(now)
  const response = await fetch(url, init)
  if (response.status === 429) {
    guard.cooldown = true
    const retry = response.headers.get('Retry-After')
    const seconds = retry === null ? 60 : Number(retry)
    const requested = Number.isFinite(seconds)
      ? seconds * 1000
      : Date.parse(retry || '') - Date.now()
    const duration = Math.max(
      65000,
      Number.isFinite(requested) ? requested : 65000,
    )
    current.until = Date.now() + duration
    try {
      await edgeCache()?.put(
        internalKey(guard.scope, 'cooldown'),
        new Response(String(current.until), {
          headers: {
            'Cache-Control': 'public, max-age=' + Math.ceil(duration / 1000),
          },
        }),
      )
    } catch {
      /* no retry storm if cache is unavailable */
    }
  }
  return response
}
// Only use with aggregate, non-identifying financial metrics, never raw API bodies.
export async function readAggregate<T>(
  env: GuardedEnv,
  key: string,
): Promise<T | null> {
  if (!env.SM8_GUARD) return null
  const id = env.SM8_GUARD.scope + '/' + key
  const local = aggregates.get(id)
  if (local && local.expires > Date.now()) return local.value as T
  if (local) aggregates.delete(id)
  try {
    const hit = await edgeCache()?.match(
      internalKey(env.SM8_GUARD.scope, 'aggregate/' + key),
    )
    return hit ? ((await hit.json()) as T) : null
  } catch {
    return null
  }
}
export async function storeAggregate(
  env: GuardedEnv,
  key: string,
  value: unknown,
  ttl = 300,
) {
  if (!env.SM8_GUARD) return
  if (aggregates.size >= 100) {
    const first = aggregates.keys().next().value
    if (first) aggregates.delete(first)
  }
  aggregates.set(env.SM8_GUARD.scope + '/' + key, {
    expires: Date.now() + ttl * 1000,
    value,
  })
  try {
    await edgeCache()?.put(
      internalKey(env.SM8_GUARD.scope, 'aggregate/' + key),
      Response.json(value, {
        headers: { 'Cache-Control': 'public, max-age=' + ttl },
      }),
    )
  } catch {
    /* valid data still returned */
  }
}
