export type Point = { x: number; y: number }
export type Camera = { lat: number; lng: number; zoom: number }
const scale = (z: number) => 256 * 2 ** z
const clampZoom = (z: number) => Math.max(3, Math.min(18, z))
export function project(lat: number, lng: number, z: number): Point {
  const a = (Math.max(-85, Math.min(85, lat)) * Math.PI) / 180
  return {
    x: ((lng + 180) / 360) * scale(z),
    y: ((1 - Math.log(Math.tan(a) + 1 / Math.cos(a))) / Math.PI / 2) * scale(z),
  }
}
export function unproject(p: Point, z: number) {
  return {
    lng: (p.x / scale(z)) * 360 - 180,
    lat:
      (Math.atan(Math.sinh(Math.PI * (1 - (2 * p.y) / scale(z)))) * 180) /
      Math.PI,
  }
}
export function zoomAt(
  camera: Camera,
  nextZoom: number,
  offset: Point,
): Camera {
  const zoom = clampZoom(nextZoom)
  const c = project(camera.lat, camera.lng, camera.zoom)
  const ratio = 2 ** (zoom - camera.zoom)
  return {
    ...unproject(
      {
        x: (c.x + offset.x) * ratio - offset.x,
        y: (c.y + offset.y) * ratio - offset.y,
      },
      zoom,
    ),
    zoom,
  }
}
export function markerStatus(status?: string) {
  if (status === 'Completed')
    return { code: 'C', name: 'Completed', className: 'completed' }
  if (status === 'Quote')
    return { code: 'Q', name: 'Quote', className: 'quote' }
  if (status === 'Work Order')
    return { code: 'W', name: 'Booked work', className: 'work' }
  return { code: '?', name: 'Unknown status', className: 'unknown' }
}
export const engineerName = (name: string) =>
  name.replace(/^\([^)]*\)\s*-?\s*/, '').trim()
