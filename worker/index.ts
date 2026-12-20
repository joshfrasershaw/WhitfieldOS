/** Cloudflare Worker server runtime. Never import this into browser code. */
import {
  beginProviderRequest,
  readAggregate,
  storeAggregate,
} from './providerGuard'
import { accessConfigured, verifyStaffAccess } from './access'
import {
  mobileRecords,
  updateMobileRecord,
  mobilePhoto,
  customerPassport,
  passportDocument,
} from './mobileRecords'
import { readHeating, saveHeating, validHeatingId } from './heatingRecords'
import type { HeatingDb } from './heatingRecords'
import { roadRouting } from './roadRouting'
import {
  dispatchData,
  dispatchJobs,
  dispatchStaff,
  invoiceIndex,
  invoiceBilling,
  dashboardCounts,
  revenueComparison,
} from './dispatch'
import type { AccessEnv } from './access'
import { googleReporting } from './google'
import type { GoogleEnv } from './google'
import {
  searchServiceM8Customers,
  serviceM8Connection,
  serviceM8Audit,
} from './servicem8'

export interface WorkerEnv extends AccessEnv, GoogleEnv {
  ASSETS: { fetch(request: Request): Promise<Response> }
  /** Secret: Cloudflare runtime only, NEVER a VITE_ variable. */
  SERVICEM8_API_KEY?: string
  /** Private, fixed ServiceM8 customer UUID for the Passport prototype. */
  PASSPORT_CUSTOMER_UUID?: string
  HEATING_DB?: HeatingDb
  GEOAPIFY_API_KEY?: string
  SM8_FRESH?: boolean
}

