import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChartNoAxesCombined, CircleAlert, Plug } from 'lucide-react'
import { Panel, PageHeader } from '../components/ui'
import {
  changeLabel,
  formatNumber,
  formatPercent,
  formatPosition,
  pageLabel,
  rangeLabel,
} from '../lib/googleReporting'
import type { GoogleReporting, MetricComparison } from '../lib/googleReporting'
import './marketing.css'

type LoadState =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; data: GoogleReporting }

function useGoogleReporting(): LoadState {
  const [state, setState] = useState<LoadState>({ kind: 'loading' })
  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/google/reporting', {
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok)
          throw new Error(
            response.status === 401
              ? 'Staff sign-in required to view Google reporting.'
              : 'Google reporting is unavailable right now.',
          )
        return (await response.json()) as GoogleReporting
      })
      .then((data) => setState({ kind: 'ready', data }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        setState({
          kind: 'error',
          message:
            error instanceof Error
              ? error.message
              : 'Google reporting is unavailable right now.',
        })
      })
    return () => controller.abort()
  }, [])
  return state
}

function Stat({
  label,
  value,
  metric,
  lowerIsBetter,
}: {
  label: string
  value: string
  metric?: MetricComparison
  lowerIsBetter?: boolean
}) {
  const change = changeLabel(metric, lowerIsBetter)
  return (
    <div className="marketing-stat">
      <span className="marketing-stat-label">{label}</span>
      <strong className="marketing-stat-value">{value}</strong>
      <span className={`marketing-change ${change.tone}`}>{change.text}</span>
    </div>
  )
}

function NotConnected({ compact }: { compact?: boolean }) {
  return (
    <div className="marketing-empty">
      <span className="marketing-empty-icon">
        <Plug size={20} />
      </span>
      <h3>Google reporting not connected</h3>
      <p>
        Connect Search Console and GA4 to see organic clicks, impressions,
        sessions and enquiries here — last 28 days against the prior 28.
        {compact
          ? ''
          : ' Setup is a one-time Google Cloud service account, granted read-only access in both platforms.'}
      </p>
      {!compact && (
        <Link className="button empty-action" to="/integrations">
          View integrations
        </Link>
      )}
    </div>
  )
}

function SourceError({ name, error }: { name: string; error: string }) {
  return (
    <p className="marketing-source-error">
      <CircleAlert size={15} /> {name}: {error}
    </p>
  )
}

