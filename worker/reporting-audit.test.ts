import { afterEach, describe, expect, it, vi } from 'vitest'
import { serviceM8ReportingAudit } from './servicem8'

afterEach(() => vi.unstubAllGlobals())

describe('ServiceM8 reporting audit', () => {
  it('does not make requests without a runtime key', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const result = await serviceM8ReportingAudit({})
    expect(fetchMock).not.toHaveBeenCalled()
    expect(result.data.checks.every((check) => !check.accessible)).toBe(true)
  })

  it('uses GET only and returns field names rather than private records', async () => {
    const fetchMock = vi.fn(async () =>
      Response.json([{ uuid: 'private-uuid', total_invoice_amount: '1234.00' }]),
    )
    vi.stubGlobal('fetch', fetchMock)
    const result = await serviceM8ReportingAudit({ SERVICEM8_API_KEY: 'test-only' })
    expect(fetchMock).toHaveBeenCalledTimes(4)
    for (const call of fetchMock.mock.calls as unknown as [string, RequestInit][]) {
      expect(call[0]).toMatch(/^https:\/\/api\.servicem8\.com\/api_1\.0\//)
      expect(call[1].method).toBe('GET')
    }
    expect(result.data.checks.every((check) => check.accessible)).toBe(true)
    expect(JSON.stringify(result)).not.toContain('private-uuid')
    expect(JSON.stringify(result)).not.toContain('1234.00')
    expect(JSON.stringify(result)).not.toContain('test-only')
  })

  it('reports rejected permissions without exposing upstream errors', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('private', { status: 403 })))
    const result = await serviceM8ReportingAudit({ SERVICEM8_API_KEY: 'test-only' })
    expect(result.data.checks.every((check) => !check.accessible)).toBe(true)
    expect(JSON.stringify(result)).not.toContain('private')
  })
})