function json(
  body: Record<string, unknown>,
  status = 200,
  headers: Record<string, string> = {},
) {
  return Response.json(body, {
    status,
    headers: {
      'Cache-Control': 'no-store, private',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      ...headers,
    },
  })
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url)
    const { pathname } = url
    if (pathname === '/api/inventory') {
      if (!['GET', 'POST'].includes(request.method))
        return json({ error: 'Method not allowed' }, 405, {
          Allow: 'GET, POST',
        })
      if (!accessConfigured(env))
        return json({ error: 'Staff access not configured' }, 503)
      if (!(await verifyStaffAccess(request, env)))
        return json({ error: 'Staff sign-in required' }, 401)
      if (
        request.method === 'POST' &&
        request.headers.get('origin') !== url.origin
      )
        return json({ error: 'Invalid request origin' }, 403)
      try {
        const endpoint = new URL(
          'https://jahelqynzedkihptkoir.supabase.co/functions/v1/inventory',
        )
        endpoint.search = url.search
        const response = await fetch(endpoint, {
          method: request.method,
          headers: {
            'cf-access-jwt-assertion': request.headers.get(
              'cf-access-jwt-assertion',
            )!,
            'Content-Type': 'application/json',
          },
          body: request.method === 'POST' ? await request.text() : undefined,
          signal: AbortSignal.timeout(18000),
        })
        return new Response(response.body, {
          status: response.status,
          headers: {
            'Content-Type': 'application/json',
            'Cache-Control': 'no-store, private',
            'X-Content-Type-Options': 'nosniff',
          },
        })
      } catch {
        return json({ error: 'Inventory service unavailable' }, 502)
      }
    }
    if (pathname === '/api/health') {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        return json({ error: 'Method not allowed' }, 405, {
          Allow: 'GET, HEAD',
        })
      }
      const response = json({ status: 'ok', service: 'WhitfieldOS API' })
      return request.method === 'HEAD'
        ? new Response(null, {
            status: response.status,
            headers: response.headers,
          })
        : response
    }

    if (
      pathname === '/api/passport/heating' ||
      pathname === '/api/customers/heating'
    ) {
      const passport = pathname === '/api/passport/heating'
      if (request.method !== 'GET' && !(passport && request.method === 'POST'))
        return json({ error: 'Method not allowed' }, 405, {
          Allow: passport ? 'GET, POST' : 'GET',
        })
      if (!accessConfigured(env))
        return json({ error: 'staff_access_not_configured' }, 503)
      if (!(await verifyStaffAccess(request, env)))
        return json({ error: 'staff_sign_in_required' }, 401)
      const id = passport
        ? env.PASSPORT_CUSTOMER_UUID || ''
        : url.searchParams.get('client') || ''
      // The preview may only read/write its server-selected customer; never trust a caller-supplied ID.
      if (!validHeatingId(id))
        return json(
          {
            error: passport ? 'passport_not_configured' : 'Invalid customer ID',
          },
          passport ? 503 : 400,
        )
      if (!env.HEATING_DB)
        return json(
          { error: 'Boiler records unavailable. Please try again later.' },
          503,
        )
      if (
        request.method === 'POST' &&
        request.headers.get('origin') !== url.origin
      )
        return json({ error: 'Invalid request origin' }, 403)
      try {
        if (request.method === 'GET')
          return json({ record: await readHeating(env.HEATING_DB, id) })
        if (
          !/^application\/json(?:;|$)/i.test(
            request.headers.get('content-type') || '',
          )
        )
          return json({ error: 'JSON required' }, 415)
        const reader = request.body?.getReader()
        if (!reader) return json({ error: 'Invalid boiler details.' }, 400)
        const decoder = new TextDecoder()
        let length = 0
        let body = ''
        for (;;) {
          const { done, value } = await reader.read()
          if (done) break
          length += value.byteLength
          if (length > 8192) {
            await reader.cancel()
            return json({ error: 'Boiler details too long.' }, 413)
          }
          body += decoder.decode(value, { stream: true })
        }
        body += decoder.decode()
        let payload: unknown
        try {
          payload = JSON.parse(body)
        } catch {
          return json({ error: 'Invalid boiler details.' }, 400)
        }
        const result = await saveHeating(env.HEATING_DB, id, payload)
        return json(result.data, result.status)
      } catch {
        return json(
          { error: 'Boiler records unavailable. Please try again later.' },
          503,
        )
      }
    }

    if (pathname === '/api/passport' || pathname === '/api/passport/document') {
      if (request.method !== 'GET')
        return json({ error: 'Method not allowed' }, 405, { Allow: 'GET' })
      if (!accessConfigured(env))
        return json({ error: 'staff_access_not_configured' }, 503)
      if (!(await verifyStaffAccess(request, env)))
        return json({ error: 'staff_sign_in_required' }, 401)
      const guarded = await beginProviderRequest(env)
      if (pathname === '/api/passport/document')
        return passportDocument(guarded, url)
      const result = await customerPassport(guarded)
      return json(result.data, result.status)
    }

    if (
      pathname === '/api/servicem8/mobile-photo' ||
      pathname === '/api/servicem8/mobile-document'
    ) {
      if (request.method !== 'GET')
        return json({ error: 'Method not allowed' }, 405, { Allow: 'GET' })
      if (!accessConfigured(env))
        return json({ error: 'staff_access_not_configured' }, 503)
      if (!(await verifyStaffAccess(request, env)))
        return json({ error: 'staff_sign_in_required' }, 401)
      return mobilePhoto(
        await beginProviderRequest(env),
        url,
        pathname === '/api/servicem8/mobile-document',
      )
    }
    if (pathname === '/api/servicem8/mobile-edit') {
      if (request.method !== 'POST')
        return json({ error: 'Method not allowed' }, 405, { Allow: 'POST' })
      if (!accessConfigured(env))
        return json({ error: 'staff_access_not_configured' }, 503)
      if (!(await verifyStaffAccess(request, env)))
        return json({ error: 'staff_sign_in_required' }, 401)
      const result = await updateMobileRecord(
        await beginProviderRequest(env),
        request,
      )
      return json(result.data, result.status)
    }
    if (pathname === '/api/routing/road') {
      if (request.method !== 'POST')
        return json({ error: 'Method not allowed' }, 405, { Allow: 'POST' })
      if (!accessConfigured(env))
        return json({ error: 'staff_access_not_configured' }, 503)
      if (!(await verifyStaffAccess(request, env)))
        return json({ error: 'staff_sign_in_required' }, 401)
      const result = await roadRouting(request, env.GEOAPIFY_API_KEY)
      return result.ok
        ? json(result.data)
        : json({ error: result.code }, result.status)
    }

    if (pathname === '/api/google/reporting') {
      if (request.method !== 'GET')
        return json({ error: 'Method not allowed' }, 405, { Allow: 'GET' })
      // Never contact Google unless BOTH verified staff identity and
      // a configured Access audience are present (same as ServiceM8).
      if (!accessConfigured(env))
        return json({ error: 'staff_access_not_configured' }, 503)
      if (!(await verifyStaffAccess(request, env)))
        return json({ error: 'staff_sign_in_required' }, 401)
      return json(
        (await googleReporting(env)) as unknown as Record<string, unknown>,
      )
    }

    if (
      pathname === '/api/servicem8/mobile-records' ||
      pathname === '/api/servicem8/status' ||
      pathname === '/api/servicem8/customers' ||
      pathname === '/api/servicem8/dispatch' ||
      pathname === '/api/servicem8/reporting-audit' ||
      pathname === '/api/servicem8/dispatch/jobs' ||
      pathname === '/api/servicem8/dispatch/staff' ||
      pathname === '/api/servicem8/invoices' ||
      pathname === '/api/servicem8/invoices/billing' ||
      pathname === '/api/servicem8/dashboard-counts' ||
      pathname === '/api/servicem8/revenue-comparison'
    ) {
      if (request.method !== 'GET')
        return json({ error: 'Method not allowed' }, 405, { Allow: 'GET' })
      // Never contact ServiceM8 unless BOTH verified staff identity and
      // a configured Access audience are present.
      if (!accessConfigured(env))
        return json({ error: 'staff_access_not_configured' }, 503)
      if (!(await verifyStaffAccess(request, env)))
        return json({ error: 'staff_sign_in_required' }, 401)
      env = await beginProviderRequest(env)
      if (url.searchParams.get('fresh') === '1')
        env = { ...env, SM8_FRESH: true }
      if (pathname === '/api/servicem8/mobile-records') {
        const result = await mobileRecords(env, url)
        return json(result.data, result.status)
      }
      if (pathname === '/api/servicem8/revenue-comparison') {
        const period = url.searchParams.get('period') || 'day'
        const date = url.searchParams.get('date') || ''
        if (!['day', 'week', 'month', 'year'].includes(period))
          return json({ error: 'invalid_reporting_period' }, 400)
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date))
          return json({ error: 'invalid_reporting_date' }, 400)
        const priorOnly = url.searchParams.get('priorOnly') === '1'
        if (priorOnly && period !== 'day')
          return json({ error: 'invalid_reporting_period' }, 400)
        const key =
          'comparison/' + date + '/' + period + (priorOnly ? '/prior' : '')
        const cached = await readAggregate<
          Extract<
            Awaited<ReturnType<typeof revenueComparison>>,
            { ok: true }
          >['data']
        >(env, key)
        if (cached && !env.SM8_FRESH) return json(cached)
        if (url.searchParams.get('cached') === '1')
          return json({ error: 'comparison_not_cached' }, 404)
        const result = await revenueComparison(env, date, period, priorOnly)
        if (
          result.ok &&
          !result.data.errors.length &&
          result.data.periods.every(
            (p) =>
              (priorOnly || p.currentMetrics.revenue !== null) &&
              p.priorMetrics.revenue !== null,
          )
        )
          await storeAggregate(
            env,
            key,
            result.data,
            priorOnly ? 3600 : undefined,
          )
        return result.ok
          ? json(result.data)
          : json({ error: result.code }, result.status)
      }
      if (pathname === '/api/servicem8/dashboard-counts') {
        const cached = await readAggregate<
          Awaited<ReturnType<typeof dashboardCounts>>
        >(env, 'dashboard-counts')
        if (cached) return json(cached)
        const data = await dashboardCounts(env)
        if (!data.quoteError)
          await storeAggregate(env, 'dashboard-counts', data, 120)
        return json(data)
      }
      if (pathname === '/api/servicem8/status') {
        const result = await serviceM8Connection(env)
        return result.ok
          ? json(result.data)
          : json({ error: result.code }, result.status)
      }
      if (pathname === '/api/servicem8/reporting-audit')
        return json(await serviceM8Audit(env))
      if (pathname === '/api/servicem8/invoices/billing') {
        const result = await invoiceBilling(
          env,
          url.searchParams.get('ids') || '',
        )
        return result.ok
          ? json(result.data)
          : json({ error: result.code }, result.status)
      }
      if (pathname === '/api/servicem8/invoices') {
        const result = await invoiceIndex(
          env,
          url.searchParams.get('start') || '',
          url.searchParams.get('end') || '',
        )
        return result.ok
          ? json(result.data)
          : json({ error: result.code }, result.status)
      }
      if (pathname === '/api/servicem8/dispatch/staff')
        return json(await dispatchStaff(env))
      if (pathname === '/api/servicem8/dispatch/jobs') {
        const result = await dispatchJobs(
          env,
          url.searchParams.get('ids') || '',
        )
        return result.ok
          ? json(result.data)
          : json({ error: result.code }, result.status)
      }
      if (pathname === '/api/servicem8/dispatch') {
        const result = await dispatchData(
          env,
          url.searchParams.get('start') || '',
          url.searchParams.get('end') || '',
        )
        return result.ok
          ? json(result.data)
          : json({ error: result.code }, result.status)
      }
      const name = url.searchParams.get('name') || ''
      const result = await searchServiceM8Customers(env, name)
      return result.ok
        ? json(result.data)
        : json({ error: result.code }, result.status)
    }

    if (pathname === '/api' || pathname.startsWith('/api/')) {
      // No arbitrary upstream URLs, open CORS, provider proxy or API-key response.
      return json({ error: 'API endpoint not available' }, 404)
    }
    return env.ASSETS.fetch(request)
  },
}
