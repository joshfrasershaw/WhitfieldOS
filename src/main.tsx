import { StrictMode, Component, lazy, Suspense } from 'react'
import type { ReactNode, ErrorInfo } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Routes, Route, Link } from 'react-router-dom'
import Layout from './components/Layout'
import Dashboard from './features/Dashboard'
import {
  MoreScreen,
  EngineerScreen,
  EngineerDiary,
  CustomerHub,
  CustomerAction,
  CustomerMessages,
  ClientDirectory,
  ClientRecord,
  ClientContacts,
  ClientHistory,
  JobRecordScreen,
  JobDescription,
  JobAppointments,
  JobBilling,
} from './features/MobileHierarchy'
import Workspace from './features/Workspace'
import Inventory from './features/Inventory'
import Dispatch from './features/Dispatch'
import RevenuePerformance from './features/RevenuePerformance'
import MarketingPerformance from './features/MarketingPerformance'
import CustomerPassport from './features/CustomerPassport'
// Lazy so the scheduler's embedded post images split into their own
// chunk and only load when the Social Media tab is opened.
const SocialMedia = lazy(() => import('./features/SocialMedia'))
import { modules } from './config/navigation'
import './styles.css'
import './feature-styles.css'
import './brand.css'
import './mobile.css'
import './design-tokens.css'
import './mobile-brand.css'
import './theme.css'
class ErrorBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('WhitfieldOS rendering error', error, info.componentStack)
  }
  render() {
    return this.state.failed ? (
      <div className="fatal-error">
        <h1>Something interrupted the workspace.</h1>
        <p>Please reload to return to WhitfieldOS.</p>
        <button className="button" onClick={() => window.location.reload()}>
          Reload workspace
        </button>
      </div>
    ) : (
      this.props.children
    )
  }
}
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Dashboard />} />
            <Route path="more" element={<MoreScreen />} />
            <Route path="diary" element={<EngineerScreen />} />
            <Route path="diary/:staffId" element={<EngineerDiary />} />
            <Route path="clients" element={<CustomerHub />} />
            <Route path="clients/directory" element={<ClientDirectory />} />
            <Route path="clients/manage" element={<ClientDirectory />} />
            <Route path="clients/new" element={<CustomerAction kind="new" />} />
            <Route
              path="clients/booking"
              element={<CustomerAction kind="booking" />}
            />
            <Route path="clients/messages" element={<CustomerMessages />} />
            <Route path="clients/:id/messages" element={<CustomerMessages />} />
            <Route path="clients/:id" element={<ClientRecord />} />
            <Route path="clients/:id/contacts" element={<ClientContacts />} />
            <Route path="clients/:id/history" element={<ClientHistory />} />
            <Route path="records/job/:id" element={<JobRecordScreen />} />
            <Route
              path="records/job/:id/description"
              element={<JobDescription />}
            />
            <Route
              path="records/job/:id/appointments"
              element={<JobAppointments />}
            />
            <Route path="records/job/:id/billing" element={<JobBilling />} />
            {modules
              .filter((m) => m.id)
              .map((m) => (
                <Route
                  key={m.id}
                  path={m.id}
                  element={
                    m.id === 'passport' ? (
                      <CustomerPassport />
                    ) : m.id === 'inventory' ? (
                      <Inventory />
                    ) : m.id === 'dispatch' ? (
                      <Dispatch />
                    ) : m.id === 'revenue-performance' ? (
                      <RevenuePerformance />
                    ) : m.id === 'marketing' ? (
                      <MarketingPerformance />
                    ) : m.id === 'social' ? (
                      <Suspense
                        fallback={
                          <section className="panel">
                            <p>Loading social media scheduler…</p>
                          </section>
                        }
                      >
                        <SocialMedia />
                      </Suspense>
                    ) : (
                      <Workspace key={m.id} module={m} />
                    )
                  }
                />
              ))}
            <Route
              path="*"
              element={
                <section className="panel not-found">
                  <p className="eyebrow">404 · PAGE NOT FOUND</p>
                  <h1>This page is off the map.</h1>
                  <p>Return to the Dashboard.</p>
                  <Link className="button" to="/">
                    Return to Dashboard
                  </Link>
                </section>
              }
            />
          </Route>
        </Routes>
      </BrowserRouter>
    </ErrorBoundary>
  </StrictMode>,
)

// Do not install a service worker in development. Authenticated data is never cached.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener(
    'load',
    () => {
      void navigator.serviceWorker.register('/sw.js').catch(() => {
        /* Online workspace remains available. */
      })
    },
    { once: true },
  )
}
