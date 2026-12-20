import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { readApi } from '../lib/dispatchData'
import './passport.css'
import { useHeatingRecord } from '../lib/useHeatingRecord'
import { heatingName } from '../lib/heatingRecord'
import HeatingDetailsForm from './HeatingDetailsForm'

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
const screens = {
  home: 'Home',
  records: 'Your records',
  history: 'Service history',
  documents: 'Documents and certificates',
  invoices: 'Invoices',
  warranties: 'Warranty cover',
  appointments: 'Appointments',
  heating: 'Your heating system',
  contact: 'Contact',
  more: 'More',
  profile: 'Your account',
} as const
type Screen = keyof typeof screens
const recordScreens = [
  'history',
  'documents',
  'invoices',
  'warranties',
  'appointments',
] as const
const tabs = [
  { id: 'home', label: 'Home' },
  { id: 'records', label: 'Records' },
  { id: 'contact', label: 'Contact' },
  { id: 'more', label: 'More' },
] as const
const servicePhoto = '/brand/customer-boiler-service.jpg'
const boilerPhoto = '/brand/greenstar-4000.webp'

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

function Chevron() {
  return <span className="wc-chevron" aria-hidden="true" />
}
function DocumentRow({ doc }: { doc: Document }) {
  return (
    <a
      className="wc-row"
      href={documentUrl(doc)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={'Open PDF: ' + doc.name}
    >
      <span className="wc-row-text">
        <strong>{doc.name || categories[doc.category] || 'Document'}</strong>
        <small>
          {categories[doc.category] || 'Document'} · {date(doc.date)}
        </small>
      </span>
      <span className="wc-file">PDF</span>
      <Chevron />
    </a>
  )
}
function Empty({ children }: { children: string }) {
  return <p className="wc-empty">{children}</p>
}
function JobRow({ job, docs }: { job: Job; docs: Document[] }) {
  return (
    <details className="wc-job">
      <summary className="wc-row">
        <span className="wc-row-text">
          <strong>{job.title}</strong>
          <small>
            {date(job.date)} ·{' '}
            {job.status === 'Work Order' ? 'Scheduled' : job.status}
          </small>
        </span>
        <Chevron />
      </summary>
      <div className="wc-job-detail">
        {job.workDone && (
          <>
            <h3>Work completed</h3>
            <p className="wc-work">{job.workDone}</p>
          </>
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
  const [params, setParams] = useSearchParams()
  const requested = params.get('view') || 'home'
  const screen: Screen = Object.hasOwn(screens, requested)
    ? (requested as Screen)
    : 'home'
  const [refresh, setRefresh] = useState(0)
  const [query, setQuery] = useState('')
  const [data, setData] = useState<Passport | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [heroFailed, setHeroFailed] = useState(false)
  const [productFailed, setProductFailed] = useState(false)
  const heating = useHeatingRecord(data ? '/api/passport/heating' : '', refresh)

  useEffect(() => {
    document.title = 'Whitfield'
  }, [])
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [screen])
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
  function go(next: Screen) {
    setQuery('')
    setParams(next === 'home' ? {} : { view: next })
  }
  const jobs = data?.jobs || []
  const docs = data?.documents || []
  const appointments = data?.appointments || []
  const warrantyDocs = docs.filter((d) => d.category === 'warranty')
  const completed = jobs.filter((j) => j.status === 'Completed')
  const latestService = completed
    .filter(
      (j) =>
        /service/i.test(j.title) &&
        j.completedDate &&
        !j.completedDate.startsWith('0000-'),
    )
    .sort((a, b) => b.completedDate.localeCompare(a.completedDate))[0]
  // Only show a named model when it is explicitly mentioned in a completed
  // service/installation record or customer document. This is not an asset register.
  const mentions4000 = /(?:worcester(?: bosch)?\s+)?greenstar\s*4000\b/i.test(
    [...completed.map((j) => j.workDone), ...docs.map((d) => d.name)].join(' '),
  )
  const model = heating.record
    ? heatingName(heating.record.details) || 'Boiler details added'
    : mentions4000
      ? 'Worcester Bosch Greenstar 4000'
      : 'Model not recorded'
  const exact4000 = heating.record
    ? /^(worcester( bosch)? (greenstar )?|greenstar )4000$/i.test(
        heatingName(heating.record.details),
      )
    : mentions4000
  const showBoilerPhoto = !productFailed && (!heating.record || exact4000)
  const warrantyStatus = warrantyDocs.length
    ? 'Warranty certificate on file'
    : data?.documentsIncomplete
      ? 'Warranty records incomplete'
      : data
        ? 'No warranty certificate on file'
        : 'Warranty details unavailable'
  const firstName = data?.customer.name.trim().split(/\s+/)[0] || ''
  const match = (value: string) =>
    value.toLowerCase().includes(query.trim().toLowerCase())
  const visibleDocs = docs.filter((d) => {
    const category =
      screen === 'invoices'
        ? ['invoice', 'quote'].includes(d.category)
        : screen === 'warranties'
          ? d.category === 'warranty'
          : !['invoice', 'quote'].includes(d.category)
    return (
      category &&
      match(d.name + ' ' + categories[d.category] + ' ' + d.jobNumber)
    )
  })
  const visibleJobs = jobs.filter((j) =>
    match(j.title + ' ' + j.number + ' ' + j.date),
  )
  const invoiceJobs = jobs.filter(
    (j) => j.invoiceSent && match(j.title + ' ' + j.number + ' invoice'),
  )
  const activeTab =
    screen === 'home' || screen === 'heating'
      ? 'home'
      : screen === 'contact'
        ? 'contact'
        : screen === 'more' || screen === 'profile'
          ? 'more'
          : 'records'
  const errorMessage =
    error === 'staff_sign_in_required'
      ? 'Open Whitfield OS through your existing staff access to view your records.'
      : error === 'passport_not_configured'
        ? 'Your customer record has not been configured for this preview.'
        : 'Your records could not load. Please try again.'
  const recordRows = () =>
    recordScreens.map((id) => (
      <button key={id} type="button" className="wc-row" onClick={() => go(id)}>
        <span>{screens[id]}</span>
        <Chevron />
      </button>
    ))
  const detailScreen = !['home', 'records', 'contact', 'more'].includes(screen)

  return (
    <div className="wc-app">
      <header className="wc-header">
        <button
          className="wc-logo"
          type="button"
          onClick={() => go('home')}
          aria-label="Whitfield home"
        >
          <img
            src="/brand/whitfield-logo.png"
            alt="Whitfield Plumbing, Heating & Cooling"
            width={329}
            height={106}
          />
        </button>
        <button
          className="wc-profile"
          type="button"
          onClick={() => go('profile')}
          aria-label="Your account"
        >
          {firstName ? (
            firstName.charAt(0).toUpperCase()
          ) : (
            <span className="wc-person" aria-hidden="true" />
          )}
        </button>
      </header>
      <main className="wc-content" id="main">
        {detailScreen && (
          <button
            className="wc-back"
            type="button"
            onClick={() =>
              go(
                screen === 'heating'
                  ? 'home'
                  : screen === 'profile'
                    ? 'more'
                    : 'records',
              )
            }
          >
            <span aria-hidden="true">‹</span>{' '}
            {screen === 'heating'
              ? 'Home'
              : screen === 'profile'
                ? 'More'
                : 'Records'}
          </button>
        )}

        {screen === 'home' ? (
          <>
            <div className="wc-greeting">
              <h1>{firstName ? 'Hello ' + firstName : 'Welcome'}</h1>
              {data?.customer.address && (
                <p>{data.customer.address.replace(/\s*\n\s*/g, ', ')}</p>
              )}
            </div>
            <section
              className={'wc-hero' + (heroFailed ? ' wc-hero-no-image' : '')}
            >
              <div className="wc-hero-copy">
                <h2>
                  Your home,
                  <br />
                  looked after.
                </h2>
                <span className="wc-hero-rule" aria-hidden="true" />
                <p>Your records, documents and cover in one place.</p>
              </div>
              {!heroFailed && (
                <img
                  src={servicePhoto}
                  alt=""
                  referrerPolicy="no-referrer"
                  onError={() => setHeroFailed(true)}
                />
              )}
            </section>
            {loading && (
              <p className="wc-notice" role="status">
                Loading your records…
              </p>
            )}
            {error && (
              <section className="wc-notice" role="alert">
                <strong>Records unavailable</strong>
                <p>{errorMessage}</p>
                <button className="wc-inline" onClick={reload}>
                  Try again
                </button>
              </section>
            )}
            {data && (
              <>
                {appointments.length > 0 && (
                  <button
                    type="button"
                    className="wc-visit"
                    onClick={() => go('appointments')}
                  >
                    <span className="wc-row-text">
                      <strong>Your next appointment</strong>
                      <small>
                        {appointments[0].title} ·{' '}
                        {date(appointments[0].start, true)}
                      </small>
                    </span>
                    <Chevron />
                  </button>
                )}
                <button
                  className="wc-heating"
                  type="button"
                  onClick={() => go('heating')}
                >
                  {showBoilerPhoto && (
                    <div className="wc-product">
                      <img
                        src={boilerPhoto}
                        alt="Worcester Bosch Greenstar 4000 product photograph"
                        referrerPolicy="no-referrer"
                        onError={() => setProductFailed(true)}
                      />
                      {!exact4000 && <small>Example boiler</small>}
                    </div>
                  )}
                  <span className="wc-row-text">
                    <strong>Your heating system</strong>
                    <span>
                      {heating.loading
                        ? 'Loading boiler details…'
                        : heating.failed
                          ? 'Boiler details unavailable'
                          : model}
                    </span>
                    {!heating.loading && !heating.failed && (
                      <small className="wc-heating-action">
                        {heating.record
                          ? 'View or edit boiler details'
                          : 'Add your boiler details'}
                      </small>
                    )}
                    <small className={warrantyDocs.length ? 'wc-positive' : ''}>
                      {warrantyStatus}
                    </small>
                  </span>
                  <Chevron />
                </button>
              </>
            )}
            <section className="wc-records">
              <h2>Your records</h2>
              {recordRows()}
            </section>
            <button
              className="wc-primary"
              type="button"
              onClick={() => go('contact')}
            >
              Book a service
            </button>
          </>
        ) : (
          <>
            <h1 className="wc-page-title">{screens[screen]}</h1>
            {screen === 'records' ? (
              <section className="wc-records">{recordRows()}</section>
            ) : screen === 'contact' ? (
              <section className="wc-section">
                <p>
                  Need a service, a repair or help with your records? Contact
                  our team.
                </p>
                <a className="wc-primary" href="tel:+441743624123">
                  Call 01743 624 123
                </a>
                <a
                  className="wc-row"
                  href="https://www.whitfieldplumbing.co.uk/our-services/boiler-servicing-repairs/"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <span className="wc-row-text">
                    <strong>Book a boiler service</strong>
                    <small>Enquire on the Whitfield website</small>
                  </span>
                  <Chevron />
                </a>
                <a
                  className="wc-row"
                  href="https://wa.me/441743624123"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <span>WhatsApp us</span>
                  <Chevron />
                </a>
                <a
                  className="wc-row"
                  href="mailto:info@whitfieldplumbing.co.uk"
                >
                  <span>Email us</span>
                  <Chevron />
                </a>
              </section>
            ) : screen === 'more' ? (
              <section className="wc-records">
                <button
                  className="wc-row"
                  type="button"
                  onClick={() => go('profile')}
                >
                  <span>Your account</span>
                  <Chevron />
                </button>
                <button
                  className="wc-row"
                  type="button"
                  onClick={reload}
                  disabled={loading}
                >
                  <span>
                    {loading ? 'Refreshing records…' : 'Refresh records'}
                  </span>
                  <Chevron />
                </button>
                {error && (
                  <p className="wc-notice" role="alert">
                    {errorMessage}
                  </p>
                )}
                {data && (
                  <p className="wc-muted">
                    Records updated {date(data.checkedAt, true)}
                  </p>
                )}
                <Link className="wc-row wc-exit" to="/">
                  <span>Return to Whitfield OS</span>
                  <Chevron />
                </Link>
              </section>
            ) : (
              <>
                {loading && (
                  <p className="wc-notice" role="status">
                    Loading your records…
                  </p>
                )}
                {error && (
                  <section className="wc-notice" role="alert">
                    <strong>Records unavailable</strong>
                    <p>{errorMessage}</p>
                    <button className="wc-inline" onClick={reload}>
                      Try again
                    </button>
                  </section>
                )}
                {data && (
                  <section className="wc-section">
                    {screen === 'profile' ? (
                      <>
                        <div className="wc-info">
                          <small>Name</small>
                          <strong>{data.customer.name}</strong>
                        </div>
                        <div className="wc-info">
                          <small>Property</small>
                          <strong>
                            {data.customer.address || 'Address not recorded'}
                          </strong>
                        </div>
                        <button
                          className="wc-row"
                          onClick={() => go('contact')}
                        >
                          Request a change <Chevron />
                        </button>
                      </>
                    ) : screen === 'heating' ? (
                      <>
                        {showBoilerPhoto && exact4000 && (
                          <figure className="wc-product-large">
                            <img
                              src={boilerPhoto}
                              alt="Worcester Bosch Greenstar 4000 product photograph"
                              referrerPolicy="no-referrer"
                              onError={() => setProductFailed(true)}
                            />
                          </figure>
                        )}
                        {heating.loading ? (
                          <p role="status" className="wc-notice">
                            Loading boiler details…
                          </p>
                        ) : heating.failed ? (
                          <div className="wc-notice" role="alert">
                            Boiler details could not load.
                            <button
                              className="wc-inline"
                              onClick={heating.reload}
                            >
                              Try again
                            </button>
                          </div>
                        ) : (
                          <HeatingDetailsForm
                            record={heating.record}
                            onSave={heating.setRecord}
                            onReload={heating.reload}
                          />
                        )}
                        {!heating.record && mentions4000 && (
                          <p className="wc-muted">
                            Worcester Bosch Greenstar 4000 is mentioned in your
                            service records; not independently verified.
                          </p>
                        )}
                        <p
                          className={
                            warrantyDocs.length ? 'wc-positive' : 'wc-muted'
                          }
                        >
                          {warrantyStatus}
                        </p>
                        {latestService && (
                          <div className="wc-info">
                            <small>Last recorded service</small>
                            <strong>{date(latestService.completedDate)}</strong>
                          </div>
                        )}
                        <button
                          className="wc-primary"
                          onClick={() => go('contact')}
                        >
                          Book a service
                        </button>
                        <button
                          className="wc-row"
                          onClick={() => go('warranties')}
                        >
                          View warranty documents <Chevron />
                        </button>
                      </>
                    ) : screen === 'appointments' ? (
                      <>
                        {data.appointmentsIncomplete && (
                          <p className="wc-notice">
                            Some appointment records could not be loaded.
                          </p>
                        )}
                        {appointments.length ? (
                          appointments.map((a) => (
                            <div className="wc-row" key={a.id}>
                              <span className="wc-row-text">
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
                        <button
                          className="wc-primary"
                          onClick={() => go('contact')}
                        >
                          Book a service
                        </button>
                      </>
                    ) : (
                      <>
                        <input
                          className="wc-search"
                          type="search"
                          aria-label="Search records"
                          placeholder="Search records"
                          value={query}
                          onChange={(e) => setQuery(e.target.value)}
                        />
                        {data.documentsIncomplete && (
                          <p className="wc-notice">
                            Some documents could not be loaded. Refresh to try
                            again.
                          </p>
                        )}
                        {screen === 'history' ? (
                          visibleJobs.length ? (
                            visibleJobs.map((j) => (
                              <JobRow
                                key={j.id}
                                job={j}
                                docs={docs.filter((d) => d.jobId === j.id)}
                              />
                            ))
                          ) : (
                            <Empty>
                              {query
                                ? 'No matching visits.'
                                : 'No visits recorded.'}
                            </Empty>
                          )
                        ) : (
                          <>
                            {screen === 'warranties' && (
                              <p className="wc-muted">
                                Warranty expiry is not inferred from service or
                                installation dates. Open a certificate for its
                                terms.
                              </p>
                            )}
                            {visibleDocs.length ? (
                              visibleDocs.map((d) => (
                                <DocumentRow key={d.id} doc={d} />
                              ))
                            ) : (
                              <Empty>
                                {query
                                  ? 'No matching documents.'
                                  : screen === 'warranties'
                                    ? 'No warranty certificates found on file.'
                                    : 'No documents of this type found.'}
                              </Empty>
                            )}
                            {screen === 'invoices' &&
                              invoiceJobs.length > 0 && (
                                <>
                                  <h2>Invoice records</h2>
                                  {invoiceJobs.map((j) => (
                                    <div className="wc-row" key={j.id}>
                                      <span className="wc-row-text">
                                        <strong>
                                          {j.title} · #{j.number}
                                        </strong>
                                        <small>
                                          {date(j.invoiceDate)} ·{' '}
                                          {j.paid
                                            ? 'Paid'
                                            : 'Not marked as paid'}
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
                      </>
                    )}
                  </section>
                )}
              </>
            )}
          </>
        )}
      </main>
      <nav className="wc-tab-bar" aria-label="Customer app navigation">
        {tabs.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-current={activeTab === id ? 'page' : undefined}
            onClick={() => go(id)}
          >
            <span
              className={'wc-tab-symbol wc-symbol-' + id}
              aria-hidden="true"
            >
              <i />
            </span>
            <span>{label}</span>
          </button>
        ))}
      </nav>
    </div>
  )
}
