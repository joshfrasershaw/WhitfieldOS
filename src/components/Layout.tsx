import { useEffect, useRef, useState } from 'react'
import {
  NavLink,
  Outlet,
  Link,
  useLocation,
  useNavigationType,
  useNavigate,
} from 'react-router-dom'
import {
  ArrowRight,
  LayoutDashboard,
  CalendarDays,
  Route,
  Users,
  MoreHorizontal,
  Bell,
  ChevronDown,
  ChevronsLeft,
  ChevronsRight,
  Command,
  Menu,
  Search,
  X,
  ShieldCheck,
} from 'lucide-react'
import { groups, modules } from '../config/navigation'
declare const __WOS_BUILD_SHA__: string
const runningCommit = /^[a-f0-9]{40}$/.test(__WOS_BUILD_SHA__)
  ? __WOS_BUILD_SHA__
  : ''
type CommitInfo = { sha: string; message: string; date: string }
function LatestCommit() {
  const [commit, setCommit] = useState<CommitInfo | null>(null)
  const [unavailable, setUnavailable] = useState(false)
  const [checkedAt, setCheckedAt] = useState('')
  useEffect(() => {
    let active = true
    const controller = new AbortController()
    async function refresh() {
      try {
        const response = await fetch(
          'https://api.github.com/repos/joshfrasershaw/WhitfieldOS/commits/main',
          { signal: controller.signal, cache: 'no-cache' },
        )
        if (!response.ok) throw new Error('Commit unavailable')
        const data = await response.json()
        if (
          !/^[a-f0-9]{40}$/.test(data.sha) ||
          typeof data.commit?.message !== 'string'
        )
          throw new Error('Invalid commit')
        if (active) {
          setCommit({
            sha: data.sha,
            message: data.commit.message.split('\n')[0],
            date: data.commit.committer?.date || '',
          })
          setUnavailable(false)
          setCheckedAt(
            new Date().toLocaleTimeString('en-GB', {
              timeZone: 'Europe/London',
              hour: '2-digit',
              minute: '2-digit',
            }),
          )
        }
      } catch {
        if (active) setUnavailable(true)
      }
    }
    void refresh()
    const timer = window.setInterval(() => {
      if (!document.hidden) void refresh()
    }, 300000)
    return () => {
      active = false
      controller.abort()
      window.clearInterval(timer)
    }
  }, [])
  return (
    <div
      className="build-info"
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: '7px 24px',
        fontSize: 11,
        color: '#565c5d',
        borderBottom: '1px solid #dde2e4',
        background: '#f8fafb',
        minWidth: 0,
      }}
    >
      <span style={{ flexShrink: 0, fontWeight: 600 }}>
        Running build {runningCommit ? runningCommit.slice(0, 7) : 'unknown'}
      </span>
      <span
        className="build-main-label"
        style={{ flexShrink: 0, color: '#657478' }}
      >
        · Latest main
      </span>
      {commit ? (
        <a
          href={
            'https://github.com/joshfrasershaw/WhitfieldOS/commit/' + commit.sha
          }
          target="_blank"
          rel="noreferrer"
          title={commit.message}
          style={{
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            color: '#315879',
          }}
        >
          {commit.sha.slice(0, 7)}
          <span className="build-message"> · {commit.message}</span>
        </a>
      ) : (
        <span>{unavailable ? 'Unavailable' : 'Checking…'}</span>
      )}
      <span
        className="build-status"
        style={{ flexShrink: 0, marginLeft: 'auto' }}
      >
        {unavailable
          ? 'GitHub check failed'
          : commit && runningCommit
            ? commit.sha === runningCommit
              ? 'Up to date'
              : 'Newer code on main · reload after deployment'
            : 'Build not verified'}
        <span className="build-checked">
          {checkedAt ? ' · Checked ' + checkedAt : ''}
        </span>
      </span>
    </div>
  )
}
export default function Layout() {
  const [collapsed, setCollapsed] = useState(false),
    [mobile, setMobile] = useState(false),
    [closed, setClosed] = useState<string[]>([])
  const [dialog, setDialog] = useState<
      'search' | 'notifications' | 'profile' | null
    >(null),
    [query, setQuery] = useState('')
  const dialogRef = useRef<HTMLDialogElement>(null),
    triggerRef = useRef<HTMLElement | null>(null)
  const sidebarRef = useRef<HTMLElement>(null)
  const menuRef = useRef<HTMLButtonElement>(null)
  const location = useLocation()
  const navigationType = useNavigationType()
  const navigate = useNavigate()
  const scrollPositions = useRef(new Map<string, number>())
  useEffect(() => {
    const key = location.key
    const target =
      navigationType === 'POP' ? scrollPositions.current.get(key) || 0 : 0
    const frame = requestAnimationFrame(() => window.scrollTo(0, target))
    const save = () => {
      scrollPositions.current.set(key, window.scrollY)
    }
    window.addEventListener('scroll', save, { passive: true })
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', save)
    }
  }, [location.key, navigationType])
  const mobileTriggerRef = useRef<HTMLElement | null>(null)
  const [online, setOnline] = useState(() => navigator.onLine)
  useEffect(() => {
    const update = () => setOnline(navigator.onLine)
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])
  useEffect(() => {
    const media = window.matchMedia('(max-width: 800px)')
    const onResize = () => {
      if (!media.matches) setMobile(false)
    }
    media.addEventListener('change', onResize)
    return () => media.removeEventListener('change', onResize)
  }, [])
  useEffect(() => {
    if (!mobile) return
    const menuButton = mobileTriggerRef.current || menuRef.current
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    Array.from(
      sidebarRef.current?.querySelectorAll<HTMLElement>('a,button') ?? [],
    )
      .find((el) => el.offsetParent !== null)
      ?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobile(false)
        menuButton?.focus()
      }
      if (event.key !== 'Tab') return
      const items = Array.from(
        sidebarRef.current?.querySelectorAll<HTMLElement>('a,button') ?? [],
      ).filter((el) => el.offsetParent !== null)
      const first = items[0],
        last = items[items.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last?.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first?.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', onKey)
      menuButton?.focus()
    }
  }, [mobile])
  useEffect(() => {
    const title = modules.find(
      (m) => location.pathname === (m.id ? `/${m.id}` : '/'),
    )?.title
    document.title = `WhitfieldOS · ${title === 'Overview' ? 'Dashboard' : title || (location.pathname.startsWith('/diary') ? 'Diary' : location.pathname.startsWith('/clients') ? 'Customers' : location.pathname.startsWith('/records/job/') ? 'Job details' : location.pathname === '/more' ? 'More' : 'Page not found')}`
  }, [location.pathname])
  useEffect(() => {
    if (dialog) {
      triggerRef.current = document.activeElement as HTMLElement
      dialogRef.current?.showModal()
    } else if (dialogRef.current?.open) {
      dialogRef.current.close()
      triggerRef.current?.focus()
    }
  }, [dialog])
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault()
        setDialog((d) => (d ? null : 'search'))
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])
  function closeNav() {
    setMobile(false)
    setDialog(null)
  }
  return (
    <div className={`app-shell ${collapsed ? 'sidebar-collapsed' : ''}`}>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      {mobile && (
        <button
          className="sidebar-scrim"
          aria-label="Close navigation"
          onClick={() => setMobile(false)}
        />
      )}
      <aside
        ref={sidebarRef}
        className={`sidebar ${mobile ? 'mobile-open' : ''}`}
        aria-label="Main navigation"
        id="sidebar"
      >
        <Link
          to="/"
          className="brand"
          onClick={closeNav}
          aria-label="WhitfieldOS home"
        >
          <span className="brand-image-frame">
            <img
              className="brand-image"
              src="/brand/whitfield-logo.png"
              alt=""
              width={329}
              height={106}
              onError={(event) => {
                event.currentTarget.hidden = true
                event.currentTarget.parentElement?.classList.add(
                  'brand-image-missing',
                )
              }}
            />
            <span className="brand-image-fallback" aria-hidden="true">
              Whitfield
            </span>
          </span>
          <span className="brand-system-label">OPERATIONS SYSTEM</span>
        </Link>
        <button
          className="mobile-nav-close icon-button"
          aria-label="Close menu"
          onClick={() => setMobile(false)}
        >
          <X size={18} />
        </button>
        <div className="mobile-sheet-title">
          <span className="app-sheet-handle" aria-hidden="true" />
          <h2>More</h2>
          <p>Whitfield workspace</p>
        </div>
        <div className="workspace-label">
          <span className="workspace-avatar">W</span>
          <span>
            Whitfield workspace<small>Business operations</small>
          </span>
          <ShieldCheck size={15} />
        </div>
        <nav>
          {groups.map((group) => (
            <div className="nav-group" key={group.title}>
              <button
                className="nav-category"
                aria-expanded={!closed.includes(group.title)}
                title={group.title}
                onClick={() => {
                  if (collapsed) setCollapsed(false)
                  setClosed((c) =>
                    c.includes(group.title)
                      ? c.filter((t) => t !== group.title)
                      : [...c, group.title],
                  )
                }}
              >
                <span>{group.title}</span>
                <ChevronDown
                  size={12}
                  className={closed.includes(group.title) ? 'rotated' : ''}
                />
              </button>
              {!closed.includes(group.title) &&
                group.items.map((item) => (
                  <NavLink
                    key={item.id}
                    to={`/${item.id}`}
                    end={item.id === ''}
                    onClick={closeNav}
                    title={collapsed ? item.title : undefined}
                    className={({ isActive }) =>
                      `nav-item ${isActive ? 'active' : ''}`
                    }
                  >
                    <item.icon size={17} strokeWidth={1.6} />
                    <span>{item.title}</span>
                    {item.id === '' && <span className="nav-dot" />}
                  </NavLink>
                ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="foundation-label">
            <span className="status-dot" />
            <span>V1 · Foundation</span>
          </div>
          <button
            className="collapse-button"
            onClick={() => {
              setCollapsed(!collapsed)
              setMobile(false)
            }}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? (
              <ChevronsRight size={17} />
            ) : (
              <>
                <ChevronsLeft size={17} />
                <span>Collapse sidebar</span>
              </>
            )}
          </button>
        </div>
      </aside>
      <div className="workspace" inert={mobile || undefined}>
        <header className="topbar">
          <div className="breadcrumb">
            <button
              className="icon-button mobile-menu"
              ref={menuRef}
              aria-label="Open navigation"
              aria-expanded={mobile}
              aria-controls="sidebar"
              onClick={(event) => {
                mobileTriggerRef.current = event.currentTarget
                navigate('/more')
              }}
            >
              <Menu size={21} />
            </button>
            <Link
              to="/"
              className="mobile-wordmark"
              aria-label="WhitfieldOS home"
            >
              <img
                src="/icons/whitfield-180.png"
                width={30}
                height={30}
                alt=""
              />
              <strong>WhitfieldOS</strong>
            </Link>
            <span className="breadcrumb-brand">Workspace</span>
            <span className="breadcrumb-slash">/</span>
            <span className="breadcrumb-page">
              {modules.find((m) => location.pathname === `/${m.id}`)?.title ||
                'Page not found'}
            </span>
          </div>
          <div className="topbar-actions">
            <button
              className="search-trigger"
              aria-label="Search workspace"
              onClick={() => setDialog('search')}
            >
              <Search size={16} />
              <span>Search workspace</span>
              <kbd>
                <Command size={10} /> K
              </kbd>
            </button>
            <span className="topbar-divider" />
            <button
              className="icon-button"
              aria-label="Notifications"
              onClick={() => setDialog('notifications')}
            >
              <Bell size={18} />
            </button>
            <button
              className="profile-avatar"
              aria-label="Workspace profile"
              onClick={() => setDialog('profile')}
            >
              W
            </button>
          </div>
        </header>
        <div className="desktop-build">
          <LatestCommit />
        </div>
        {!online && (
          <div className="offline-banner" role="status">
            Offline · reconnect to refresh live business data.
          </div>
        )}
        <main id="main" tabIndex={-1}>
          {location.pathname === '/more' && (
            <div className="app-more-tools">
              <button onClick={() => setDialog('search')}>
                <Search size={20} />
                Search
              </button>
              <button onClick={() => setDialog('notifications')}>
                <Bell size={20} />
                Notifications
              </button>
              <button onClick={() => setDialog('profile')}>
                <span className="app-more-avatar">W</span>Profile
              </button>
            </div>
          )}
          <Outlet />
        </main>
        <nav className="mobile-tabbar" aria-label="Quick navigation">
          {[
            { to: '/', label: 'Home', icon: LayoutDashboard },
            { to: '/diary', label: 'Diary', icon: CalendarDays },
            { to: '/route-planner', label: 'Routes', icon: Route },
            { to: '/clients', label: 'Customers', icon: Users },
          ].map((tab) => (
            <NavLink
              key={tab.to}
              to={tab.to}
              end={tab.to === '/'}
              className={({ isActive }) =>
                isActive ||
                (tab.to === '/clients' &&
                  location.pathname.startsWith('/records/job/') &&
                  location.state?.mhOrigin === 'clients') ||
                (tab.to === '/' &&
                  location.pathname === '/revenue-performance') ||
                (tab.to === '/diary' &&
                  (location.pathname === '/dispatch' ||
                    (location.pathname.startsWith('/records/job/') &&
                      location.state?.mhOrigin !== 'clients')))
                  ? 'active'
                  : ''
              }
            >
              <tab.icon size={22} strokeWidth={1.8} />
              <span>{tab.label}</span>
            </NavLink>
          ))}
          <NavLink
            to="/more"
            aria-label="More workspaces"
            className={({ isActive }) =>
              isActive ||
              (![
                '/',
                '/dispatch',
                '/route-planner',
                '/revenue-performance',
              ].includes(location.pathname) &&
                !location.pathname.startsWith('/clients') &&
                !location.pathname.startsWith('/diary') &&
                !location.pathname.startsWith('/records/job/'))
                ? 'active'
                : ''
            }
          >
            <MoreHorizontal size={23} />
            <span>More</span>
          </NavLink>
        </nav>
        <footer className="app-footer">
          <span>
            WHITFIELD<span className="footer-os">OS</span>{' '}
            <span className="footer-separator">/</span> Built around your
            business.
          </span>
          <span>
            Foundation release <span className="status-dot" />
          </span>
        </footer>
      </div>
      <dialog
        ref={dialogRef}
        onCancel={() => setDialog(null)}
        onClick={(e) => {
          if (e.target === e.currentTarget) setDialog(null)
        }}
        className="workspace-dialog"
        aria-labelledby="dialog-title"
      >
        <div className="dialog-header">
          <h2 id="dialog-title">
            {dialog === 'search'
              ? 'Find your workspace'
              : dialog === 'notifications'
                ? 'Notifications'
                : 'Whitfield workspace'}
          </h2>
          <button
            className="icon-button"
            aria-label="Close dialog"
            onClick={() => setDialog(null)}
          >
            <X size={20} />
          </button>
        </div>
        {dialog === 'search' ? (
          <>
            <label className="search-input">
              <Search size={19} />
              <input
                autoFocus
                placeholder="Search pages, departments, tools…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <div className="search-results">
              {modules
                .filter((m) =>
                  `${m.title} ${m.description}`
                    .toLowerCase()
                    .includes(query.toLowerCase()),
                )
                .map((m) => (
                  <Link key={m.id} to={`/${m.id}`} onClick={closeNav}>
                    <m.icon size={18} />
                    <span>{m.title}</span>
                    <ArrowRight size={15} />
                  </Link>
                ))}
              {!modules.some((m) =>
                `${m.title} ${m.description}`
                  .toLowerCase()
                  .includes(query.toLowerCase()),
              ) && (
                <p className="dialog-copy">
                  No pages found. Try “finance”, “jobs” or “marketing”.
                </p>
              )}
            </div>
          </>
        ) : dialog === 'notifications' ? (
          <div className="dialog-copy">
            <Bell size={28} />
            <h3>No notifications connected</h3>
            <p>
              Future alerts and activity will appear here once your systems are
              connected. There are no live alerts in this foundation release.
            </p>
            <Link to="/alerts" className="button secondary" onClick={closeNav}>
              View Alerts <ArrowRight size={15} />
            </Link>
          </div>
        ) : (
          <div className="dialog-copy">
            <span className="profile-avatar large">W</span>
            <h3>Whitfield Plumbing, Heating & Cooling</h3>
            <p>
              Staff access is protected by Cloudflare Access. Individual
              workspace permissions are not yet configured.
            </p>
            {dialog === 'profile' && (
              <details className="app-build-details">
                <summary>Build & deployment</summary>
                <LatestCommit />
              </details>
            )}
            <p>
              Install WhitfieldOS on iPhone or iPad: open the website in Safari,
              tap Share, then Add to Home Screen. Enable Open as Web App if
              offered.
            </p>
            <Link
              className="button secondary"
              to="/settings"
              onClick={closeNav}
            >
              Workspace settings <ArrowRight size={15} />
            </Link>
          </div>
        )}
      </dialog>
    </div>
  )
}
