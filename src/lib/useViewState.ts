import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

// Only view preferences and prospective route inputs; never persist records or GPS data.
// Reloading the page clears this in-memory state.
const views = new Map<string, unknown>()
export function useViewState<T>(key: string, initial: T | (() => T)) {
  const [value, setValue] = useState<T>(() =>
    views.has(key)
      ? (views.get(key) as T)
      : typeof initial === 'function'
        ? (initial as () => T)()
        : initial,
  )
  useEffect(() => {
    views.set(key, value)
  }, [key, value])
  return [value, setValue] as const
}

export function useReportDate(key: string, initial: () => string) {
  const location = useLocation()
  const navigate = useNavigate()
  const [saved, setSaved] = useViewState(key, initial)
  const requested = new URLSearchParams(location.search).get('date')
  const valid =
    !!requested &&
    /^\d{4}-\d{2}-\d{2}$/.test(requested) &&
    !Number.isNaN(Date.parse(requested + 'T12:00:00Z'))
  const date = valid ? requested! : saved
  function setDate(d: string) {
    setSaved(d)
    if (requested !== null) {
      const params = new URLSearchParams(location.search)
      params.set('date', d)
      navigate(
        { pathname: location.pathname, search: '?' + params.toString() },
        { replace: true, state: location.state },
      )
    }
  }
  return [date, setDate] as const
}
