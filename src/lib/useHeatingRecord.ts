import { useEffect, useState } from 'react'
import { readApi } from './dispatchData'
import type { HeatingRecord } from './heatingRecord'

export function useHeatingRecord(path: string, refresh = 0) {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<{
    path: string
    refresh: number
    attempt: number
    record: HeatingRecord | null
    failed: boolean
  } | null>(null)
  const current =
    result?.path === path &&
    result.refresh === refresh &&
    result.attempt === attempt
      ? result
      : null
  useEffect(() => {
    if (!path) return
    const controller = new AbortController()
    void readApi<{ record: HeatingRecord | null }>(path, controller.signal)
      .then(({ record }) => {
        if (controller.signal.aborted) return
        if (record !== null && (!record?.details || !record?.version))
          throw new Error('Invalid record')
        setResult({ path, refresh, attempt, record, failed: false })
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setResult({ path, refresh, attempt, record: null, failed: true })
      })
    return () => controller.abort()
  }, [path, refresh, attempt])
  return {
    record: current?.record ?? null,
    loading: !current,
    failed: current?.failed ?? false,
    reload: () => setAttempt((n) => n + 1),
    setRecord: (record: HeatingRecord) =>
      setResult({ path, refresh, attempt, record, failed: false }),
  }
}
