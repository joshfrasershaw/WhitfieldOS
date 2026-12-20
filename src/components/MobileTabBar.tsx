import { useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  CalendarDays,
  Route,
  Users,
  MoreHorizontal,
} from 'lucide-react'

const tabs = [
  { to: '/', label: 'Home', Icon: LayoutDashboard },
  { to: '/diary', label: 'Diary', Icon: CalendarDays },
  { to: '/route-planner', label: 'Routes', Icon: Route },
  { to: '/clients', label: 'Customers', Icon: Users },
  { to: '/more', label: 'More', Icon: MoreHorizontal },
]
export function activeMobileTab(path: string, origin?: string) {
  if (path === '/' || path === '/revenue-performance') return 0
  if (
    path === '/dispatch' ||
    path.startsWith('/diary') ||
    (path.startsWith('/records/job/') && origin !== 'clients')
  )
    return 1
  if (path === '/route-planner') return 2
  if (
    path === '/passport' ||
    path.startsWith('/clients') ||
    (path.startsWith('/records/job/') && origin === 'clients')
  )
    return 3
  return 4
}
const clamp = (n: number) => Math.max(0, Math.min(tabs.length - 1, n))
type Gesture = {
  id: number
  initialX: number
  tab: number
  moved: boolean
}
export default function MobileTabBar() {
  const location = useLocation()
  const navigate = useNavigate()
  const active = activeMobileTab(location.pathname, location.state?.mhOrigin)
  const gesture = useRef<Gesture | null>(null)
  const [lens, setLens] = useState<number | null>(null)
  const [pressed, setPressed] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [preview, setPreview] = useState<number | null>(null)
  const buttons = useRef<(HTMLButtonElement | null)[]>([])
  const shown = preview ?? active
  function go(index: number) {
    navigate(tabs[index].to)
  }
  function position(x: number) {
    const first = buttons.current[0]?.getBoundingClientRect()
    const last = buttons.current[tabs.length - 1]?.getBoundingClientRect()
    if (!first || !last) return active
    const a = first.left + first.width / 2
    const b = last.left + last.width / 2
    return b > a ? clamp(((x - a) / (b - a)) * (tabs.length - 1)) : active
  }
  function down(e: PointerEvent<HTMLElement>) {
    if (!e.isPrimary || e.button !== 0 || gesture.current) return
    const p = position(e.clientX)
    gesture.current = {
      id: e.pointerId,
      initialX: e.clientX,
      tab: Math.round(p),
      moved: false,
    }
    e.currentTarget.setPointerCapture(e.pointerId)
    setPressed(true)
    setLens(Math.round(p))
    setPreview(Math.round(p))
  }
  function move(e: PointerEvent<HTMLElement>) {
    const g = gesture.current
    if (!g || g.id !== e.pointerId) return
    if (Math.abs(e.clientX - g.initialX) > 5) g.moved = true
    if (!g.moved) return
    setDragging(true)
    const p = position(e.clientX)
    setLens(p)
    setPreview(Math.round(p))
  }
  function finish(e: PointerEvent<HTMLElement>, cancelled = false) {
    const g = gesture.current
    if (!g || g.id !== e.pointerId) return
    gesture.current = null
    if (e.currentTarget.hasPointerCapture(e.pointerId))
      e.currentTarget.releasePointerCapture(e.pointerId)
    setPressed(false)
    setDragging(false)
    setLens(null)
    setPreview(null)
    if (!cancelled) go(g.moved ? Math.round(position(e.clientX)) : g.tab)
  }
  function key(e: KeyboardEvent<HTMLButtonElement>, i: number) {
    const next =
      e.key === 'ArrowRight'
        ? (i + 1) % tabs.length
        : e.key === 'ArrowLeft'
          ? (i + tabs.length - 1) % tabs.length
          : e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? tabs.length - 1
              : null
    if (next === null) return
    e.preventDefault()
    buttons.current[next]?.focus()
    go(next)
  }
  return (
    <nav
      className="mobile-tabbar"
      aria-label="Quick navigation"
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={(e) => finish(e)}
      onPointerCancel={(e) => finish(e, true)}
      onLostPointerCapture={(e) => finish(e, true)}
    >
      <div
        role="tablist"
        aria-label="Workspace tabs"
        className={
          'w-glass-track' +
          (pressed ? ' is-pressed' : '') +
          (dragging ? ' is-tracking' : '')
        }
      >
        <span
          className="w-glass-lens"
          aria-hidden="true"
          style={{
            transform:
              'translateX(clamp(var(--w-lens-min, 0%), ' +
              (lens ?? active) * 100 +
              '%, var(--w-lens-max, 400%))) scale(var(--w-lens-scale, 1))',
          }}
        />
        {tabs.map(({ to, label, Icon }, i) => (
          <button
            type="button"
            role="tab"
            key={to}
            ref={(el) => {
              buttons.current[i] = el
            }}
            aria-label={label === 'More' ? 'More workspaces' : label}
            aria-selected={active === i}
            tabIndex={active === i ? 0 : -1}
            className={shown === i ? 'active' : ''}
            onKeyDown={(e) => key(e, i)}
            onClick={(e) => {
              if (e.detail === 0) go(i)
            }}
          >
            <Icon size={22} strokeWidth={1.8} />
            <span>{label}</span>
          </button>
        ))}
      </div>
    </nav>
  )
}
