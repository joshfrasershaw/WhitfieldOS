import { Discrepancies } from './Inventory'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  ArrowUpRight,
  CircleHelp,
  Search,
  Sparkles,
  Plug,
  LockKeyhole,
  Building2,
  Palette,
  ShieldCheck,
  Folder,
  Cable,
} from 'lucide-react'
import type { Module } from '../config/navigation'
import RoutePlanner from './RoutePlanner'
import WarrantyRegistration from './WarrantyRegistration'
import CallDesk from './CallDesk'
import TriageFlow from './TriageFlow'
import WordPressShortcut from './WordPressShortcut'
import ServiceM8Connection from './ServiceM8Connection'
import { PageHeader, Panel, Empty } from '../components/ui'

/* Placeholder tabs: what each will do, what it needs to go live, and the
   working area to use in the meantime. One intentional empty state per
   page instead of repeated "not connected" notices and dead controls. */
const placeholderMeta: Record<
  string,
  { needs: string; link: { label: string; to: string } }
> = {
  jobs: {
    needs: 'the ServiceM8 jobs sync',
    link: { label: 'Open Dispatch & Scheduling', to: '/dispatch' },
  },
  'service-planning': {
    needs: 'ServiceM8 recurring jobs',
    link: { label: 'Open Dispatch & Scheduling', to: '/dispatch' },
  },
  quotes: {
    needs: 'ServiceM8 quotations',
    link: { label: 'Open Call Desk', to: '/call-desk' },
  },
  renewals: {
    needs: 'ServiceM8 service plans and recurring jobs',
    link: { label: 'Open Customers', to: '/customers' },
  },
  opportunities: {
    needs: 'ServiceM8 leads and quotations',
    link: { label: 'Open Call Desk', to: '/call-desk' },
  },
  'sales-pipeline': {
    needs: 'ServiceM8 leads and quotations',
    link: { label: 'Open Call Desk', to: '/call-desk' },
  },
  content: {
    needs: 'WordPress and the approved social templates',
    link: { label: 'Open Social Media', to: '/social' },
  },
  reviews: {
    needs: 'a Google Business Profile / Checkatrade reviews feed',
    link: { label: 'Open Social Media', to: '/social' },
  },
  'google-ads': {
    needs: 'Google Ads developer-token approval and the Ads account link',
    link: { label: 'Open Marketing Performance', to: '/marketing' },
  },
  'google-business': {
    needs: 'Google Business Profile API access',
    link: { label: 'Open Marketing Performance', to: '/marketing' },
  },
  seo: {
    needs: 'the Search Console connection (same setup as Marketing)',
    link: { label: 'Open Marketing Performance', to: '/marketing' },
  },
  finance: {
    needs: 'the Xero connection',
    link: { label: 'Open Revenue Performance', to: '/revenue-performance' },
  },
  forecasting: {
    needs: 'ServiceM8 and Xero history',
    link: { label: 'Open Revenue Performance', to: '/revenue-performance' },
  },
  people: {
    needs: 'an HR register and staff sign-in',
    link: { label: 'Open Settings', to: '/settings' },
  },
  compliance: {
    needs: 'a qualifications register',
    link: { label: 'Open Documents & Procedures', to: '/documents' },
  },
  assets: {
    needs: 'an asset register',
    link: { label: 'Open Inventory & Purchasing', to: '/inventory' },
  },
  documents: {
    needs: 'document storage (Drive, SharePoint or uploads)',
    link: { label: 'Open Settings', to: '/settings' },
  },
  alerts: {
    needs: 'the inventory, revenue and dispatch feeds',
    link: { label: 'Open Reports', to: '/reporting' },
  },
  ask: {
    needs: 'connected business data first (ServiceM8, Xero, Google)',
    link: { label: 'Open Dashboard', to: '/' },
  },
}

function Placeholder({ module }: { module: Module }) {
  const meta = placeholderMeta[module.id]
  return (
    <Panel title={module.title} className="panel-quiet">
      <div className="placeholder-empty">
        <Empty
          icon={module.icon}
          title={`A clear home for ${module.title.toLowerCase()}`}
          description={module.description}
          action={meta?.link}
        />
        {module.labels.length > 0 && (
          <div className="placeholder-chips" aria-label="What will appear here">
            {module.labels.map((label) => (
              <span key={label}>{label}</span>
            ))}
          </div>
        )}
        {meta && (
          <p className="placeholder-needs" style={{ textAlign: 'center' }}>
            To go live this needs <strong>{meta.needs}</strong>. Nothing is
            connected or simulated yet.
          </p>
        )}
      </div>
    </Panel>
  )
}