function ReportBody({
  data,
  compact,
}: {
  data: GoogleReporting
  compact?: boolean
}) {
  const gsc = data.searchConsole
  const ga4 = data.analytics
  if (!gsc.configured && !ga4.configured)
    return <NotConnected compact={compact} />
  return (
    <div className="marketing-body">
      {gsc.configured && gsc.error && (
        <SourceError name="Search Console" error={gsc.error} />
      )}
      {ga4.configured && ga4.error && (
        <SourceError name="GA4" error={ga4.error} />
      )}
      <div className="marketing-stats">
        {gsc.configured && !gsc.error && (
          <>
            <Stat
              label="Organic clicks"
              value={formatNumber(gsc.clicks?.value ?? 0)}
              metric={gsc.clicks}
            />
            <Stat
              label="Impressions"
              value={formatNumber(gsc.impressions?.value ?? 0)}
              metric={gsc.impressions}
            />
            {!compact && (
              <>
                <Stat
                  label="Click-through rate"
                  value={formatPercent(gsc.ctr?.value ?? 0)}
                  metric={gsc.ctr}
                />
                <Stat
                  label="Average position"
                  value={formatPosition(gsc.position?.value ?? 0)}
                  metric={gsc.position}
                  lowerIsBetter
                />
              </>
            )}
          </>
        )}
        {ga4.configured && !ga4.error && (
          <>
            <Stat
              label="Sessions"
              value={formatNumber(ga4.sessions?.value ?? 0)}
              metric={ga4.sessions}
            />
            <Stat
              label={
                ga4.conversionMetric === 'keyEvents'
                  ? 'Key events'
                  : 'Conversions'
              }
              value={formatNumber(ga4.conversions?.value ?? 0)}
              metric={ga4.conversions}
            />
            {!compact && (
              <Stat
                label="Users"
                value={formatNumber(ga4.totalUsers?.value ?? 0)}
                metric={ga4.totalUsers}
              />
            )}
          </>
        )}
      </div>

      {gsc.configured && !gsc.error && (gsc.topQueries?.length ?? 0) > 0 && (
        <div className="marketing-list">
          <h4>Top search queries</h4>
          {(compact ? gsc.topQueries!.slice(0, 3) : gsc.topQueries!).map(
            (row) => (
              <div className="marketing-row" key={row.query}>
                <span className="marketing-row-name">{row.query}</span>
                <span className="marketing-row-metrics">
                  {formatNumber(row.clicks)} clicks ·{' '}
                  {formatNumber(row.impressions)} impressions · pos{' '}
                  {formatPosition(row.position)}
                </span>
              </div>
            ),
          )}
        </div>
      )}

      {!compact &&
        gsc.configured &&
        !gsc.error &&
        (gsc.topPages?.length ?? 0) > 0 && (
          <div className="marketing-list">
            <h4>Top pages in search</h4>
            {gsc.topPages!.map((row) => (
              <div className="marketing-row" key={row.page}>
                <span className="marketing-row-name">
                  {pageLabel(row.page)}
                </span>
                <span className="marketing-row-metrics">
                  {formatNumber(row.clicks)} clicks ·{' '}
                  {formatNumber(row.impressions)} impressions
                </span>
              </div>
            ))}
          </div>
        )}

      {ga4.configured && !ga4.error && (ga4.channels?.length ?? 0) > 0 && (
        <div className="marketing-list">
          <h4>Sessions by channel</h4>
          {(compact ? ga4.channels!.slice(0, 3) : ga4.channels!).map((row) => (
            <div className="marketing-row" key={row.channel}>
              <span className="marketing-row-name">{row.channel}</span>
              <span className="marketing-row-metrics">
                {formatNumber(row.sessions)} sessions
              </span>
            </div>
          ))}
        </div>
      )}

      {!compact &&
        ga4.configured &&
        !ga4.error &&
        (ga4.topPages?.length ?? 0) > 0 && (
          <div className="marketing-list">
            <h4>Most viewed pages</h4>
            {ga4.topPages!.map((row) => (
              <div className="marketing-row" key={row.page}>
                <span className="marketing-row-name">
                  {pageLabel(row.page)}
                </span>
                <span className="marketing-row-metrics">
                  {formatNumber(row.views)} views · {formatNumber(row.sessions)}{' '}
                  sessions
                </span>
              </div>
            ))}
          </div>
        )}

      <p className="marketing-footnote">
        {gsc.configured && !gsc.error && (
          <>Search Console {rangeLabel(gsc.range)} (data lags a few days). </>
        )}
        {ga4.configured && !ga4.error && <>GA4 {rangeLabel(ga4.range)}.</>}
      </p>
    </div>
  )
}

/** Compact dashboard card. */
export function MarketingPerformanceCard() {
  const state = useGoogleReporting()
  return (
    <Panel
      title="Marketing Performance"
      action={{ label: 'Explore', to: '/marketing' }}
    >
      {state.kind === 'loading' && (
        <div className="marketing-empty">
          <span className="marketing-empty-icon">
            <ChartNoAxesCombined size={20} />
          </span>
          <p>Loading Google reporting…</p>
        </div>
      )}
      {state.kind === 'error' && (
        <div className="marketing-empty">
          <p>{state.message}</p>
        </div>
      )}
      {state.kind === 'ready' && <ReportBody data={state.data} compact />}
    </Panel>
  )
}

/** Full /marketing page. */
export default function MarketingPerformance() {
  const state = useGoogleReporting()
  return (
    <>
      <PageHeader
        title="Marketing Performance"
        description="Search Console and GA4, last 28 days against the prior 28. Read-only reporting."
      >
        <Link className="button secondary" to="/">
          Back to Dashboard
        </Link>
      </PageHeader>
      <section className="panel marketing-page">
        {state.kind === 'loading' && (
          <div className="marketing-empty">
            <p>Loading Google reporting…</p>
          </div>
        )}
        {state.kind === 'error' && (
          <div className="marketing-empty">
            <p>{state.message}</p>
          </div>
        )}
        {state.kind === 'ready' && <ReportBody data={state.data} />}
      </section>
    </>
  )
}
