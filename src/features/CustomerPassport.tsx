import { useEffect, useState } from 'react'
import {
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  FileText,
  Home,
  History,
  RefreshCw,
  Search,
  ShieldCheck,
  Wallet,
  Wrench,
} from 'lucide-react'
import { readApi } from '../lib/dispatchData'
import './passport.css'

type Job = {
  id: string
  number: string
  title: string
  status: string
  date: string
  completedDate: string
  invoiceDate: string
  invoiceSent: boolean
  grossPence: number | null
  paid: boolean
  workDone: string
}
type Document = {
  id: string
  jobId: string
  jobNumber: string
  name: string
  category: string
  date: string
}
type Appointment = {
  id: string
  jobId: string
  title: string
  start: string
  end: string
}
type Passport = {
  customer: { name: string; address: string }
  jobs: Job[]
  documents: Document[]
  appointments: Appointment[]
  checkedAt: string
  documentsIncomplete: boolean
  appointmentsIncomplete: boolean
}
const categories: Record<string, string> = {
  invoice: 'Invoice',
  quote: 'Quotation',
  warranty: 'Warranty',
  certificate: 'Certificate',
  service: 'Service record',
  manual: 'Manual',
}
const tabs = [
  { id: 'overview', label: 'Overview', icon: Home },
  { id: 'history', label: 'Service history', icon: History },
  { id: 'invoices', label: 'Invoices & quotes', icon: Wallet },
  { id: 'documents', label: 'Certificates & documents', icon: FileText },
  { id: 'warranties', label: 'Warranties', icon: ShieldCheck },
  { id: 'appointments', label: 'Appointments', icon: CalendarDays },
] as const
type Tab = (typeof tabs)[number]['id']

function date(value?: string, time = false) {
  if (!value || value.startsWith('0000-')) return 'Date not recorded'
  const d = new Date(value.replace(' ', 'T'))
  if (Number.isNaN(d.getTime())) return 'Date not recorded'
  return d.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...(time ? { hour: '2-digit', minute: '2-digit' } : {}),
  })
}
const amount = (pence: number) =>
  new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' }).format(
    pence / 100,
  )
const documentUrl = (d: Document) =>
  '/api/passport/document?' + new URLSearchParams({ id: d.id, job: d.jobId })

