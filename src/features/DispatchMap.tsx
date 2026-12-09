import { useEffect, useRef, useState } from 'react'
import { resolvePostcode } from '../lib/routing'
import { LocateFixed, Minus, Plus, Search } from 'lucide-react'

export type MapMarker = {
  id: string
  label: string
  lat: number
  lng: number
  kind: 'staff' | 'job'
  detail: string
}
type Point = { x: number; y: number }
const region = { lat: 52.78, lng: -2.67 }
const scale = (z: number) => 256 * 2 ** z
function project(lat: number, lng: number, z: number): Point {
  const a = (Math.max(-85, Math.min(85, lat)) * Math.PI) / 180
  return {
    x: ((lng + 180) / 360) * scale(z),
    y: ((1 - Math.log(Math.tan(a) + 1 / Math.cos(a)) / Math.PI) / 2) * scale(z),
  }
}
function unproject(p: Point, z: number) {
  return {
    lng: (p.x / scale(z)) * 360 - 180,
    lat:
      (Math.atan(Math.sinh(Math.PI * (1 - (2 * p.y) / scale(z)))) * 180) /
      Math.PI,
  }
}
export default function DispatchMap({
  markers,
  onSelect,
}: {
  markers: MapMarker[]
  onSelect: (id: string) => void
}) {
  const host = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; y: number; center: Point } | null>(null)
  const [size, setSize] = useState({ w: 800, h: 560 })
  const [center, setCenter] = useState(region)
  const [zoom, setZoom] = useState(10)
  const [postcode, setPostcode] = useState('')
  const [notice, setNotice] = useState('')
  useEffect(() => {
    const el = host.current
    if (!el) return
    const observer = new ResizeObserver(() =>
      setSize({ w: el.clientWidth, h: el.clientHeight }),
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  const c = project(center.lat, center.lng, zoom)
  const left = c.x - size.w / 2,
    top = c.y - size.h / 2
  const tiles: { x: number; y: number; url: string }[] = []
  const n = 2 ** zoom
  for (
    let y = Math.max(0, Math.floor(top / 256));
    y <= Math.min(n - 1, Math.floor((top + size.h) / 256));
    y++
  ) {
    for (
      let x = Math.floor(left / 256);
      x <= Math.floor((left + size.w) / 256);
      x++
    ) {
      tiles.push({
        x: x * 256 - left,
        y: y * 256 - top,
        url:
          'https://tile.openstreetmap.org/' +
          zoom +
          '/' +
          (((x % n) + n) % n) +
          '/' +
          y +
          '.png',
      })
    }
  }
  function fit() {
    if (!markers.length) {
      setCenter(region)
      setZoom(10)
      return
    }
    const ps = markers.map((m) => project(m.lat, m.lng, 0))
    const minX = Math.min(...ps.map((p) => p.x)),
      maxX = Math.max(...ps.map((p) => p.x)),
      minY = Math.min(...ps.map((p) => p.y)),
      maxY = Math.max(...ps.map((p) => p.y))
    const z = Math.max(
      3,
      Math.min(
        13,
        Math.floor(
          Math.log2(
            Math.min(
              Math.max(100, size.w - 150) / Math.max(0.01, maxX - minX),
              Math.max(100, size.h - 150) / Math.max(0.01, maxY - minY),
            ),
          ),
        ),
      ),
    )
    setCenter(unproject({ x: (minX + maxX) / 2, y: (minY + maxY) / 2 }, 0))
    setZoom(z)
  }
  return (
    <div className="wos-map-shell">
      <form
        className="wos-map-search"
        onSubmit={(e) => {
          e.preventDefault()
          const result = resolvePostcode(postcode)
          if (!result) {
            setNotice('Postcode district not recognised.')
            return
          }
          setCenter({ lat: result.point.lat, lng: result.point.lon })
          setZoom(12)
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
            setCenter(region)
            setZoom(10)
          }}
        >
          Shropshire
        </button>
        <span>{notice}</span>
      </form>
      <div
        className="wos-map"
        ref={host}
        aria-label="Interactive street map"
        tabIndex={0}
        onKeyDown={(e) => {
          const directions: Record<string, Point> = {
            ArrowLeft: { x: -100, y: 0 },
            ArrowRight: { x: 100, y: 0 },
            ArrowUp: { x: 0, y: -100 },
            ArrowDown: { x: 0, y: 100 },
          }
          const p = directions[e.key]
          if (p) {
            e.preventDefault()
            setCenter(unproject({ x: c.x + p.x, y: c.y + p.y }, zoom))
          }
        }}
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest('button,a')) return
          drag.current = { x: e.clientX, y: e.clientY, center: c }
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => {
          const d = drag.current
          if (d)
            setCenter(
              unproject(
                {
                  x: d.center.x - (e.clientX - d.x),
                  y: d.center.y - (e.clientY - d.y),
                },
                zoom,
              ),
            )
        }}
        onPointerUp={() => {
          drag.current = null
        }}
        onPointerCancel={() => {
          drag.current = null
        }}
      >
        {tiles.map((t) => (
          <img
            key={t.url + '-' + t.x}
            alt=""
            draggable={false}
            src={t.url}
            width={256}
            height={256}
            style={{ position: 'absolute', left: t.x, top: t.y }}
          />
        ))}
        {markers.map((m) => {
          const p = project(m.lat, m.lng, zoom)
          return (
            <button
              key={m.kind + m.id}
              type="button"
              className={'wos-map-pin ' + m.kind}
              style={{ left: p.x - left, top: p.y - top }}
              onClick={() => onSelect(m.id)}
              title={m.detail}
              aria-label={m.label + ' ' + m.detail}
            >
              <span>
                {m.kind === 'staff'
                  ? m.label
                      .split(' ')
                      .map((s) => s[0])
                      .slice(0, 2)
                      .join('')
                  : '●'}
              </span>
              <small>{m.label}</small>
            </button>
          )
        })}
        <div className="wos-map-zoom">
          <button
            aria-label="Zoom in"
            onClick={() => setZoom((z) => Math.min(17, z + 1))}
          >
            <Plus size={18} />
          </button>
          <button
            aria-label="Zoom out"
            onClick={() => setZoom((z) => Math.max(3, z - 1))}
          >
            <Minus size={18} />
          </button>
        </div>
        <div className="wos-map-legend">
          <span className="wos-dot staff" /> Engineer{' '}
          <span className="wos-dot job" /> Job
        </div>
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
