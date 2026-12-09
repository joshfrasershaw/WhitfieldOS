import type { CSSProperties } from 'react'
import { engineerTone } from '../lib/visualIdentity'
import { useEffect, useRef, useState } from 'react'
import { resolvePostcode } from '../lib/routing'
import {
  project,
  unproject,
  zoomAt,
  markerStatus,
  engineerName,
} from '../lib/dispatchMap'
import type { Camera, Point } from '../lib/dispatchMap'
import {
  LocateFixed,
  Minus,
  Plus,
  Search,
  X,
  HardHat,
  Maximize2,
  Minimize2,
} from 'lucide-react'

export type MapMarker = {
  id: string
  label: string
  lat: number
  lng: number
  kind: 'staff' | 'job'
  detail: string
  status?: string
  locationAt?: string
}
const region = { lat: 52.78, lng: -2.67, zoom: 10 }
type RouteMapPoint = {
  id: string
  label: string
  lat: number
  lng: number
  completed?: boolean
  engineerTone?: string
}
export type MapRoutePlan = {
  stops: RouteMapPoint[]
  candidate?: RouteMapPoint
  insertionIndex?: number
  roadGeometry?: { lat: number; lng: number }[][]
  roadDetour?: { lat: number; lng: number }[][]
}
function routeCamera(
  route: MapRoutePlan,
  size: { w: number; h: number },
): Camera {
  const points = [...route.stops, ...(route.candidate ? [route.candidate] : [])]
  if (!points.length) return region
  const projected = points.map((p) => project(p.lat, p.lng, 0))
  const minX = Math.min(...projected.map((p) => p.x)),
    maxX = Math.max(...projected.map((p) => p.x))
  const minY = Math.min(...projected.map((p) => p.y)),
    maxY = Math.max(...projected.map((p) => p.y))
  const zoom = Math.max(
    3,
    Math.min(
      14,
      Math.log2(
        Math.min(
          Math.max(80, size.w - 56) / Math.max(0.0005, maxX - minX),
          Math.max(80, size.h - 96) / Math.max(0.0005, maxY - minY),
        ),
      ),
    ),
  )
  return {
    ...unproject({ x: (minX + maxX) / 2, y: (minY + maxY) / 2 }, 0),
    zoom,
  }
}
const shortName = (name: string) =>
  engineerName(name).split(/\s+/)[0] || 'Engineer'