const integrations = [
  {
    name: 'ServiceM8',
    category: 'Field operations',
    description: 'Jobs, scheduling, engineers and service history.',
    unlocks: { label: 'Dispatch & Scheduling', to: '/dispatch' },
  },
  {
    name: 'Xero',
    category: 'Finance',
    description: 'Invoices, revenue, receivables and financial reporting.',
    unlocks: { label: 'Finance Overview', to: '/finance' },
  },
  {
    name: 'Google Ads',
    category: 'Marketing',
    description: 'Campaigns, advertising spend and conversions.',
    unlocks: { label: 'Google Ads', to: '/google-ads' },
  },
  {
    name: 'Google Analytics 4',
    category: 'Website analytics',
    description: 'Website traffic, engagement and enquiry journeys.',
    unlocks: { label: 'Marketing Performance', to: '/marketing' },
  },
  {
    name: 'Google Search Console',
    category: 'Search visibility',
    description: 'Search queries, indexing and organic performance.',
    unlocks: { label: 'Marketing Performance', to: '/marketing' },
  },
  {
    name: 'Google Business Profile',
    category: 'Local presence',
    description: 'Profile performance, local visibility and interactions.',
    unlocks: { label: 'Google Business Profile', to: '/google-business' },
  },
  {
    name: 'Meta / Facebook / Instagram',
    category: 'Social media',
    description: 'Social publishing, channel insights and engagement.',
    unlocks: { label: 'Social Media', to: '/social' },
  },
  {
    name: 'WordPress',
    category: 'Website & content',
    description: 'Website content and publishing workflows.',
    unlocks: { label: 'SEO & Website', to: '/seo' },
  },
  {
    name: 'WhatsApp & communications',
    category: 'Communications',
    description: 'Customer communication and conversation context.',
    unlocks: { label: 'Call Desk', to: '/call-desk' },
  },
]
function IntegrationWorkspace() {
  const [filter, setFilter] = useState('')
  const visible = integrations.filter((i) =>
    `${i.name} ${i.category}`.toLowerCase().includes(filter.toLowerCase()),
  )
  return (
    <>
      <div className="workspace-intro">
        <Plug size={20} />
        <div>
          <h2>Your systems. Working together.</h2>
          <p>
            ServiceM8 has a secured connection test below. Google reporting
            (Search Console + GA4) is built and awaiting account access. Other
            integrations are still in development.
          </p>
        </div>
      </div>
      <label className="filter-input">
        <Search size={16} />
        <input
          placeholder="Find an integration…"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
      </label>
      <div className="integration-grid">
        {visible.map((i, index) => (
          <section
            className={`panel integration-card ${i.name === 'ServiceM8' ? 'is-live' : ''}`}
            key={i.name}
          >
            <div className="integration-top">
              <span className={`integration-logo logo-${index % 4}`}>
                {i.name === 'ServiceM8'
                  ? 'M8'
                  : i.name === 'Xero'
                    ? 'xero'
                    : i.name.split(' ')[0].slice(0, 2)}
              </span>
              {i.name !== 'ServiceM8' && (
                <span className="connection-badge">
                  <span className="hollow-dot" /> Not connected
                </span>
              )}
            </div>
            <p className="integration-meta">{i.category}</p>
            <h2>{i.name}</h2>
            <p>{i.description}</p>
            {i.name === 'ServiceM8' ? (
              <ServiceM8Connection />
            ) : (
              <>
                <details>
                  <summary>
                    Planned connection <ArrowUpRight size={14} />
                  </summary>
                  <p>
                    This future integration will supply{' '}
                    {i.description.charAt(0).toLowerCase() +
                      i.description.slice(1)}{' '}
                    Connection setup, permissions and sync controls will be
                    introduced in a later release. No data is currently
                    accessed.
                  </p>
                </details>
                <p className="integration-unlocks">
                  <Link className="text-link" to={i.unlocks.to}>
                    Unlocks: {i.unlocks.label} <ArrowRight size={14} />
                  </Link>
                </p>
              </>
            )}
          </section>
        ))}
      </div>
      {!visible.length && (
        <Empty
          title="No integrations match"
          description="Try a system name or category such as finance or marketing."
        />
      )}
    </>
  )
}

function Pipeline({ module }: { module: Module }) {
  const meta = placeholderMeta[module.id]
  return (
    <>
      <div className="board-toolbar">
        <span>
          <span className="hollow-dot" /> No records connected
        </span>
        {meta && (
          <Link className="text-link" to={meta.link.to}>
            {meta.link.label} <ArrowRight size={14} />
          </Link>
        )}
      </div>
      <div
        className="pipeline-board"
        role="region"
        aria-label="Pipeline stages"
        tabIndex={0}
        style={
          {
            '--pipeline-columns': module.labels.length,
          } as React.CSSProperties
        }
      >
        {module.labels.map((label, i) => (
          <section className="pipeline-column" key={label}>
            <header>
              <span className={`stage-dot stage-${i % 4}`} />
              <h2>{label}</h2>
              <span>—</span>
            </header>
            <div className="pipeline-placeholder">
              <module.icon size={20} strokeWidth={1.3} />
              <p>No {label.toLowerCase()} items</p>
            </div>
          </section>
        ))}
      </div>
      {meta && (
        <p className="placeholder-needs">
          To go live this needs <strong>{meta.needs}</strong>. Nothing is
          connected or simulated yet.
        </p>
      )}
    </>
  )
}

