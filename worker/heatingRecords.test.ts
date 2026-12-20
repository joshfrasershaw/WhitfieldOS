import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import worker from './index'
import * as access from './access'
import { readHeating, saveHeating } from './heatingRecords'
import type { HeatingDb } from './heatingRecords'

function database() {
  const sqlite = new DatabaseSync(':memory:')
  sqlite.exec(
    readFileSync(
      new URL('../migrations/0001_customer_heating.sql', import.meta.url),
      'utf8',
    ),
  )
  const db: HeatingDb = {
    prepare(sql) {
      const stmt = sqlite.prepare(sql)
      return {
        bind: (...values) => ({
          async first<T>() {
            return (stmt.get(...values) as T | undefined) ?? null
          },
          async run() {
            return { meta: { changes: Number(stmt.run(...values).changes) } }
          },
        }),
      }
    },
  }
  return db
}
const a = '11111111-1111-4111-8111-111111111111'
const b = '22222222-2222-4222-8222-222222222222'
describe('Shared customer heating record', () => {
  it('persists partial details, isolates customers, and supports later updates', async () => {
    const db = database()
    expect(await readHeating(db, a)).toBeNull()
    const result = await saveHeating(db, a, {
      details: {
        make: ' Worcester Bosch ',
        model: '2000',
        installationYear: '2020',
      },
      expectedVersion: null,
    })
    expect(result.status).toBe(200)
    const first = await readHeating(db, a)
    expect(first?.details).toMatchObject({
      make: 'Worcester Bosch',
      model: '2000',
      installationYear: '2020',
      serialNumber: '',
    })
    expect(first?.source).toBe('customer')
    expect(await readHeating(db, b)).toBeNull()
    expect(
      (
        await saveHeating(db, a, {
          details: {
            make: 'Worcester Bosch',
            model: '2000',
            notes: "Homeowner's boiler",
          },
          expectedVersion: first?.version,
        })
      ).status,
    ).toBe(200)
    expect((await readHeating(db, a))?.details.notes).toBe("Homeowner's boiler")
    expect(
      (
        await saveHeating(db, a, {
          details: { make: 'Wrong' },
          expectedVersion: first?.version,
        })
      ).status,
    ).toBe(409)
    expect(
      (
        await saveHeating(db, a, {
          details: { make: 'Wrong' },
          expectedVersion: null,
        })
      ).status,
    ).toBe(409)
    expect((await readHeating(db, a))?.details.make).toBe('Worcester Bosch')
  })
  it('rejects invalid fields, arbitrary customer targeting and invalid years', async () => {
    const db = database()
    for (const body of [
      { details: {}, expectedVersion: null },
      { details: { make: 'x'.repeat(101) }, expectedVersion: null },
      { details: { installationYear: '9999' }, expectedVersion: null },
      { details: { outputKw: '-1' }, expectedVersion: null },
      { details: { warranty: 'Active' }, expectedVersion: null },
      { details: { make: 'Test' }, expectedVersion: null, customerId: b },
      { details: { make: 'Test' }, expectedVersion: 'not-a-version' },
    ])
      expect((await saveHeating(db, a, body)).status).toBe(400)
    expect(await readHeating(db, a)).toBeNull()
    expect(await readHeating(db, b)).toBeNull()
  })
})

it('uses the configured customer for writes, enforces request origin, and exposes the saved record to staff', async () => {
  const db = database()
  const auth = vi.spyOn(access, 'verifyStaffAccess').mockResolvedValue(true)
  const env = {
    ASSETS: { fetch: async () => new Response('test') },
    HEATING_DB: db,
    PASSPORT_CUSTOMER_UUID: a,
    ACCESS_TEAM_DOMAIN: 'https://whitfield.cloudflareaccess.com',
    ACCESS_AUD: 'exampleaudience1234567890',
  }
  const payload = JSON.stringify({
    details: { make: 'Worcester Bosch', model: '2000' },
    expectedVersion: null,
  })
  const url = 'https://example.test/api/passport/heating?client=' + b
  try {
    const bad = await worker.fetch(
      new Request(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://other.test',
        },
        body: payload,
      }),
      env,
    )
    expect(bad.status).toBe(403)
    expect(await readHeating(db, a)).toBeNull()
    const saved = await worker.fetch(
      new Request(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://example.test',
        },
        body: payload,
      }),
      env,
    )
    expect(saved.status).toBe(200)
    const staff = await worker.fetch(
      new Request('https://example.test/api/customers/heating?client=' + a),
      env,
    )
    expect(await staff.json()).toEqual(await saved.json())
    const other = await worker.fetch(
      new Request('https://example.test/api/customers/heating?client=' + b),
      env,
    )
    expect(await other.json()).toEqual({ record: null })
    const customer = await worker.fetch(new Request(url), env)
    expect((await customer.json()).record.details).toMatchObject({
      make: 'Worcester Bosch',
      model: '2000',
    })
    expect(staff.headers.get('Cache-Control')).toBe('no-store, private')
  } finally {
    auth.mockRestore()
  }
})