function DocumentRow({ doc }: { doc: Document }) {
  return (
    <a
      className="passport-document"
      href={documentUrl(doc)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={'Open PDF: ' + doc.name}
    >
      <span className="passport-icon">
        <FileText size={20} />
      </span>
      <span className="passport-row-text">
        <strong>{doc.name || categories[doc.category] || 'Document'}</strong>
        <small>
          {categories[doc.category] || 'Document'} · {date(doc.date)} · Job #
          {doc.jobNumber || '—'}
        </small>
      </span>
      <span className="passport-pdf">
        PDF <ExternalLink size={14} />
      </span>
    </a>
  )
}
function Empty({ children }: { children: string }) {
  return <p className="passport-empty">{children}</p>
}
function JobRow({ job, docs }: { job: Job; docs: Document[] }) {
  return (
    <details className="passport-job">
      <summary>
        <span className="passport-icon">
          <Wrench size={19} />
        </span>
        <span className="passport-row-text">
          <strong>{job.title}</strong>
          <small>
            {date(job.date)} · Job #{job.number || '—'}
          </small>
        </span>
        <span className="passport-status">
          {job.status === 'Work Order' ? 'Work order' : job.status}
        </span>
        <ChevronRight size={17} className="passport-chevron" />
      </summary>
      <div className="passport-job-detail">
        {job.workDone && (
          <div>
            <strong>Work completed</strong>
            <p className="passport-work">{job.workDone}</p>
          </div>
        )}
        {job.invoiceSent && job.grossPence !== null && (
          <p>
            Invoice total: <strong>{amount(job.grossPence)}</strong> ·{' '}
            {job.paid ? 'Paid' : 'Not marked as paid'}
          </p>
        )}
        {docs.length ? (
          docs.map((d) => <DocumentRow key={d.id} doc={d} />)
        ) : (
          <Empty>No customer documents recorded for this visit.</Empty>
        )}
      </div>
    </details>
  )
}

export default function CustomerPassport() {
  const [tab, setTab] = useState<Tab>('overview')
  const [refresh, setRefresh] = useState(0)
  const [query, setQuery] = useState('')
  const [data, setData] = useState<Passport | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    const controller = new AbortController()
    void readApi<Passport>('/api/passport', controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return
        if (
          !result.customer ||
          !Array.isArray(result.jobs) ||
          !Array.isArray(result.documents) ||
          !Array.isArray(result.appointments)
        )
          throw new Error('invalid_response')
        setData(result)
        setError('')
        setLoading(false)
      })
      .catch((e: unknown) => {
        if (controller.signal.aborted) return
        setData(null)
        setError(e instanceof Error ? e.message : 'passport_unavailable')
        setLoading(false)
      })
    return () => controller.abort()
  }, [refresh])
  function reload() {
    setLoading(true)
    setError('')
    setData(null)
    setRefresh((n) => n + 1)
  }
  function switchTab(next: Tab) {
    setTab(next)
    setQuery('')
  }
  const jobs = data?.jobs || []
  const docs = data?.documents || []
  const appointments = data?.appointments || []
  const completed = jobs.filter((j) => j.status === 'Completed')
  const latestService = completed
    .filter(
      (j) =>
        /service/i.test(j.title) &&
        j.completedDate &&
        !j.completedDate.startsWith('0000-'),
    )
    .sort((a, b) => b.completedDate.localeCompare(a.completedDate))[0]
  const match = (value: string) =>
    value.toLowerCase().includes(query.trim().toLowerCase())
  const visibleDocs = docs.filter((d) => {
    const category =
      tab === 'invoices'
        ? ['invoice', 'quote'].includes(d.category)
        : tab === 'warranties'
          ? d.category === 'warranty'
          : !['invoice', 'quote'].includes(d.category)
    return (
      category &&
      match(d.name + ' ' + categories[d.category] + ' ' + d.jobNumber)
    )
  })
  const errorMessage =
    error === 'staff_sign_in_required'
      ? 'Open WOS through your existing staff access to view your Passport.'
      : error === 'passport_not_configured'
        ? 'The private Passport customer record is not configured on this environment.'
        : 'Your Passport could not load from ServiceM8. Please try again.'

  return (
    <section className="passport">
      <header className="passport-header">
        <div className="passport-heading">
          <span className="passport-mark">
            <ShieldCheck size={27} />
          </span>
          <div>
            <p>WHITFIELD PLUMBING, HEATING & COOLING</p>
            <h1>Customer Passport</h1>
          </div>
        </div>
        <button
          className="passport-refresh"
          type="button"
          onClick={reload}
          disabled={loading}
        >
          <RefreshCw size={16} /> {loading ? 'Loading…' : 'Refresh'}
        </button>
      </header>
      {loading && (
        <div className="passport-card passport-notice" role="status">
          Loading your property records from ServiceM8…
        </div>
      )}
      {error && (
        <div className="passport-card passport-notice" role="alert">
          <strong>Passport unavailable</strong>
          <p>{errorMessage}</p>
          <button className="passport-refresh" onClick={reload}>
            Try again
          </button>
        </div>
      )}
      {data && !loading && (
        <>
          <div className="passport-property">
            <div className="passport-property-icon">
              <Home size={29} />
            </div>
            <div>
              <p>Your property</p>
              <h2>
                {data.customer.name.replace(
                  /\s+[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i,
                  '',
                )}
              </h2>
              <p className="passport-address">
                {data.customer.address || 'Address not recorded'}
              </p>
            </div>
            <div className="passport-live">
              <span>
                <CheckCircle2 size={16} /> Connected to ServiceM8
              </span>
              <small>Updated {date(data.checkedAt, true)}</small>
            </div>
          </div>
          <nav className="passport-tabs" aria-label="Passport sections">
            {tabs.map((t) => (
              <button
                type="button"
                key={t.id}
                aria-current={tab === t.id ? 'page' : undefined}
                onClick={() => switchTab(t.id)}
                className={tab === t.id ? 'active' : ''}
              >
                <t.icon size={17} />
                {t.label}
              </button>
            ))}
          </nav>
          {tab === 'overview' ? (
            <>
              <div className="passport-stats">
                <button
                  onClick={() => switchTab('history')}
                  className="passport-card passport-stat"
                >
                  <span>
                    <History size={19} /> Completed visits
                  </span>
                  <strong>{completed.length}</strong>
                  <small>
                    View service history <ChevronRight size={14} />
                  </small>
                </button>
                <button
                  onClick={() => switchTab('invoices')}
                  className="passport-card passport-stat"
                >
                  <span>
                    <Wallet size={19} /> Invoices & quotes
                  </span>
                  <strong>
                    {
                      docs.filter((d) =>
                        ['invoice', 'quote'].includes(d.category),
                      ).length
                    }
                  </strong>
                  <small>
                    View financial records <ChevronRight size={14} />
                  </small>
                </button>
                <button
                  onClick={() => switchTab('documents')}
                  className="passport-card passport-stat"
                >
                  <span>
                    <FileText size={19} /> Property documents
                  </span>
                  <strong>
                    {
                      docs.filter(
                        (d) => !['invoice', 'quote'].includes(d.category),
                      ).length
                    }
                  </strong>
                  <small>
                    View certificates & records <ChevronRight size={14} />
                  </small>
                </button>
              </div>
              {data.documentsIncomplete && (
                <p className="passport-warning" role="status">
                  Some documents could not be loaded. Counts may be incomplete;
                  refresh to try again.
                </p>
              )}
              <div className="passport-columns">
                <section className="passport-card">
                  <div className="passport-card-heading">
                    <h2>Latest service</h2>
                    <Wrench size={20} />
                  </div>
                  {latestService ? (
                    <>
                      <h3>{latestService.title}</h3>
                      <p className="passport-emphasis">
                        {date(latestService.completedDate)}
                      </p>
                      <p>Recorded completion in ServiceM8</p>
                      <button
                        className="passport-link"
                        onClick={() => switchTab('history')}
                      >
                        See service history <ChevronRight size={15} />
                      </button>
                    </>
                  ) : (
                    <Empty>
                      No completed service identified in your records.
                    </Empty>
                  )}
                </section>
                <section className="passport-card">
                  <div className="passport-card-heading">
                    <h2>Next appointment</h2>
                    <CalendarDays size={20} />
                  </div>
                  {appointments.length ? (
                    <>
                      <h3>{appointments[0].title}</h3>
                      <p className="passport-emphasis">
                        {date(appointments[0].start, true)}
                      </p>
                      <button
                        className="passport-link"
                        onClick={() => switchTab('appointments')}
                      >
                        View appointments <ChevronRight size={15} />
                      </button>
                    </>
                  ) : (
                    <Empty>
                      {data.appointmentsIncomplete
                        ? 'Appointment records could not be fully loaded.'
                        : 'No upcoming appointment recorded.'}
                    </Empty>
                  )}
                </section>
              </div>
              <section className="passport-card">
                <div className="passport-card-heading">
                  <h2>Recent documents</h2>
                  <button
                    className="passport-link"
                    onClick={() => switchTab('documents')}
                  >
                    Browse documents <ChevronRight size={15} />
                  </button>
                </div>
                {docs.length ? (
                  docs
                    .slice(0, 5)
                    .map((d) => <DocumentRow key={d.id} doc={d} />)
                ) : (
                  <Empty>
                    {data.documentsIncomplete
                      ? 'Document records could not be fully loaded.'
                      : 'No customer-facing PDFs found on your jobs.'}
                  </Empty>
                )}
              </section>
            </>
          ) : tab === 'appointments' ? (
            <section className="passport-card">
              <h2>Upcoming appointments</h2>
              {data.appointmentsIncomplete && (
                <p className="passport-warning">
                  Some appointment records could not be loaded.
                </p>
              )}
              {appointments.length ? (
                appointments.map((a) => (
                  <div className="passport-document" key={a.id}>
                    <span className="passport-icon">
                      <CalendarDays size={20} />
                    </span>
                    <span className="passport-row-text">
                      <strong>{a.title}</strong>
                      <small>
                        {date(a.start, true)} – {date(a.end, true)}
                      </small>
                    </span>
                  </div>
                ))
              ) : (
                <Empty>No upcoming appointments found.</Empty>
              )}
            </section>
          ) : (
            <section className="passport-card">
              <div className="passport-card-heading">
                <h2>{tabs.find((t) => t.id === tab)?.label}</h2>
                <label className="passport-search">
                  <Search size={17} />
                  <input
                    aria-label="Search Passport records"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search records…"
                  />
                </label>
              </div>
              {data.documentsIncomplete && (
                <p className="passport-warning">
                  Some documents could not be loaded. Refresh to retry.
                </p>
              )}
              {tab === 'history' ? (
                <>
                  {jobs.filter((j) =>
                    match(j.title + ' ' + j.number + ' ' + j.date),
                  ).length ? (
                    jobs
                      .filter((j) =>
                        match(j.title + ' ' + j.number + ' ' + j.date),
                      )
                      .map((j) => (
                        <JobRow
                          job={j}
                          key={j.id}
                          docs={docs.filter((d) => d.jobId === j.id)}
                        />
                      ))
                  ) : (
                    <Empty>
                      {query ? 'No matching visits.' : 'No visits recorded.'}
                    </Empty>
                  )}
                </>
              ) : (
                <>
                  {tab === 'warranties' && (
                    <p className="passport-helper">
                      Warranty certificates filed against your jobs. Expiry
                      dates are not inferred from installation or service dates.
                    </p>
                  )}
                  {visibleDocs.length ? (
                    visibleDocs.map((d) => <DocumentRow doc={d} key={d.id} />)
                  ) : (
                    <Empty>
                      {query
                        ? 'No matching documents.'
                        : tab === 'warranties'
                          ? 'No warranty certificates found on file.'
                          : 'No documents of this type found.'}
                    </Empty>
                  )}
                  {tab === 'invoices' && jobs.some((j) => j.invoiceSent) && (
                    <>
                      <h3 className="passport-subheading">Invoice records</h3>
                      {jobs
                        .filter(
                          (j) =>
                            j.invoiceSent &&
                            match(j.title + ' ' + j.number + ' invoice'),
                        )
                        .map((j) => (
                          <div className="passport-document" key={j.id}>
                            <span className="passport-icon">
                              <Wallet size={19} />
                            </span>
                            <span className="passport-row-text">
                              <strong>
                                {j.title} · #{j.number}
                              </strong>
                              <small>
                                {date(j.invoiceDate)} ·{' '}
                                {j.paid ? 'Paid' : 'Not marked as paid'}
                              </small>
                            </span>
                            <strong>
                              {j.grossPence === null
                                ? 'Amount not recorded'
                                : amount(j.grossPence)}
                            </strong>
                          </div>
                        ))}
                    </>
                  )}
                </>
              )}
            </section>
          )}
          <footer className="passport-footer">
            <ShieldCheck size={15} /> Private preview · Live records from
            ServiceM8 · Read-only
          </footer>
        </>
      )}
    </section>
  )
}