function Directory({ module }: { module: Module }) {
  const [tab, setTab] = useState(module.labels[0])
  const meta = placeholderMeta[module.id]
  return (
    <>
      <div
        className="workspace-tabs"
        role="tablist"
        aria-label="Workspace sections"
      >
        {module.labels.map((l) => (
          <button
            role="tab"
            tabIndex={tab === l ? 0 : -1}
            onKeyDown={(event) => {
              const keys = ['ArrowLeft', 'ArrowRight', 'Home', 'End']
              if (!keys.includes(event.key)) return
              event.preventDefault()
              const index = module.labels.indexOf(l)
              const nextIndex =
                event.key === 'Home'
                  ? 0
                  : event.key === 'End'
                    ? module.labels.length - 1
                    : (index +
                        (event.key === 'ArrowRight' ? 1 : -1) +
                        module.labels.length) %
                      module.labels.length
              const next = module.labels[nextIndex]
              setTab(next)
              document
                .getElementById(`tab-${next.replaceAll(' ', '-')}`)
                ?.focus()
            }}
            aria-selected={tab === l}
            aria-controls="directory-panel"
            id={`tab-${l.replaceAll(' ', '-')}`}
            key={l}
            onClick={() => setTab(l)}
          >
            {l}
          </button>
        ))}
      </div>
      <section
        className="panel panel-quiet"
        role="tabpanel"
        id="directory-panel"
        aria-labelledby={`tab-${tab.replaceAll(' ', '-')}`}
      >
        <div className="placeholder-empty">
          <Empty
            icon={module.icon}
            title={`Your ${tab.toLowerCase()}, organised`}
            description="A shared view for the details and relationships that matter. No records are connected or stored yet."
            action={meta?.link}
          />
          {meta && (
            <p className="placeholder-needs" style={{ textAlign: 'center' }}>
              To go live this needs <strong>{meta.needs}</strong>.
            </p>
          )}
        </div>
      </section>
    </>
  )
}
function Documents({ module }: { module: Module }) {
  const [category, setCategory] = useState(module.labels[0])
  const meta = placeholderMeta[module.id]
  return (
    <div className="documents-layout">
      <div className="document-folders">
        {module.labels.map((l) => (
          <button
            key={l}
            className={category === l ? 'selected' : ''}
            onClick={() => setCategory(l)}
          >
            <Folder size={18} />
            {l}
            <span className="status-pill" style={{ marginLeft: 'auto' }}>
              Not connected
            </span>
          </button>
        ))}
      </div>
      <Panel title={category} className="panel-quiet">
        <div className="placeholder-empty">
          <Empty
            icon={Folder}
            title="The way we work, in one place"
            description={`Your ${category.toLowerCase()} will have a shared home here.`}
            action={meta?.link}
          />
          {meta && (
            <p className="placeholder-needs" style={{ textAlign: 'center' }}>
              To go live this needs <strong>{meta.needs}</strong>.
            </p>
          )}
        </div>
      </Panel>
    </div>
  )
}
function Assistant() {
  return (
    <section className="panel assistant-workspace">
      <span className="assistant-symbol">
        <Sparkles size={29} />
      </span>
      <span className="connection-badge">
        <span className="hollow-dot" /> Not connected
      </span>
      <h2>More context. Better questions.</h2>
      <p>
        A future assistant for understanding your operations, commercial
        performance and the decisions ahead. It needs connected business data
        first — ServiceM8, Xero and Google.
      </p>
      <div className="assistant-input">
        <input
          aria-label="Ask WhitfieldOS (not connected)"
          placeholder="Ask a question about your business…"
          disabled
        />
        <LockKeyhole size={18} />
      </div>
      <div className="prompt-grid">
        {[
          'What does the workload ahead look like?',
          'Where might we need more capacity?',
          'What should management focus on?',
        ].map((q) => (
          <div key={q}>
            <CircleHelp size={16} />
            <span>{q}</span>
          </div>
        ))}
      </div>
      <p className="assistant-disclaimer">
        Illustrative prompts only. No AI model, business data or external
        service is connected.
      </p>
      <p className="placeholder-needs">
        <Link className="text-link" to="/">
          Open Dashboard <ArrowRight size={14} />
        </Link>{' '}
        ·{' '}
        <Link className="text-link" to="/revenue-performance">
          Open Revenue Performance <ArrowRight size={14} />
        </Link>
      </p>
    </section>
  )
}
function Settings() {
  return (
    <div className="settings-grid">
      {[
        {
          icon: Building2,
          title: 'Organisation',
          description: 'Whitfield Plumbing, Heating & Cooling',
          body: 'Your organisation profile and workspace preferences will be configurable in a future release.',
          pill: { text: 'Foundation', tone: '' },
        },
        {
          icon: Palette,
          title: 'Appearance',
          description: 'Whitfield grey & blue',
          body: 'Use the sun/moon toggle in the top bar to switch between light and dark. A shared design system keeps typography, colours and components consistent across every workspace.',
          pill: { text: 'Light / dark', tone: 'is-info' },
        },
        {
          icon: ShieldCheck,
          title: 'Roles & access',
          description: 'Designed for the whole business',
          body: 'Owner / Director, Operations Manager, Administration, Engineer and Marketing. Staff sign-in protects the ServiceM8 and Google reporting connections; full role controls are not enabled yet.',
          pill: { text: 'Staff sign-in on', tone: 'is-good' },
        },
        {
          icon: Cable,
          title: 'Connected systems',
          description:
            'ServiceM8 test · Social scheduler · Google reporting built',
          body: 'ServiceM8 has a secured connection test, the social scheduler is live in the Social Media tab, and Google Search Console + GA4 reporting is built awaiting account access.',
          pill: { text: 'Partly connected', tone: 'is-attention' },
        },
      ].map((s) => (
        <Panel key={s.title} title={s.title}>
          <div className="settings-body">
            <s.icon size={23} />
            <h3>{s.description}</h3>
            <p>{s.body}</p>
            <p style={{ marginTop: 12 }}>
              <span className={`status-pill ${s.pill.tone}`}>
                {s.pill.text}
              </span>
            </p>
            {s.title === 'Connected systems' && (
              <Link to="/integrations" className="text-link">
                View integrations <ArrowRight size={14} />
              </Link>
            )}
          </div>
        </Panel>
      ))}
    </div>
  )
}
export default function Workspace({ module }: { module: Module }) {
  if (module.type === 'route') return <RoutePlanner />
  if (module.type === 'registration') return <WarrantyRegistration />
  if (module.type === 'calls') return <CallDesk />
  if (module.type === 'triage') return <TriageFlow />
  if (module.id === 'customers') {
    return (
      <>
        <PageHeader
          title="Customers"
          description="Find an existing customer in ServiceM8 by exact name. Read-only and restricted to signed-in staff."
        />
        <Panel title="ServiceM8 customer lookup">
          <div className="panel-body">
            <ServiceM8Connection showSearch />
          </div>
        </Panel>
      </>
    )
  }
  return (
    <>
      <PageHeader title={module.title} description={module.description} />
      {module.id === 'reporting' ? (
        <>
          <div className="section-label">
            <h2>Stock discrepancies</h2>
            <span>Live from inventory counts</span>
          </div>
          <Discrepancies />
          <div className="section-label" style={{ marginTop: 22 }}>
            <h2>Business reports</h2>
            <span>Working today</span>
          </div>
          <div className="summary-grid">
            <div className="panel summary-card">
              <h2>Revenue</h2>
              <strong>Live</strong>
              <span>Booked revenue, forecasts and period comparisons.</span>
              <p style={{ marginTop: 10 }}>
                <Link className="text-link" to="/revenue-performance">
                  Open Revenue Performance <ArrowRight size={14} />
                </Link>
              </p>
            </div>
            <div className="panel summary-card">
              <h2>Marketing</h2>
              <strong>Built</strong>
              <span>
                Search Console + GA4 reporting, awaiting Google account access.
              </span>
              <p style={{ marginTop: 10 }}>
                <Link className="text-link" to="/marketing">
                  Open Marketing Performance <ArrowRight size={14} />
                </Link>
              </p>
            </div>
            <div className="panel summary-card">
              <h2>Social</h2>
              <strong>Live</strong>
              <span>Posting schedule, approvals and post performance.</span>
              <p style={{ marginTop: 10 }}>
                <Link className="text-link" to="/social">
                  Open Social Media <ArrowRight size={14} />
                </Link>
              </p>
            </div>
          </div>
        </>
      ) : module.type === 'integrations' ? (
        <IntegrationWorkspace />
      ) : module.type === 'pipeline' ? (
        <Pipeline module={module} />
      ) : module.type === 'directory' ? (
        <Directory module={module} />
      ) : module.type === 'documents' ? (
        <Documents module={module} />
      ) : module.type === 'assistant' ? (
        <Assistant />
      ) : module.type === 'settings' ? (
        <Settings />
      ) : (
        <>
          {module.id === 'seo' && <WordPressShortcut />}
          <Placeholder module={module} />
        </>
      )}
    </>
  )
}
