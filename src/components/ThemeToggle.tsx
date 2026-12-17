import { useSyncExternalStore } from 'react'
import { Moon, Sun } from 'lucide-react'

type Theme = 'light' | 'dark'
const storageKey = 'whitfieldos-theme'
const listeners = new Set<() => void>()

function readTheme(): Theme {
  try {
    return window.localStorage.getItem(storageKey) === 'dark' ? 'dark' : 'light'
  } catch {
    return 'light'
  }
}

let theme = readTheme()

function reflectTheme() {
  if (typeof document === 'undefined') return
  document.documentElement.dataset.theme = theme
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', theme === 'dark' ? '#151b1e' : '#f2f4f4')
}

function setTheme(next: Theme) {
  theme = next
  reflectTheme()
  try {
    window.localStorage.setItem(storageKey, next)
  } catch {
    // The switch still works for this visit if storage is unavailable.
  }
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function getSnapshot() {
  return theme
}

reflectTheme()

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key !== storageKey && event.key !== null) return
    theme = readTheme()
    reflectTheme()
    listeners.forEach((listener) => listener())
  })
}

export default function ThemeToggle({
  className = '',
}: {
  className?: string
}) {
  const current = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
  const dark = current === 'dark'
  return (
    <button
      type="button"
      className={`theme-toggle ${className}`}
      title={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      aria-label="Dark mode"
      aria-pressed={dark}
      onClick={() => setTheme(dark ? 'light' : 'dark')}
    >
      {dark ? (
        <Sun size={19} aria-hidden="true" />
      ) : (
        <Moon size={19} aria-hidden="true" />
      )}
    </button>
  )
}
