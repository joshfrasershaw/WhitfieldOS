import { useEffect, useState } from 'react'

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