function Avatar({ marker }: { marker: MapMarker }) {
  const palette = ['#375e8a', '#276b65', '#795b8e', '#94613c']
  const hue =
    [...marker.id].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) %
    palette.length
  return (
    <span
      className="wos-engineer-avatar"
      style={
        {
          backgroundColor: palette[hue],
          '--w-engineer-tone': engineerTone(marker.id, marker.label),
        } as CSSProperties
      }
    >
      <HardHat size={21} strokeWidth={2} aria-hidden="true" />
      <b>{shortName(marker.label).slice(0, 1).toUpperCase()}</b>
    </span>
  )
}
export default function DispatchMap({
  markers,
  onSelect,
  selectedId,
  routePlan,
}: {
  markers: MapMarker[]
  onSelect: (id: string) => void
  selectedId?: string
  routePlan?: MapRoutePlan
}) {
  const host = useRef<HTMLDivElement>(null)
  const drag = useRef<{
    x: number
    y: number
    center: Point
    zoom: number
  } | null>(null)
  const [size, setSize] = useState({ w: 800, h: 560 })
  const initialRoute = useRef(routePlan)
  const refitOnResize = useRef(false)
  const [expanded, setExpanded] = useState(false)
  const touches = useRef(new Map<number, Point>())
  const pinch = useRef<{
    camera: Camera
    distance: number
    midpoint: Point
  } | null>(null)
  const [camera, setCamera] = useState<Camera>(() =>
    routePlan ? routeCamera(routePlan, { w: 400, h: 400 }) : region,
  )
  const [postcode, setPostcode] = useState('')
  const [notice, setNotice] = useState('')
  const [simple, setSimple] = useState(true)
  const [searchPoint, setSearchPoint] = useState<{
    lat: number
    lng: number
    label: string
  } | null>(null)
  const [clusterIds, setClusterIds] = useState<string[]>([])
  const [hidden, setHidden] = useState<string[]>([])
  const selected = markers.find((m) => m.id === selectedId)
  useEffect(() => {
    const el = host.current
    if (!el) return
    let initial = true
    const observer = new ResizeObserver(() => {
      const next = { w: el.clientWidth, h: el.clientHeight }
      if (next.w < 1 || next.h < 1) return
      setSize(next)
      if ((initial || refitOnResize.current) && initialRoute.current) {
        setCamera(routeCamera(initialRoute.current, next))
        refitOnResize.current = false
      }
      initial = false
    })
    observer.observe(el)
    const wheel = (e: WheelEvent) => {
      if (e.target instanceof Element && e.target.closest('.wos-map-info'))
        return
      e.preventDefault()
      if (drag.current || e.deltaY === 0) return
      const rect = el.getBoundingClientRect()
      const offset = {
        x: e.clientX - rect.left - rect.width / 2,
        y: e.clientY - rect.top - rect.height / 2,
      }
      const delta =
        e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 240 : 1)
      // Requested direction: wheel up zooms out, wheel down zooms in.
      setCamera((c) =>
        zoomAt(c, c.zoom + Math.max(-0.8, Math.min(0.8, delta / 180)), offset),
      )
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => {
      observer.disconnect()
      el.removeEventListener('wheel', wheel)
    }
  }, [])
  const { zoom } = camera
  const c = project(camera.lat, camera.lng, zoom)
  const left = c.x - size.w / 2,
    top = c.y - size.h / 2
  // Muted standard tiles preserve readable town names. At street zoom the
  // optional overview uses one lower source level to reduce minor-road clutter.
  const tileZoom = Math.max(
    0,
    Math.min(
      18,
      routePlan
        ? Math.round(zoom)
        : Math.floor(zoom) - (simple && zoom >= 13 ? 1 : 0),
    ),
  )
  const tileSize = 256 * 2 ** (zoom - tileZoom)
  const tiles: { x: number; y: number; url: string; key: string }[] = []
  const n = 2 ** tileZoom
  for (
    let y = Math.max(0, Math.floor(top / tileSize));
    y <= Math.min(n - 1, Math.floor((top + size.h) / tileSize));
    y++
  ) {
    for (
      let x = Math.floor(left / tileSize);
      x <= Math.floor((left + size.w) / tileSize);
      x++
    ) {
      const url =
        'https://tile.openstreetmap.org/' +
        tileZoom +
        '/' +
        (((x % n) + n) % n) +
        '/' +
        y +
        '.png'
      tiles.push({
        x: x * tileSize - left,
        y: y * tileSize - top,
        url,
        key: tileZoom + '/' + x + '/' + y,
      })
    }
  }
  const visible = markers.filter(
    (m) =>
      !hidden.includes(
        m.kind === 'staff' ? 'staff' : markerStatus(m.status).className,
      ),
  )
  const positioned = visible.map((m) => {
    const p = project(m.lat, m.lng, zoom)
    return { marker: m, x: p.x - left, y: p.y - top }
  })
  const engineers = positioned.filter((p) => p.marker.kind === 'staff')
  const groups: { x: number; y: number; items: typeof positioned }[] = []
  for (const p of positioned.filter((p) => p.marker.kind === 'job')) {
    const existing = groups.find((g) => Math.hypot(g.x - p.x, g.y - p.y) < 32)
    if (existing) existing.items.push(p)
    else groups.push({ x: p.x, y: p.y, items: [p] })
  }
  function fit() {
    setClusterIds([])
    if (routePlan) {
      setCamera(routeCamera(routePlan, size))
      return
    }
    if (!visible.length) {
      setCamera(region)
      return
    }
    const ps = visible.map((m) => project(m.lat, m.lng, 0))
    const minX = Math.min(...ps.map((p) => p.x)),
      maxX = Math.max(...ps.map((p) => p.x))
    const minY = Math.min(...ps.map((p) => p.y)),
      maxY = Math.max(...ps.map((p) => p.y))
    const z = Math.max(
      3,
      Math.min(
        14,
        Math.floor(
          Math.log2(
            Math.min(
              Math.max(100, size.w - 150) / Math.max(0.001, maxX - minX),
              Math.max(100, size.h - 150) / Math.max(0.001, maxY - minY),
            ),
          ),
        ),
      ),
    )
    setCamera({
      ...unproject({ x: (minX + maxX) / 2, y: (minY + maxY) / 2 }, 0),
      zoom: z,
    })
  }
  function choose(id: string) {
    setClusterIds([])
    onSelect(id)
  }
  function toggle(kind: string) {
    setHidden((h) =>
      h.includes(kind) ? h.filter((x) => x !== kind) : [...h, kind],
    )
  }
  const screenPoint = (p: { lat: number; lng: number }) => {
    const v = project(p.lat, p.lng, zoom)
    return { x: v.x - left, y: v.y - top }
  }
  const compactRoute = !!routePlan && size.w < 550
  const pinSize = compactRoute ? 20 : 24
  const metresPerPixel =
    (40075016.686 * Math.cos((camera.lat * Math.PI) / 180)) / (256 * 2 ** zoom)
  const scaleMiles =
    [0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000]
      .filter((m) => (m * 1609.344) / metresPerPixel <= 85)
      .at(-1) ?? 0.05
  const scaleWidth = (scaleMiles * 1609.344) / metresPerPixel
  const routePoints = routePlan?.stops.map(screenPoint) ?? []
  const drawLines = (lines: { lat: number; lng: number }[][]) =>
    lines
      .map((line) =>
        line
          .map((p, i) => {
            const v = screenPoint(p)
            return (i === 0 ? 'M' : 'L') + v.x + ' ' + v.y
          })
          .join(' '),
      )
      .join(' ')
  const roadPath = routePlan?.roadGeometry?.length
    ? drawLines(routePlan.roadGeometry)
    : ''
  const detourPath = routePlan?.roadDetour?.length
    ? drawLines(routePlan.roadDetour)
    : ''
  const selectedRouteStop = routePlan?.stops.find((s) => s.id === selectedId)
  const newPoint = routePlan?.candidate
    ? screenPoint(routePlan.candidate)
    : null
  const insertion = routePlan?.insertionIndex
  const detour =
    newPoint && insertion !== undefined
      ? [routePoints[insertion - 1], newPoint, routePoints[insertion]].filter(
          (p): p is Point => !!p,
        )
      : []
  const legend = [
    { code: 'W', name: 'Booked', key: 'work' },
    { code: 'C', name: 'Completed', key: 'completed' },
    { code: 'Q', name: 'Quote', key: 'quote' },
    { code: '', name: 'Engineers', key: 'staff' },
  ]
  return (
    <div
      className={
        'wos-map-shell' +
        (routePlan ? ' wos-route-map-shell' : '') +
        (expanded ? ' expanded' : '')
      }
    >
      {routePlan ? (
        <div className="wos-route-map-controls">
          <span>
            {routePlan.roadGeometry
              ? 'Road route · estimated'
              : 'Diary route · straight-line guide'}
          </span>
          <button
            className="wos-control icon"
            type="button"
            aria-label={expanded ? 'Reduce map' : 'Expand map'}
            aria-expanded={expanded}
            onClick={() => {
              refitOnResize.current = true
              setExpanded((v) => !v)
            }}
          >
            {expanded ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
          </button>
          <button className="wos-control" type="button" onClick={fit}>
            <LocateFixed size={15} /> Fit route
          </button>
        </div>
      ) : (
        <form
          className="wos-map-search"
          onSubmit={(e) => {
            e.preventDefault()
            const result = resolvePostcode(postcode)
            if (!result) {
              setNotice('Postcode district not recognised.')
              return
            }
            const point = { lat: result.point.lat, lng: result.point.lon }
            setSearchPoint({ ...point, label: postcode.toUpperCase() })
            setCamera({ ...point, zoom: 12 })
            setNotice('Approximate postcode district centre.')
          }}
        >
          <label>
            <Search size={16} />
            <input
              value={postcode}
              onChange={(e) => setPostcode(e.target.value)}
              placeholder="Find postcode"
              aria-label="Find postcode district"
            />
          </label>
          <button className="wos-control" type="submit">
            Find
          </button>
          <button className="wos-control" type="button" onClick={fit}>
            <LocateFixed size={16} /> Fit locations
          </button>
          <button
            className="wos-control"
            type="button"
            onClick={() => {
              setCamera(region)
              setSearchPoint(null)
              setNotice('')
            }}
          >
            Shropshire
          </button>
          <span>{notice}</span>
          <button
            className="wos-control wos-map-style"
            type="button"
            aria-pressed={simple}
            onClick={() => setSimple((v) => !v)}
          >
            {simple ? 'Overview map' : 'Detailed map'}
          </button>
        </form>
      )}
      <div
        className={
          'wos-map ' +
          (simple ? 'wos-map-muted' : '') +
          (routePlan ? ' wos-route-map' : '')
        }
        ref={host}
        aria-label="Interactive street map"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return
          const directions: Record<string, Point> = {
            ArrowLeft: { x: -100, y: 0 },
            ArrowRight: { x: 100, y: 0 },
            ArrowUp: { x: 0, y: -100 },
            ArrowDown: { x: 0, y: 100 },
          }
          const p = directions[e.key]
          if (p) {
            e.preventDefault()
            setCamera((cam) => {
              const v = project(cam.lat, cam.lng, cam.zoom)
              return {
                ...unproject({ x: v.x + p.x, y: v.y + p.y }, cam.zoom),
                zoom: cam.zoom,
              }
            })
          } else if (e.key === '+' || e.key === '=' || e.key === '-') {
            e.preventDefault()
            setCamera((cam) =>
              zoomAt(cam, cam.zoom + (e.key === '-' ? -1 : 1), { x: 0, y: 0 }),
            )
          }
        }}
        onPointerDown={(e) => {
          if (
            e.button !== 0 ||
            (e.target as HTMLElement).closest('button,a,.wos-map-info')
          )
            return
          if (e.pointerType === 'touch') {
            touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
            if (touches.current.size === 2) {
              const [a, b] = [...touches.current.values()]
              pinch.current = {
                camera,
                distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
                midpoint: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
              }
              drag.current = null
            }
          }
          if (!pinch.current)
            drag.current = { x: e.clientX, y: e.clientY, center: c, zoom }
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => {
          if (touches.current.has(e.pointerId))
            touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
          const p = pinch.current
          if (p && touches.current.size === 2) {
            const [a, b] = [...touches.current.values()]
            const rect = e.currentTarget.getBoundingClientRect()
            const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
            const next = zoomAt(
              p.camera,
              p.camera.zoom +
                Math.log2(
                  Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) / p.distance,
                ),
              {
                x: p.midpoint.x - rect.left - rect.width / 2,
                y: p.midpoint.y - rect.top - rect.height / 2,
              },
            )
            const center = project(next.lat, next.lng, next.zoom)
            setCamera({
              ...unproject(
                {
                  x: center.x - (mid.x - p.midpoint.x),
                  y: center.y - (mid.y - p.midpoint.y),
                },
                next.zoom,
              ),
              zoom: next.zoom,
            })
            return
          }
          const d = drag.current
          if (d)
            setCamera({
              ...unproject(
                {
                  x: d.center.x - (e.clientX - d.x),
                  y: d.center.y - (e.clientY - d.y),
                },
                d.zoom,
              ),
              zoom: d.zoom,
            })
        }}
        onPointerUp={(e) => {
          touches.current.delete(e.pointerId)
          drag.current = null
          pinch.current = null
        }}
        onPointerCancel={(e) => {
          touches.current.delete(e.pointerId)
          drag.current = null
          pinch.current = null
        }}
        onLostPointerCapture={(e) => {
          touches.current.delete(e.pointerId)
          drag.current = null
          pinch.current = null
        }}
      >
        <div className="wos-map-tiles" aria-hidden="true">
          {tiles.map((t) => (
            <img
              key={t.key}
              alt=""
              draggable={false}
              src={t.url}
              style={{
                position: 'absolute',
                left: t.x,
                top: t.y,
                width: tileSize + 0.5,
                height: tileSize + 0.5,
              }}
            />
          ))}
        </div>
        {routePlan && (
          <>
            <svg
              className="wos-route-lines"
              style={{
                position: 'absolute',
                inset: 0,
                zIndex: 2,
                pointerEvents: 'none',
              }}
              width={size.w}
              height={size.h}
              viewBox={'0 0 ' + size.w + ' ' + size.h}
              aria-hidden="true"
            >
              {routePlan.roadGeometry ? (
                <>
                  <path
                    d={roadPath}
                    fill="none"
                    stroke="#fff"
                    strokeWidth={compactRoute ? 3.5 : 4.5}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                  <path
                    d={roadPath}
                    fill="none"
                    stroke="#2869a6"
                    strokeWidth={compactRoute ? 1.8 : 2.5}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                  {detourPath && (
                    <path
                      d={detourPath}
                      fill="none"
                      stroke="#d17b22"
                      strokeWidth={compactRoute ? 2.5 : 3}
                      strokeDasharray="5 4"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                    />
                  )}
                </>
              ) : (
                <>
                  <polyline
                    points={routePoints.map((p) => p.x + ',' + p.y).join(' ')}
                    fill="none"
                    stroke="#ffffff"
                    strokeWidth={compactRoute ? 3.5 : 4.5}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                  <polyline
                    points={routePoints.map((p) => p.x + ',' + p.y).join(' ')}
                    fill="none"
                    stroke="#2869a6"
                    strokeWidth={compactRoute ? 1.8 : 2.5}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                  {detour.length > 1 && (
                    <polyline
                      points={detour.map((p) => p.x + ',' + p.y).join(' ')}
                      fill="none"
                      stroke="#d17b22"
                      strokeWidth={compactRoute ? 1.8 : 2.5}
                      strokeDasharray="5 4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  )}
                </>
              )}
            </svg>
            {routePlan.stops.map((stop, i) => (
              <button
                key={stop.id}
                type="button"
                className={
                  'wos-route-stop-pin' +
                  (stop.completed ? ' completed' : '') +
                  (selectedId === stop.id ? ' selected' : '')
                }
                style={{
                  position: 'absolute',
                  zIndex: selectedId === stop.id ? 8 : 5,
                  transform: 'translate(-50%, -50%)',
                  left: routePoints[i].x,
                  top: routePoints[i].y,
                  width: pinSize,
                  height: pinSize,
                  minHeight: pinSize,
                  fontSize: compactRoute ? 10 : 11,
                  display: 'grid',
                  placeItems: 'center',
                  borderRadius: '50%',
                  ...({
                    '--w-engineer-tone': stop.engineerTone,
                  } as CSSProperties),
                  background: stop.completed ? '#328d50' : '#2869a6',
                  color: 'white',
                  border: '1.5px solid white',
                  fontWeight: 750,
                }}
                onClick={() => onSelect(stop.id)}
                title={i + 1 + '. ' + stop.label}
                aria-label={'Stop ' + (i + 1) + ': ' + stop.label}
              >
                {i + 1}
              </button>
            ))}
            {newPoint && routePlan.candidate && (
              <button
                type="button"
                className="wos-route-candidate-pin"
                style={{
                  position: 'absolute',
                  zIndex: 9,
                  transform: 'translate(-50%, -50%)',
                  left: newPoint.x,
                  top: newPoint.y,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  minHeight: 0,
                  color: '#ad5b13',
                }}
                onClick={() => onSelect(routePlan.candidate!.id)}
                title={routePlan.candidate.label}
                aria-label={'Prospective job ' + routePlan.candidate.label}
              >
                <LocateFixed
                  size={compactRoute ? 24 : 28}
                  style={{
                    background: '#fff0dc',
                    border: '2px solid #d17b22',
                    borderRadius: '50%',
                    padding: 3,
                  }}
                />
                <small
                  style={{
                    background: 'white',
                    padding: '3px 5px',
                    fontSize: 10,
                    fontWeight: 700,
                    whiteSpace: 'nowrap',
                    borderRadius: 4,
                  }}
                >
                  {routePlan.candidate.label}
                </small>
              </button>
            )}
          </>
        )}
        {groups.map((g) => {
          const m = g.items[0].marker
          const status = markerStatus(m.status)
          const collision = engineers.some(
            (p) => Math.hypot(p.x - g.x, p.y - g.y) < 38,
          )
          const displayX = g.x + (collision ? 37 : 0)
          const tether = collision ? (
            <span
              aria-hidden="true"
              className="wos-map-tether"
              style={{ left: g.x, top: g.y, width: 37 }}
            />
          ) : null
          return (
            <div key={'group-' + m.id} className="wos-marker-group">
              {tether}
              {g.items.length > 1 ? (
                <button
                  key={g.items.map((p) => p.marker.id).join('|')}
                  className="wos-job-pin cluster"
                  type="button"
                  style={{ left: displayX, top: g.y }}
                  aria-label={g.items.length + ' nearby jobs'}
                  onClick={() => {
                    setClusterIds(g.items.map((p) => p.marker.id))
                    onSelect('')
                  }}
                >
                  {g.items.length}
                </button>
              ) : (
                <button
                  key={m.id}
                  className={
                    'wos-job-pin ' +
                    status.className +
                    (selectedId === m.id ? ' selected' : '')
                  }
                  type="button"
                  style={{ left: displayX, top: g.y }}
                  onClick={() => choose(m.id)}
                  title={status.name + ' ' + m.label + ' · ' + m.detail}
                  aria-label={status.name + ' ' + m.label + ' ' + m.detail}
                >
                  <span>{status.code}</span>
                  <small>{m.label}</small>
                </button>
              )}
            </div>
          )
        })}
        {engineers.map(({ marker: m, x, y }) => (
          <button
            key={m.id}
            type="button"
            className={
              'wos-engineer-pin' + (selectedId === m.id ? ' selected' : '')
            }
            style={{ left: x, top: y }}
            onClick={() => choose(m.id)}
            title={m.label + ' · ' + m.detail}
            aria-label={m.label + ' ' + m.detail}
          >
            <Avatar marker={m} />
            <small>{shortName(m.label)}</small>
          </button>
        ))}
        {searchPoint &&
          (() => {
            const p = project(searchPoint.lat, searchPoint.lng, zoom)
            return (
              <div
                className="wos-postcode-pin"
                style={{ left: p.x - left, top: p.y - top }}
              >
                <LocateFixed size={22} />
                <small>{searchPoint.label} · approximate</small>
              </div>
            )
          })()}
        <div className="wos-map-zoom">
          <button
            aria-label="Zoom in"
            onClick={() =>
              setCamera((c) => zoomAt(c, c.zoom + 1, { x: 0, y: 0 }))
            }
          >
            <Plus size={18} />
          </button>
          <button
            aria-label="Zoom out"
            onClick={() =>
              setCamera((c) => zoomAt(c, c.zoom - 1, { x: 0, y: 0 }))
            }
          >
            <Minus size={18} />
          </button>
        </div>
        {selectedRouteStop && (
          <div className="wos-route-map-selection">
            <strong>{selectedRouteStop.label}</strong>
            <button
              type="button"
              aria-label="Clear selected stop"
              onClick={() => onSelect('')}
            >
              <X size={14} />
            </button>
          </div>
        )}
        {(selected || clusterIds.length > 0) && (
          <div className="wos-map-info">
            <header>
              <strong>
                {selected
                  ? selected.kind === 'staff'
                    ? engineerName(selected.label)
                    : markerStatus(selected.status).name + ' ' + selected.label
                  : 'Nearby jobs'}
              </strong>
              <button
                type="button"
                aria-label="Close map details"
                onClick={() => {
                  setClusterIds([])
                  onSelect('')
                }}
              >
                <X size={16} />
              </button>
            </header>
            {selected ? (
              <p>{selected.detail}</p>
            ) : (
              clusterIds.map((id) => {
                const m = markers.find((x) => x.id === id)
                return (
                  m && (
                    <button
                      className="wos-cluster-row"
                      type="button"
                      key={id}
                      onClick={() => choose(id)}
                    >
                      <span
                        className={
                          'wos-legend-chip ' + markerStatus(m.status).className
                        }
                      >
                        {markerStatus(m.status).code}
                      </span>
                      {m.label} · {m.detail}
                    </button>
                  )
                )
              })
            )}
          </div>
        )}
        {routePlan ? (
          <div className="wos-map-legend wos-route-map-legend">
            <span>
              ● {routePlan.roadGeometry ? 'Road route' : 'Diary route'}
            </span>
            {routePlan.candidate && <span>– – Prospective detour</span>}
          </div>
        ) : (
          <div className="wos-map-legend wos-map-filters">
            {legend.map((item) => (
              <button
                key={item.key}
                type="button"
                aria-pressed={!hidden.includes(item.key)}
                onClick={() => toggle(item.key)}
              >
                <span className={'wos-legend-chip ' + item.key}>
                  {item.key === 'staff' ? <HardHat size={13} /> : item.code}
                </span>
                {item.name}
              </button>
            ))}
          </div>
        )}
        {routePlan && (
          <div
            className="wos-route-scale"
            aria-label={scaleMiles + ' mile scale'}
          >
            <span>{scaleMiles} mi</span>
            <i style={{ width: Math.max(1, scaleWidth) }} />
          </div>
        )}
        {routePlan?.roadGeometry && (
          <a
            className="wos-road-attribution"
            href="https://www.geoapify.com/"
            target="_blank"
            rel="noreferrer"
          >
            Routing by Geoapify
          </a>
        )}
        <a
          className="wos-map-attribution"
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noreferrer"
        >
          © OpenStreetMap contributors
        </a>
      </div>
    </div>
  )
}
