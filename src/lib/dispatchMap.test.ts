import { describe, expect, it } from 'vitest'
import {
  engineerName,
  markerStatus,
  project,
  unproject,
  zoomAt,
} from './dispatchMap'

describe('dispatch map', () => {
  it('preserves the point under the cursor when zooming in or out', () => {
    const camera = { lat: 52.78, lng: -2.67, zoom: 10 }
    const offset = { x: 173, y: -82 }
    const centre = project(camera.lat, camera.lng, camera.zoom)
    const anchor = unproject(
      { x: centre.x + offset.x, y: centre.y + offset.y },
      camera.zoom,
    )
    for (const zoom of [9.3, 10.8, 13]) {
      const next = zoomAt(camera, zoom, offset)
      const p = project(anchor.lat, anchor.lng, next.zoom)
      const c = project(next.lat, next.lng, next.zoom)
      expect(p.x - c.x).toBeCloseTo(offset.x, 6)
      expect(p.y - c.y).toBeCloseTo(offset.y, 6)
    }
  })
  it('clamps zoom and identifies only real provider statuses', () => {
    expect(
      zoomAt({ lat: 52.78, lng: -2.67, zoom: 10 }, 99, { x: 0, y: 0 }).zoom,
    ).toBe(18)
    expect(markerStatus('Work Order').code).toBe('W')
    expect(markerStatus('Completed').code).toBe('C')
    expect(markerStatus('Quote').code).toBe('Q')
    expect(markerStatus('Unsuccessful').code).toBe('?')
    expect(engineerName('(1) - George Whitfield')).toBe('George Whitfield')
  })
})
