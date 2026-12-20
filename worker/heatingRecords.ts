import { validateHeating } from '../src/lib/heatingRecord'
import type { HeatingRecord } from '../src/lib/heatingRecord'

export interface HeatingDb {
  prepare(sql: string): {
    bind(...values: string[]): {
      first<T>(): Promise<T | null>
      run(): Promise<{ meta: { changes: number } }>
    }
  }
}
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const validHeatingId = (id: string) => uuidPattern.test(id)

export async function readHeating(
  db: HeatingDb,
  customerId: string,
): Promise<HeatingRecord | null> {
  const row = await db
    .prepare(
      'SELECT details_json, updated_at, version FROM customer_heating WHERE customer_uuid = ?',
    )
    .bind(customerId.toLowerCase())
    .first<{ details_json: string; updated_at: string; version: string }>()
  if (!row) return null
  return {
    details: JSON.parse(row.details_json),
    updatedAt: row.updated_at,
    version: row.version,
    source: 'customer',
  }
}
export async function saveHeating(
  db: HeatingDb,
  customerId: string,
  payload: unknown,
) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload))
    return { status: 400, data: { error: 'Invalid boiler details.' } }
  const body = payload as Record<string, unknown>
  if (
    Object.keys(body).some(
      (key) => key !== 'details' && key !== 'expectedVersion',
    ) ||
    !(
      body.expectedVersion === null ||
      (typeof body.expectedVersion === 'string' &&
        validHeatingId(body.expectedVersion))
    )
  )
    return { status: 400, data: { error: 'Invalid update request.' } }
  const validated = validateHeating(body.details)
  if ('error' in validated) return { status: 400, data: validated }
  const record: HeatingRecord = {
    details: validated.details,
    updatedAt: new Date().toISOString(),
    version: crypto.randomUUID(),
    source: 'customer',
  }
  const values = [
    JSON.stringify(record.details),
    record.updatedAt,
    record.version,
  ]
  const result =
    body.expectedVersion === null
      ? await db
          .prepare(
            'INSERT INTO customer_heating (customer_uuid, details_json, updated_at, version) VALUES (?, ?, ?, ?) ON CONFLICT(customer_uuid) DO NOTHING',
          )
          .bind(customerId.toLowerCase(), ...values)
          .run()
      : await db
          .prepare(
            'UPDATE customer_heating SET details_json = ?, updated_at = ?, version = ? WHERE customer_uuid = ? AND version = ?',
          )
          .bind(...values, customerId.toLowerCase(), body.expectedVersion)
          .run()
  if (!result.meta.changes)
    return {
      status: 409,
      data: {
        error:
          'Your details have changed elsewhere. Reload them before editing again.',
      },
    }
  return { status: 200, data: { record } }
}
