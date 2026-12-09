import { roadOrder, routeCost, roadInsertion } from '../src/lib/roadRoute'
import type { RoadCell, RoadPoint, RoadResult } from '../src/lib/roadRoute'

type RoadRequest = {
  stops: RoadPoint[]
  fixed: boolean[]
  suggested: boolean
  candidate?: RoadPoint
}
const validPoint = (v: unknown): v is RoadPoint => {
  if (!v || typeof v !== 'object') return false
  const p = v as RoadPoint
  return (
    typeof p.lat === 'number' &&
    typeof p.lng === 'number' &&
    Number.isFinite(p.lat) &&
    Number.isFinite(p.lng) &&
    p.lat >= 49 &&
    p.lat <= 61 &&
    p.lng >= -9 &&
    p.lng <= 3
  )
}
const cell = (value: unknown): value is RoadCell => {
  if (!value || typeof value !== 'object') return false
  const v = value as RoadCell
  return (
    Number.isFinite(v.time) &&
    v.time >= 0 &&
    Number.isFinite(v.distance) &&
    v.distance >= 0
  )
}
const fail = (code: string, status = 502) => ({
  ok: false as const,
  code,
  status,
})

export async function roadRouting(request: Request, apiKey?: string) {
  if (!apiKey?.trim()) return fail('road_routing_not_configured', 503)
  let body: RoadRequest
  try {
    const raw = await request.text()
    if (raw.length > 12000) return fail('invalid_route', 400)
    body = JSON.parse(raw)
  } catch {
    return fail('invalid_route', 400)
  }
  if (
    !body ||
    !Array.isArray(body.stops) ||
    body.stops.length < 1 ||
    body.stops.length > 12 ||
    !body.stops.every(validPoint) ||
    !Array.isArray(body.fixed) ||
    body.fixed.length !== body.stops.length ||
    !body.fixed.every((v) => typeof v === 'boolean') ||
    typeof body.suggested !== 'boolean' ||
    (body.candidate !== undefined && !validPoint(body.candidate))
  )
    return fail('invalid_route', 400)
  const points = [...body.stops, ...(body.candidate ? [body.candidate] : [])]
  const locations = points.map((p) => ({ location: [p.lng, p.lat] }))
  const base = 'https://api-eu.geoapify.com/v1/'
  const params = new URLSearchParams({ apiKey: apiKey.trim() })
  async function upstream(
    path: string,
    query: URLSearchParams,
    init?: RequestInit,
  ) {
    const res = await fetch(base + path + '?' + query, {
      ...init,
      redirect: 'error',
      signal: AbortSignal.timeout(12000),
    })
    if (res.status === 429) throw new Error('road_routing_rate_limited')
    if (!res.ok) throw new Error('road_routing_unavailable')
    return res.json()
  }
  async function geometry(indices: number[]): Promise<RoadPoint[][]> {
    if (indices.length < 2) return []
    const query = new URLSearchParams(params)
    query.set(
      'waypoints',
      indices.map((i) => points[i].lat + ',' + points[i].lng).join('|'),
    )
    query.set('mode', 'drive')
    query.set('traffic', 'approximated')
    const result = (await upstream('routing', query)) as {
      features?: { geometry?: { type?: string; coordinates?: number[][][] } }[]
    }
    const g = result.features?.[0]?.geometry
    if (
      g?.type !== 'MultiLineString' ||
      !Array.isArray(g.coordinates) ||
      !g.coordinates.length
    )
      throw new Error('road_geometry_unavailable')
    const lines = g.coordinates.map((line) =>
      line.map((pair) => ({ lat: pair[1], lng: pair[0] })),
    )
    if (!lines.every((line) => line.length >= 2 && line.every(validPoint)))
      throw new Error('road_geometry_unavailable')
    return lines
  }
  try {
    const matrixData = (await upstream('routematrix', params, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'drive',
        traffic: 'approximated',
        sources: locations,
        targets: locations,
        units: 'metric',
      }),
    })) as { sources_to_targets?: RoadCell[][] }
    const matrix = matrixData.sources_to_targets
    if (
      !Array.isArray(matrix) ||
      matrix.length !== points.length ||
      !matrix.every(
        (row) =>
          Array.isArray(row) && row.length === points.length && row.every(cell),
      )
    )
      return fail('road_matrix_incomplete')
    const booked = body.stops.map((_, i) => i)
    const order = body.suggested ? roadOrder(body.fixed, matrix) : booked
    const cost = routeCost(order, matrix)
    const insertion = body.candidate
      ? roadInsertion(order, body.stops.length, matrix)
      : null
    const detourIndices = insertion
      ? [
          order[insertion.index - 1],
          body.stops.length,
          order[insertion.index],
        ].filter((i) => i !== undefined)
      : []
    const [lines, detourGeometry] = await Promise.all([
      geometry(order),
      geometry(detourIndices),
    ])
    const data: RoadResult = {
      order,
      seconds: cost.time,
      metres: cost.distance,
      bookedSeconds: routeCost(booked, matrix).time,
      legs: order.slice(1).map((j, i) => matrix[order[i]][j]),
      geometry: lines,
      detourGeometry,
      insertion,
    }
    return { ok: true as const, data }
  } catch (e) {
    return fail(
      e instanceof Error && e.message === 'road_routing_rate_limited'
        ? 'road_routing_rate_limited'
        : 'road_routing_unavailable',
    )
  }
}
