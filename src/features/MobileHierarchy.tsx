import { useEffect, useRef, useState } from 'react'
import type { ReactNode, CSSProperties } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import {
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  List,
  Map as MapIcon,
  SlidersHorizontal,
  HardHat,
  Users,
  Search,
  RefreshCw,
  ChevronUp,
  ChevronDown,
  Check,
  Wallet,
  FileText,
  Clock,
  ExternalLink,
  Plus,
  MessagesSquare,
  CalendarPlus,
  ContactRound,
  UserRound,
  Phone,
  Mail,
} from 'lucide-react'
import { groups } from '../config/navigation'
import { useViewState, useReportDate } from '../lib/useViewState'
import { engineerTone } from '../lib/visualIdentity'
import { engineerName } from '../lib/dispatchMap'
import {
  defaultVisible,
  emptyPreferences,
  loadDiaryPreferences,
  moveStaff,
  orderedStaff,
  saveDiaryPreferences,
  visibleStaff,
} from '../lib/diaryPreferences'
import type { DiaryPreferences } from '../lib/diaryPreferences'
import {
  dayLabel,
  isJob,
  londonDay,
  monday,
  money,
  readApi,
  shiftDay,
  timeLabel,
  useDispatchData,
} from '../lib/dispatchData'
import type { Activity, Staff } from '../lib/dispatchData'
import DispatchMap from './DispatchMap'
import type { MapMarker } from './DispatchMap'
import './dispatch.css'
import './mobileHierarchy.css'

type Client = {
  id: string
  name: string
  address: string
  billingAddress: string
}
type RecordJob = {
  id: string
  clientId: string
  number: string
  status: string
  address: string
  area: string
  description: string
  workDone: string
  grossPence: number | null
  createdDate?: string
  billingAddress?: string
  invoiceSent?: boolean
  billingEditable?: boolean
  completionDate: string
  invoiceDate: string
  paid: boolean
}
type Contact = {
  id: string
  name: string
  email: string
  phone: string
  mobile: string
  type: string
}
type BillingLine = {
  id: string
  name: string
  quantity: number | null
  unitPence: number | null
  priceRaw?: string
  priceEditable?: boolean
  totalPence: number | null
}
type Appointment = { id: string; start: string; end: string }
type StaffResponse = {
  staff: Staff[]
  staffError?: string | null
  checkedAt: string
}
const memory = new Map<string, { time: number; data: unknown }>()
function useRead<T>(path: string) {
  const [retry, setRetry] = useState(0)
  const key = path + '|' + retry
  const [state, setState] = useState<{
    key: string
    data: T | null
    error: string
  }>(() => {
    const cached = memory.get(path)
    return cached && Date.now() - cached.time < 60000
      ? { key, data: cached.data as T, error: '' }
      : { key: '', data: null, error: '' }
  })
  useEffect(() => {
    if (!path) return
    const controller = new AbortController()
    const cached = memory.get(path)
    if (!retry && cached && Date.now() - cached.time < 60000) {
      Promise.resolve().then(() => {
        if (!controller.signal.aborted)
          setState({ key, data: cached.data as T, error: '' })
      })
    } else {
      void readApi<T>(path, controller.signal)
        .then((data) => {
          if (controller.signal.aborted) return
          // Never let an unexpected upstream shape crash the entire job card.
          const kind = new URL(
            path,
            'https://whitfieldos.invalid',
          ).searchParams.get('kind')
          const arrayField: Record<string, string> = {
            'job-contacts': 'contacts',
            'history-ordered': 'jobs',
            'job-notes': 'notes',
            'job-documents': 'documents',
            'job-sms': 'messages',
            'job-photos': 'photos',
          }
          const field = kind ? arrayField[kind] : undefined
          if (
            field &&
            (!data ||
              typeof data !== 'object' ||
              !Array.isArray((data as Record<string, unknown>)[field]))
          )
            throw new Error('invalid_response')
          if (
            (kind === 'client' || kind === 'job') &&
            (!data ||
              typeof data !== 'object' ||
              !(data as Record<string, unknown>)[kind] ||
              typeof (data as Record<string, unknown>)[kind] !== 'object')
          )
            throw new Error('invalid_response')
          if (memory.size >= 40) {
            const first = memory.keys().next().value
            if (first) memory.delete(first)
          }
          if (!(
            data &&
            typeof data === 'object' &&
            'staffError' in data &&
            data.staffError
          ))
            memory.set(path, { time: Date.now(), data })
          setState({ key, data, error: '' })
        })
        .catch((e: unknown) => {
          if (!controller.signal.aborted)
            setState({
              key,
              data: null,
              error: e instanceof Error ? e.message : 'Connection unavailable',
            })
        })
    }
    return () => controller.abort()
  }, [key, path, retry])
  const current = state.key === key ? state : { data: null, error: '' }
  return {
    ...current,
    loading: !!path && state.key !== key,
    reload: () => {
      memory.delete(path)
      setRetry((n) => n + 1)
    },
  }
}
const endpoint = (kind: string, id = '', extra: Record<string, string> = {}) =>
  '/api/servicem8/mobile-records?' + new URLSearchParams({ kind, id, ...extra })
function Back({ fallback }: { fallback: string }) {
  const navigate = useNavigate(),
    location = useLocation()
  return (
    <button
      type="button"
      className="mh-icon"
      aria-label="Back"
      onClick={() =>
        location.state?.mhFrom
          ? navigate(-1)
          : navigate(fallback, { replace: true })
      }
    >
      <ChevronLeft size={24} />
    </button>
  )
}
function Screen({
  title,
  back,
  action,
  children,
}: {
  title: ReactNode
  back?: string
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="mh-screen">
      <header className="mh-header">
        {back ? <Back fallback={back} /> : <span />}
        <h1>{title}</h1>
        {action || <span />}
      </header>
      {children}
    </section>
  )
}
function RowLink({
  to,
  icon,
  children,
  aside,
}: {
  to: string
  icon?: ReactNode
  children: ReactNode
  aside?: ReactNode
}) {
  const location = useLocation()
  return (
    <Link
      className="mh-row"
      to={to}
      state={{
        mhFrom: true,
        mhOrigin: location.pathname.startsWith('/clients')
          ? 'clients'
          : location.state?.mhOrigin,
      }}
    >
      {icon && <span className="mh-row-icon">{icon}</span>}
      <span className="mh-row-content">{children}</span>
      {aside && <span className="mh-aside">{aside}</span>}
      <ChevronRight size={19} className="mh-chevron" />
    </Link>
  )
}
function Notice({
  loading,
  error,
  retry,
}: {
  loading?: boolean
  error?: string | null
  retry?: () => void
}) {
  if (!loading && !error) return null
  return (
    <div className="mh-notice" role="status">
      {loading
        ? 'Loading ServiceM8…'
        : error?.includes('429') || error?.includes('rate_limit')
          ? 'ServiceM8 is limiting requests. Try again later.'
          : 'ServiceM8 data unavailable.'}
      {error && retry && (
        <button onClick={retry} className="mh-text-button">
          Retry
        </button>
      )}
    </div>
  )
}
function Group({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="mh-group">
      {title && <h2>{title}</h2>}
      <div className="mh-list">{children}</div>
    </section>
  )
}
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="mh-field">
      <small>{label}</small>
      <div>{children || 'Not recorded'}</div>
    </div>
  )
}
function EditableField({
  label,
  value,
  kind,
  clientId,
  recordId,
  field,
  reload,
  multiline = false,
}: {
  label: string
  value: string
  kind: 'client' | 'contact' | 'job-contact' | 'job-price'
  clientId: string
  recordId: string
  field: string
  reload: () => void
  multiline?: boolean
}) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(value)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function save() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/servicem8/mobile-edit', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind,
          clientId,
          recordId,
          field,
          value: draft,
          previous: value,
        }),
      })
      const result = (await response.json()) as {
        saved?: boolean
        error?: string
      }
      if (!response.ok || !result.saved)
        throw new Error(result.error || 'Unable to save')
      memory.clear()
      if (kind === 'client') {
        const i = recentClients.findIndex((c) => c.id === clientId)
        if (i >= 0) recentClients.splice(i, 1)
      }
      setEditing(false)
      reload()
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'Save not verified. Refresh before retrying.',
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="mh-field mh-edit-field">
      <small>{label}</small>
      {!editing ? (
        <button
          type="button"
          className="mh-edit-value"
          aria-label={'Edit ' + label}
          onClick={() => {
            setDraft(value)
            setError('')
            setEditing(true)
          }}
        >
          <span>{value || 'Not recorded'}</span>
          <span className="mh-edit-icon">
            Edit <ChevronRight size={16} />
          </span>
        </button>
      ) : (
        <form
          className="mh-edit-form"
          onSubmit={(e) => {
            e.preventDefault()
            void save()
          }}
        >
          {multiline ? (
            <textarea
              aria-label={label}
              value={draft}
              maxLength={500}
              onChange={(e) => setDraft(e.target.value)}
              disabled={busy}
              rows={4}
            />
          ) : (
            <input
              aria-label={label}
              type={
                field === 'email'
                  ? 'email'
                  : field === 'phone' || field === 'mobile'
                    ? 'tel'
                    : 'text'
              }
              inputMode={field === 'price' ? 'decimal' : undefined}
              value={draft}
              maxLength={field === 'name' ? 100 : field === 'email' ? 200 : 40}
              onChange={(e) => setDraft(e.target.value)}
              disabled={busy}
            />
          )}
          {error && (
            <p role="alert" className="mh-note">
              {error === 'record_changed_refresh_first'
                ? 'This record changed in ServiceM8. Refresh before editing.'
                : error === 'servicem8_write_403' ||
                    error === 'servicem8_write_401'
                  ? 'ServiceM8 refused write access. Check API key permissions.'
                  : error === 'billing_locked_or_unsupported'
                    ? 'This item is locked or cannot safely be edited here. Use ServiceM8.'
                    : error === 'write_not_verified_refresh_record'
                      ? 'ServiceM8 accepted the request, but the result could not be verified. Refresh the record.'
                      : error}
            </p>
          )}
          <div className="mh-edit-buttons">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setEditing(false)
                if (error) reload()
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="mh-primary"
              disabled={busy || draft.trim() === value}
            >
              {busy ? 'Saving…' : 'Save'}
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
function Status({ status }: { status: string }) {
  return (
    <span
      className={
        'mh-status ' +
        (status === 'Completed'
          ? 'complete'
          : status === 'Quote'
            ? 'quote'
            : status === 'Work Order'
              ? 'booked'
              : 'unknown')
      }
      aria-label={status}
    >
      {status === 'Completed'
        ? 'C'
        : status === 'Quote'
          ? 'Q'
          : status === 'Work Order'
            ? 'W'
            : '–'}
    </span>
  )
}
export function MoreScreen() {
  return (
    <Screen title="More">
      <Group title="Whitfield workspace">
        <RowLink to="/clients" icon={<Users size={22} />}>
          Customers
        </RowLink>
        <RowLink to="/revenue-performance" icon={<Wallet size={22} />}>
          Revenue performance
        </RowLink>
        <RowLink to="/diary" icon={<CalendarDays size={22} />}>
          Engineers & diary
        </RowLink>
      </Group>
      {groups
        .filter((g) => g.title !== 'DASHBOARD')
        .map((g) => (
          <Group title={g.title} key={g.title}>
            {g.items
              .filter((m) => !['customers', 'dispatch'].includes(m.id))
              .map((m) => (
                <RowLink key={m.id} to={'/' + m.id} icon={<m.icon size={21} />}>
                  {m.title}
                </RowLink>
              ))}
          </Group>
        ))}
    </Screen>
  )
}
export function EngineerScreen() {
  const r = useRead<StaffResponse>('/api/servicem8/dispatch/staff')
  const [prefs, setPrefs] = useState(loadDiaryPreferences)
  const [edit, setEdit] = useState(false)
  const [saved, setSaved] = useState(true)
  const people = r.data?.staff || []
  function change(p: DiaryPreferences) {
    setPrefs(p)
    setSaved(saveDiaryPreferences(p))
  }
  const ordered = orderedStaff(people, prefs),
    visible = visibleStaff(people, prefs)
  return (
    <Screen
      title="Diary"
      action={
        <button
          className="mh-icon"
          aria-label="Engineer preferences"
          onClick={() => setEdit((v) => !v)}
        >
          <SlidersHorizontal size={21} />
        </button>
      }
    >
      <Notice
        loading={r.loading}
        error={r.error || r.data?.staffError}
        retry={r.reload}
      />
      {edit ? (
        <Group title="Engineer display">
          {ordered.map((s, i) => (
            <div className="mh-pref" key={s.id}>
              <label>
                <input
                  type="checkbox"
                  checked={prefs.visibility[s.id] ?? defaultVisible(s)}
                  onChange={(e) =>
                    change({
                      ...prefs,
                      visibility: {
                        ...prefs.visibility,
                        [s.id]: e.target.checked,
                      },
                    })
                  }
                />
                {engineerName(s.name) || s.name}
              </label>
              <button
                className="mh-icon"
                aria-label={'Move ' + s.name + ' up'}
                disabled={!i}
                onClick={() => change(moveStaff(people, prefs, s.id, -1))}
              >
                <ChevronUp size={20} />
              </button>
              <button
                className="mh-icon"
                aria-label={'Move ' + s.name + ' down'}
                disabled={i === ordered.length - 1}
                onClick={() => change(moveStaff(people, prefs, s.id, 1))}
              >
                <ChevronDown size={20} />
              </button>
            </div>
          ))}
          <div className="mh-pref">
            <button
              className="mh-text-button"
              onClick={() => change(emptyPreferences)}
            >
              Reset defaults
            </button>
            <button className="mh-text-button" onClick={() => setEdit(false)}>
              Done
            </button>
          </div>
          <p className="mh-note">
            {saved ? 'Saved on this device' : 'Unable to save on this device'}
          </p>
        </Group>
      ) : (
        <Group title="Engineers">
          {visible.map((s) => (
            <RowLink
              key={s.id}
              to={'/diary/' + s.id}
              icon={
                <HardHat
                  size={23}
                  style={
                    {
                      '--w-engineer-tone': engineerTone(s.id, s.name),
                    } as CSSProperties
                  }
                />
              }
            >
              <strong>{engineerName(s.name) || s.name}</strong>
              {s.status && <small>{s.status}</small>}
            </RowLink>
          ))}
          {visible.length > 0 && (
            <RowLink to="/diary/all" icon={<Users size={23} />}>
              All engineers
            </RowLink>
          )}
          {!visible.length && !r.loading && !r.error && !r.data?.staffError && (
            <p className="mh-note">
              No visible engineers. Use preferences to restore staff.
            </p>
          )}
        </Group>
      )}
    </Screen>
  )
}
type DiaryRow = {
  id: string
  number: string
  status: string
  address: string
  description: string
  time?: string
  staff?: string
  staffTone?: string
  value?: number | null
}
function JobRow({ job }: { job: DiaryRow }) {
  const location = useLocation()
  return (
    <Link
      to={'/records/job/' + job.id}
      state={{
        mhFrom: true,
        mhOrigin: location.pathname.startsWith('/clients')
          ? 'clients'
          : location.state?.mhOrigin,
      }}
      className="mh-job-row"
      style={{ '--w-engineer-tone': job.staffTone } as CSSProperties}
    >
      <Status status={job.status} />
      <div className="mh-job-main">
        <div className="mh-job-top">
          <strong>{job.time || job.status || 'Job'}</strong>
          <small>{job.number ? '#' + job.number : ''}</small>
        </div>
        <strong>{job.address || 'Location unavailable'}</strong>
        <p>{job.description || 'No description available'}</p>
        {(job.staff || job.value !== undefined) && (
          <small>
            {job.staff && <span className="w-engineer-name">{job.staff}</span>}
            {job.staff && job.value !== undefined ? ' · ' : ''}
            {job.value !== undefined ? money(job.value) + ' ex VAT' : ''}
          </small>
        )}
      </div>
      <ChevronRight size={18} className="mh-chevron" />
    </Link>
  )
}
const mins = (s: string) =>
  Number(s.slice(11, 13)) * 60 + Number(s.slice(14, 16))
function Timeline({
  activities,
  rows,
  date,
}: {
  activities: Activity[]
  rows: Map<string, DiaryRow>
  date: string
}) {
  const startHour = Math.max(
    0,
    Math.min(
      8,
      ...activities.map((a) =>
        Math.floor(a.start.slice(0, 10) < date ? 0 : mins(a.start) / 60),
      ),
    ),
  )
  const endHour = Math.min(
    24,
    Math.max(
      18,
      ...activities.map((a) =>
        Math.ceil(a.end.slice(0, 10) > date ? 24 : mins(a.end) / 60),
      ),
    ),
  )
  const height = 64
  const placed: {
    activity: Activity
    start: number
    end: number
    col: number
  }[] = []
  for (const activity of activities) {
    const start = activity.start.slice(0, 10) < date ? 0 : mins(activity.start),
      end = activity.end.slice(0, 10) > date ? 1440 : mins(activity.end)
    let col = 0
    while (placed.some((p) => p.col === col && p.end > start && p.start < end))
      col++
    placed.push({ activity, start, end, col })
  }
  const cols = Math.max(1, ...placed.map((p) => p.col + 1))
  return (
    <div
      className="mh-timeline"
      style={{ height: (endHour - startHour) * height }}
    >
      {Array.from({ length: endHour - startHour }, (_, i) => (
        <div className="mh-hour" key={i} style={{ top: i * height }}>
          <span>{String(startHour + i).padStart(2, '0')}:00</span>
        </div>
      ))}
      <div className="mh-events">
        {placed.map(({ activity, start, end, col }) => {
          const row = rows.get(activity.id)
          return (
            <Link
              key={activity.id}
              to={'/records/job/' + activity.jobId}
              state={{ mhFrom: true }}
              className={
                'mh-event ' +
                (row?.status === 'Completed'
                  ? 'complete'
                  : row?.status === 'Quote'
                    ? 'quote'
                    : '')
              }
              style={{
                ...({ '--w-engineer-tone': row?.staffTone } as CSSProperties),
                top: ((start - startHour * 60) / 60) * height,
                height: Math.max(32, ((end - start) / 60) * height),
                left: (col / cols) * 100 + '%',
                width: 100 / cols + '%',
              }}
            >
              <strong>{row?.address || 'Scheduled job'}</strong>
              <small>
                {row?.number ? '#' + row.number : ''}{' '}
                {timeLabel(activity.start)}
              </small>
            </Link>
          )
        })}
      </div>
    </div>
  )
}
export function EngineerDiary() {
  const { staffId = 'all' } = useParams()
  const location = useLocation()
  const [date, setDate] = useReportDate('mh.diary.date', londonDay)
  const [view, setView] = useViewState<'list' | 'calendar' | 'map'>(
    'mh.diary.view',
    'list',
  )
  const [selected, setSelected] = useState('')
  const r = useDispatchData(date, date)
  const people = visibleStaff(r.data?.staff || [], loadDiaryPreferences())
  const requested = new URLSearchParams(location.search).get('engineers')
  const chosenIds =
    requested !== null
      ? requested.split(',').filter(Boolean)
      : staffId === 'all'
        ? null
        : [staffId]
  const staff = people.filter(
    (s) => chosenIds === null || chosenIds.includes(s.id),
  )
  const [picker, setPicker] = useState(false)
  const [draft, setDraft] = useState<string[]>([])
  function openPicker() {
    setDraft(staff.map((s) => s.id))
    setPicker(true)
  }
  const ids = new Set(staff.map((s) => s.id))
  const jobs = new Map((r.data?.jobs || []).filter(isJob).map((j) => [j.id, j]))
  const activities = (r.data?.activities || [])
    .filter(
      (a) =>
        ids.has(a.staffId) &&
        !r.data?.jobs.find((j) => j.id === a.jobId)?.excluded,
    )
    .sort((a, b) => a.start.localeCompare(b.start))
  const rows = new Map(
    activities.map((a) => {
      const j = jobs.get(a.jobId)
      return [
        a.id,
        {
          id: a.jobId,
          number: j?.number || '',
          status: j?.status || 'Details pending',
          address: j?.address || j?.area || '',
          description: j?.description || j?.title || '',
          time: timeLabel(a.start),
          staff:
            chosenIds === null || staff.length > 1
              ? engineerName(staff.find((s) => s.id === a.staffId)?.name || '')
              : '',
          staffTone: engineerTone(
            a.staffId,
            staff.find((s) => s.id === a.staffId)?.name,
          ),
          value: j?.valuePence,
        },
      ] as const
    }),
  )
  const markers: MapMarker[] = [
    ...staff.flatMap((s) =>
      s.point
        ? [
            {
              id: s.id,
              label: s.name,
              ...s.point,
              kind: 'staff' as const,
              detail: s.status,
              locationAt: s.locationAt,
            },
          ]
        : [],
    ),
    ...[...new Set(activities.map((a) => a.jobId))].flatMap((id) => {
      const j = jobs.get(id)
      return j?.point
        ? [
            {
              id: j.id,
              label: '#' + j.number,
              ...j.point,
              kind: 'job' as const,
              detail: j.title,
              status: j.status,
            },
          ]
        : []
    }),
  ]
  const chosen = activities.find((a) => a.jobId === selected)
  const title =
    chosenIds === null || (people.length > 1 && staff.length === people.length)
      ? 'All engineers'
      : staff.length > 1
        ? staff.length + ' engineers'
        : engineerName(staff[0]?.name || 'Engineer diary')
  const actualView =
    new URLSearchParams(location.search).get('view') === 'map' ? 'map' : view
  const navigate = useNavigate()
  function selectView(v: 'list' | 'calendar' | 'map') {
    setView(v)
    const params = new URLSearchParams(location.search)
    if (params.has('view')) {
      params.delete('view')
      navigate(
        { pathname: location.pathname, search: params.toString() },
        { replace: true, state: location.state },
      )
    }
  }
  return (
    <Screen
      title={
        <button
          type="button"
          className="mh-engineer-title"
          aria-label={'Select engineers: ' + title}
          aria-expanded={picker}
          disabled={!people.length}
          onClick={openPicker}
        >
          {title}
          <ChevronDown size={19} />
        </button>
      }
      back="/diary"
      action={
        <button
          className="mh-icon"
          aria-label="Refresh diary"
          onClick={r.reload}
        >
          <RefreshCw size={20} />
        </button>
      }
    >
      {picker && (
        <section className="mh-engineer-picker" aria-label="Choose engineers">
          <div className="mh-picker-heading">
            <strong>Choose engineers</strong>
            <button
              type="button"
              className="mh-text-button"
              onClick={() => setPicker(false)}
            >
              Cancel
            </button>
          </div>
          <button
            type="button"
            className="mh-picker-row"
            aria-pressed={people.every((s) => draft.includes(s.id))}
            onClick={() =>
              setDraft(
                people.every((s) => draft.includes(s.id))
                  ? []
                  : people.map((s) => s.id),
              )
            }
          >
            <Users size={21} />
            <span>All engineers</span>
            {people.every((s) => draft.includes(s.id)) && <Check size={20} />}
          </button>
          {people.map((s) => (
            <label key={s.id} className="mh-picker-row">
              <HardHat
                size={21}
                style={
                  {
                    '--w-engineer-tone': engineerTone(s.id, s.name),
                  } as CSSProperties
                }
              />
              <span>{engineerName(s.name) || s.name}</span>
              <input
                type="checkbox"
                checked={draft.includes(s.id)}
                onChange={(e) =>
                  setDraft((v) =>
                    e.target.checked
                      ? [...v, s.id]
                      : v.filter((id) => id !== s.id),
                  )
                }
              />
            </label>
          ))}
          <button
            type="button"
            className="mh-primary"
            disabled={!draft.length}
            onClick={() => {
              const params = new URLSearchParams(location.search)
              params.set('date', date)
              if (people.every((s) => draft.includes(s.id)))
                params.delete('engineers')
              else params.set('engineers', draft.join(','))
              navigate(
                { pathname: '/diary/all', search: params.toString() },
                { replace: true, state: location.state },
              )
              setSelected('')
              setPicker(false)
            }}
          >
            Show {draft.length} {draft.length === 1 ? 'engineer' : 'engineers'}
          </button>
        </section>
      )}
      <div className="mh-context">
        <div className="mh-segments" aria-label="Diary view">
          {(
            [
              { key: 'list', Icon: List },
              { key: 'calendar', Icon: CalendarDays },
              { key: 'map', Icon: MapIcon },
            ] as const
          ).map(({ key, Icon }) => (
            <button
              key={key}
              aria-label={key + ' view'}
              aria-pressed={actualView === key}
              onClick={() => selectView(key)}
            >
              <Icon size={22} />
            </button>
          ))}
        </div>
        <button className="mh-text-button" onClick={() => setDate(londonDay())}>
          Today
        </button>
      </div>
      <div className="mh-week">
        <button
          className="mh-icon"
          aria-label="Previous week"
          onClick={() => setDate(shiftDay(date, -7))}
        >
          <ChevronLeft size={19} />
        </button>
        {Array.from({ length: 7 }, (_, i) => shiftDay(monday(date), i)).map(
          (d) => (
            <button
              key={d}
              aria-label={dayLabel(d)}
              aria-pressed={d === date}
              onClick={() => {
                setDate(d)
                setSelected('')
              }}
            >
              <small>{dayLabel(d).slice(0, 1)}</small>
              <b>{Number(d.slice(-2))}</b>
            </button>
          ),
        )}
        <button
          className="mh-icon"
          aria-label="Next week"
          onClick={() => setDate(shiftDay(date, 7))}
        >
          <ChevronRight size={19} />
        </button>
      </div>
      <div className="mh-date-label">
        <label>
          <span>{dayLabel(date)}</span>
          <input
            type="date"
            aria-label="Diary date"
            value={date}
            onChange={(e) => {
              if (e.target.value) setDate(e.target.value)
            }}
          />
        </label>
        <small>
          {r.data && !r.data.scheduleError && !r.data.staffError
            ? activities.length + ' appointments'
            : 'ServiceM8'}
        </small>
      </div>
      <Notice
        loading={r.loading}
        error={r.error || r.data?.scheduleError || r.data?.staffError}
        retry={r.reload}
      />
      {actualView === 'map' && (
        <div className="mh-map">
          <DispatchMap
            markers={markers}
            selectedId={selected}
            onSelect={setSelected}
          />
          {chosen && rows.get(chosen.id) && (
            <JobRow job={rows.get(chosen.id)!} />
          )}
          <p className="mh-note">
            Engineer markers are last-known locations, not historical positions
            or continuous tracking.
          </p>
        </div>
      )}
      {actualView === 'calendar' ? (
        <Timeline activities={activities} rows={rows} date={date} />
      ) : (
        <div className="mh-list">
          {activities.map((a) => (
            <JobRow key={a.id} job={rows.get(a.id)!} />
          ))}
          {!activities.length &&
            !r.loading &&
            !r.error &&
            !r.data?.scheduleError &&
            !r.data?.staffError && (
              <p className="mh-note">No appointments for the selected day.</p>
            )}
        </div>
      )}
    </Screen>
  )
}
// Recently opened records are kept only in the current app session, not browser storage.
const recentClients: Client[] = []
let hubSearch = ''
const serviceM8Login = 'https://www.servicem8.com/login-page'
export function CustomerHub() {
  const [query, setQuery] = useViewState('mh.hub.query', '')
  const navigate = useNavigate()
  return (
    <section className="mh-screen mh-customer-hub">
      <header className="mh-hub-header">
        <h1>Customers</h1>
        <Link
          className="mh-icon"
          aria-label="Add customer"
          to="/clients/new"
          state={{ mhFrom: true }}
        >
          <Plus size={27} />
        </Link>
      </header>
      <form
        className="mh-search"
        onSubmit={(e) => {
          e.preventDefault()
          if (query.trim()) {
            hubSearch = query.trim()
            navigate('/clients/directory', {
              state: { mhFrom: true, fromHubSearch: true },
            })
          }
        }}
      >
        <Search size={21} />
        <input
          aria-label="Search customers"
          type="search"
          maxLength={100}
          placeholder="Name, postcode or phone number"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button type="submit" className="mh-text-button">
          Find
        </button>
      </form>
      <Group>
        <RowLink to="/clients/messages" icon={<MessagesSquare size={24} />}>
          <strong>Messaging</strong>
          <small>Customer conversations</small>
        </RowLink>
        <RowLink to="/clients/booking" icon={<CalendarPlus size={24} />}>
          <strong>New booking</strong>
          <small>Arrange customer work</small>
        </RowLink>
        <RowLink to="/clients/directory" icon={<ContactRound size={24} />}>
          <strong>Customer directory</strong>
          <small>Browse and search records</small>
        </RowLink>
        <RowLink to="/clients/manage" icon={<SlidersHorizontal size={24} />}>
          <strong>Manage records</strong>
          <small>Contact and property details</small>
        </RowLink>
      </Group>
      <Group title="Recently viewed">
        {recentClients.map((c) => (
          <RowLink
            key={c.id}
            to={'/clients/' + c.id}
            icon={<UserRound size={22} />}
          >
            <strong>{c.name}</strong>
            <small>{c.address}</small>
          </RowLink>
        ))}
        {!recentClients.length && (
          <p className="mh-note">
            Customers you open during this session will appear here.
          </p>
        )}
      </Group>
    </section>
  )
}
export function CustomerAction({ kind }: { kind: 'new' | 'booking' }) {
  const location = useLocation()
  const clientId =
    typeof location.state?.bookingClientId === 'string' &&
    /^[a-f0-9-]{36}$/i.test(location.state.bookingClientId)
      ? location.state.bookingClientId
      : ''
  const title = kind === 'new' ? 'Add customer' : 'New booking'
  return (
    <Screen title={title} back="/clients">
      <Group>
        {kind === 'booking' && !clientId && (
          <RowLink to="/clients/directory" icon={<Users size={22} />}>
            Find an existing customer
          </RowLink>
        )}
        <a
          className="mh-row"
          href={
            clientId
              ? 'https://go.servicem8.com/OpenClient/' + clientId
              : serviceM8Login
          }
          target="_blank"
          rel="noreferrer"
        >
          <span className="mh-row-icon">
            <ExternalLink size={22} />
          </span>
          <span className="mh-row-content">
            <strong>Continue in ServiceM8</strong>
            <small>
              {kind === 'new'
                ? 'Create a customer record'
                : 'Create and schedule a job'}
            </small>
          </span>
          <ChevronRight size={19} />
        </a>
      </Group>
      <p className="mh-note">
        Creating records and bookings in WhitfieldOS requires write access.
        Until that is enabled, use ServiceM8 to save changes.
      </p>
    </Screen>
  )
}
type JobPhoto = { id: string; name: string; timestamp: string }
const jobPhotoUrl = (jobId: string, photoId: string) =>
  '/api/servicem8/mobile-photo?' +
  new URLSearchParams({ id: photoId, job: jobId })

function JobPhotoTile({
  photo,
  jobId,
  onOpen,
}: {
  photo: JobPhoto
  jobId: string
  onOpen: () => void
}) {
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  return (
    <button
      type="button"
      className="mh-gallery-tile"
      aria-label={
        failed ? 'Retry photo' : 'View ' + (photo.name || 'job photo')
      }
      onClick={() => {
        if (failed) {
          setFailed(false)
          setAttempt((n) => n + 1)
        } else onOpen()
      }}
    >
      {failed ? (
        <span>Photo unavailable · Retry</span>
      ) : (
        <img
          src={jobPhotoUrl(jobId, photo.id) + '&retry=' + attempt}
          alt={photo.name || 'Job photo'}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
        />
      )}
    </button>
  )
}

function JobPhotoViewer({
  jobId,
  photo,
  onClose,
}: {
  jobId: string
  photo: JobPhoto
  onClose: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const el = dialog.current
    if (el && !el.open) el.showModal()
  }, [])
  return (
    <dialog
      ref={dialog}
      className="mh-photo-viewer"
      aria-label="Job photo viewer"
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
    >
      <div className="mh-photo-viewer-heading">
        <strong>{photo.name || 'Job photo'}</strong>
        <button className="mh-text-button" onClick={onClose}>
          Close
        </button>
      </div>
      {failed ? (
        <button
          className="mh-text-button"
          onClick={() => {
            setFailed(false)
            setAttempt((n) => n + 1)
          }}
        >
          Photo unavailable · Retry
        </button>
      ) : (
        <img
          className="mh-photo-preview"
          src={jobPhotoUrl(jobId, photo.id) + '&retry=' + attempt}
          alt={photo.name || 'Selected job photo'}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
        />
      )}
    </dialog>
  )
}

function JobPhotoGallery({
  jobId,
  photos,
}: {
  jobId: string
  photos: JobPhoto[]
}) {
  const [selected, setSelected] = useState<JobPhoto | null>(null)
  if (!photos.length)
    return <p className="mh-note">No supported image files on this page.</p>
  return (
    <>
      <div className="mh-photo-gallery">
        {photos.map((photo) => (
          <JobPhotoTile
            key={photo.id}
            jobId={jobId}
            photo={photo}
            onOpen={() => setSelected(photo)}
          />
        ))}
      </div>
      {selected && (
        <JobPhotoViewer
          key={selected.id}
          jobId={jobId}
          photo={selected}
          onClose={() => setSelected(null)}
        />
      )}
    </>
  )
}
function JobConversation({ jobId }: { jobId: string }) {
  const [cursor, setCursor] = useState('-1')
  const [photoCursor, setPhotoCursor] = useState('-1')
  const [view, setView] = useState<'texts' | 'photos'>('texts')
  const sms = useRead<{
    messages: {
      id: string
      message: string
      direction: string
      timestamp: string
    }[]
    next: string
  }>(view === 'texts' ? endpoint('job-sms', jobId, { cursor }) : '')
  const photos = useRead<{
    photos: { id: string; name: string; timestamp: string }[]
    next: string
  }>(endpoint('job-photos', jobId, { cursor: photoCursor }))
  return (
    <>
      <div
        className="mh-conversation-tabs"
        role="group"
        aria-label="Job conversation view"
      >
        <button
          type="button"
          aria-pressed={view === 'texts'}
          onClick={() => setView('texts')}
        >
          Texts
        </button>
        <button
          type="button"
          aria-pressed={view === 'photos'}
          onClick={() => setView('photos')}
        >
          Job photos
        </button>
      </div>
      {view === 'texts' ? (
        <>
          <Notice loading={sms.loading} error={sms.error} retry={sms.reload} />
          {sms.data && (
            <Group title="Sent and received">
              {[...sms.data.messages]
                .sort((a, b) => a.timestamp.localeCompare(b.timestamp))
                .map((m) => (
                  <div
                    key={m.id}
                    className={
                      'mh-sms-bubble ' +
                      (m.direction === 'outbound' ? 'outbound' : 'inbound')
                    }
                  >
                    <small>
                      {m.direction === 'outbound' ? 'Sent' : 'Received'} ·{' '}
                      {m.timestamp}
                    </small>
                    <div>{m.message}</div>
                  </div>
                ))}
              {!sms.data.messages.length && (
                <p className="mh-note">No job-linked texts in this page.</p>
              )}
            </Group>
          )}
          {sms.data?.next && (
            <button
              className="mh-primary"
              onClick={() => setCursor(sms.data!.next)}
            >
              More texts
            </button>
          )}
          {cursor !== '-1' && (
            <button className="mh-text-button" onClick={() => setCursor('-1')}>
              First page
            </button>
          )}
        </>
      ) : null}
      <Notice
        loading={photos.loading}
        error={photos.error}
        retry={photos.reload}
      />
      {photos.data && (
        <Group title="Photos on this job">
          <JobPhotoGallery jobId={jobId} photos={photos.data.photos} />
        </Group>
      )}
      {photos.data?.next && (
        <button
          className="mh-text-button"
          onClick={() => setPhotoCursor(photos.data!.next)}
        >
          More photos
        </button>
      )}
      {photoCursor !== '-1' && (
        <button className="mh-text-button" onClick={() => setPhotoCursor('-1')}>
          First page
        </button>
      )}
      {view === 'texts' && (
        <p className="mh-note">
          Job photos are shown separately because ServiceM8 does not identify
          which text message each photo belongs to.
        </p>
      )}
    </>
  )
}
function CustomerJobConversations({ clientId }: { clientId: string }) {
  const [cursor, setCursor] = useState('-1')
  const [jobId, setJobId] = useState('')
  const jobs = useRead<{ jobs: RecordJob[]; next: string }>(
    endpoint('history', clientId, { cursor }),
  )
  return (
    <>
      <Group title="Job conversations">
        <Notice loading={jobs.loading} error={jobs.error} retry={jobs.reload} />
        {jobs.data?.jobs.map((j) => (
          <button
            type="button"
            className="mh-edit-value mh-photo-row"
            key={j.id}
            aria-pressed={jobId === j.id}
            onClick={() => setJobId(j.id)}
          >
            <span>
              #{j.number} · {j.status}
              <small>{j.description.slice(0, 100)}</small>
            </span>
            <ChevronRight size={18} />
          </button>
        ))}
        {jobs.data && !jobs.data.jobs.length && (
          <p className="mh-note">No jobs in this page.</p>
        )}
        {jobs.data?.next && (
          <button
            type="button"
            className="mh-text-button"
            onClick={() => {
              setJobId('')
              setCursor(jobs.data!.next)
            }}
          >
            More jobs
          </button>
        )}
        {cursor !== '-1' && (
          <button
            type="button"
            className="mh-text-button"
            onClick={() => {
              setJobId('')
              setCursor('-1')
            }}
          >
            First page
          </button>
        )}
      </Group>
      {jobId && <JobConversation key={jobId} jobId={jobId} />}
    </>
  )
}
export function CustomerMessages() {
  const { id = '' } = useParams()
  const [offset, setOffset] = useViewState('mh.messages.offset.' + id, 0)
  const r = useRead<{
    messages: {
      id: string
      clientId: string
      jobId: string
      from: string
      subject: string
      message: string
      timestamp: string
      unread: boolean
    }[]
    nextOffset: number | null
  }>(endpoint('messages', id, { offset: String(offset) }))
  return (
    <Screen
      title="Messaging"
      back={id ? '/clients/' + id : '/clients'}
      action={
        <button
          className="mh-icon"
          aria-label="Refresh messages"
          onClick={r.reload}
        >
          <RefreshCw size={21} />
        </button>
      }
    >
      {id && <CustomerJobConversations key={id} clientId={id} />}
      <Notice loading={r.loading} error={r.error} retry={r.reload} />
      {r.data && (
        <Group title="Incoming SMS">
          {r.data.messages.map((m) => (
            <div key={m.id} className="mh-field mh-message">
              <small>
                {m.unread ? 'Unread · ' : ''}
                {m.timestamp}
              </small>
              <strong>{m.from || m.subject || 'Customer message'}</strong>
              <div>{m.message || 'Message text unavailable'}</div>
              {m.clientId && !id && (
                <Link
                  className="mh-text-button"
                  state={{ mhFrom: true, mhOrigin: 'clients' }}
                  to={'/clients/' + m.clientId}
                >
                  Customer record
                </Link>
              )}
              {m.jobId && (
                <Link
                  className="mh-text-button"
                  state={{ mhFrom: true, mhOrigin: 'clients' }}
                  to={'/records/job/' + m.jobId}
                >
                  Related job
                </Link>
              )}
            </div>
          ))}
          {!r.data.messages.length && (
            <p className="mh-note">
              {r.data.nextOffset !== null
                ? 'No matching SMS in this page. Check the next page.'
                : 'No matching SMS in this page.'}
            </p>
          )}
        </Group>
      )}
      {r.data && r.data.nextOffset !== null && (
        <button
          className="mh-primary"
          onClick={() => setOffset(r.data!.nextOffset!)}
        >
          Next messages
        </button>
      )}
      {offset > 0 && (
        <button className="mh-text-button" onClick={() => setOffset(0)}>
          Back to latest messages
        </button>
      )}
      <a
        className="mh-external"
        href={id ? 'https://go.servicem8.com/OpenClient/' + id : serviceM8Login}
        target="_blank"
        rel="noreferrer"
      >
        Open ServiceM8 to send or reply <ExternalLink size={16} />
      </a>
      <p className="mh-note">
        Job-linked texts and photos are read directly from ServiceM8, subject to
        API permissions. Sending SMS requires OAuth authorization; live
        notifications are not connected yet.
      </p>
    </Screen>
  )
}
export function ClientDirectory() {
  const location = useLocation()
  const key = 'mh.clients.' + location.key
  const initial = location.state?.fromHubSearch === true ? hubSearch : ''
  const [query, setQuery] = useViewState(key + '.query', initial)
  const [submitted, setSubmitted] = useViewState(key + '.submitted', initial)
  const [cursor, setCursor] = useViewState(key + '.cursor', '-1')
  const manage = location.pathname === '/clients/manage'
  const r = useRead<{ clients: Client[]; next: string }>(
    endpoint('clients', '', { q: submitted, cursor }),
  )
  return (
    <Screen
      title={manage ? 'Manage records' : 'Customer directory'}
      back="/clients"
    >
      <form
        className="mh-search"
        onSubmit={(e) => {
          e.preventDefault()
          setCursor('-1')
          setSubmitted(query.trim())
        }}
      >
        <Search size={21} />
        <input
          type="search"
          aria-label="Search customers"
          maxLength={100}
          placeholder="Name, postcode or phone"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button className="mh-text-button" type="submit">
          Find
        </button>
      </form>
      <Notice loading={r.loading} error={r.error} retry={r.reload} />
      <Group>
        {[...(r.data?.clients || [])]
          .sort((a, b) => a.name.localeCompare(b.name))
          .map((c) => (
            <RowLink
              key={c.id}
              to={'/clients/' + c.id}
              icon={<UserRound size={21} />}
            >
              <strong>{c.name}</strong>
              <small>{c.address}</small>
            </RowLink>
          ))}
        {r.data && !r.data.clients.length && (
          <p className="mh-note">
            {r.data.next
              ? 'No matches in this batch. Continue searching.'
              : 'No matches in this batch; end of directory.'}
          </p>
        )}
      </Group>
      {r.data?.next && (
        <button className="mh-primary" onClick={() => setCursor(r.data!.next)}>
          {submitted ? 'Continue search' : 'Next customers'}
        </button>
      )}
      {cursor !== '-1' && (
        <button className="mh-text-button" onClick={() => setCursor('-1')}>
          Back to first batch
        </button>
      )}
      <p className="mh-note">
        {manage
          ? 'Open a record to review its details or edit it in ServiceM8. '
          : ''}
        Search scans bounded batches. Continue to the end to check all
        customers. Phone searches need at least seven digits.
      </p>
    </Screen>
  )
}
export function ClientRecord() {
  const { id = '' } = useParams()
  const r = useRead<{ client: Client }>(endpoint('client', id))
  const c = r.data?.client
  useEffect(() => {
    if (!c) return
    const i = recentClients.findIndex((item) => item.id === c.id)
    if (i >= 0) recentClients.splice(i, 1)
    recentClients.unshift(c)
    recentClients.splice(8)
  }, [c])
  return (
    <Screen title={c?.name || 'Customer'} back="/clients">
      <Notice loading={r.loading} error={r.error} retry={r.reload} />
      {c && (
        <>
          <div className="mh-contact-actions">
            <Link
              to={'/clients/' + id + '/contacts'}
              state={{ mhFrom: true, mhOrigin: 'clients' }}
            >
              <Phone size={23} />
              <span>Call</span>
            </Link>
            <Link
              to={'/clients/' + id + '/messages'}
              state={{ mhFrom: true, mhOrigin: 'clients' }}
            >
              <MessagesSquare size={23} />
              <span>Message</span>
            </Link>
            <Link
              to={'/clients/' + id + '/contacts'}
              state={{ mhFrom: true, mhOrigin: 'clients' }}
            >
              <Mail size={23} />
              <span>Email</span>
            </Link>
            <Link
              to="/clients/booking"
              state={{ mhFrom: true, mhOrigin: 'clients', bookingClientId: id }}
            >
              <CalendarPlus size={23} />
              <span>Book</span>
            </Link>
          </div>
          <JobHistoryList key={id} clientId={id} />
          <Group title="Customer information">
            <EditableField
              label="Client name"
              value={c.name}
              kind="client"
              clientId={id}
              recordId={id}
              field="name"
              reload={r.reload}
            />
            <EditableField
              label="Job address"
              value={c.address}
              kind="client"
              clientId={id}
              recordId={id}
              field="address"
              reload={r.reload}
              multiline
            />
            <EditableField
              label="Billing address"
              value={c.billingAddress}
              kind="client"
              clientId={id}
              recordId={id}
              field="billing_address"
              reload={r.reload}
              multiline
            />
          </Group>
          <Group>
            <RowLink
              to={'/clients/' + id + '/contacts'}
              icon={<Users size={21} />}
            >
              Contacts
            </RowLink>
            <RowLink
              to={'/clients/' + id + '/messages'}
              icon={<MessagesSquare size={21} />}
            >
              Message history
            </RowLink>
            <RowLink
              to={'/clients/' + id + '/history'}
              icon={<Clock size={21} />}
            >
              Job history
            </RowLink>
          </Group>
          <a
            className="mh-external"
            href={'https://go.servicem8.com/OpenClient/' + id}
            target="_blank"
            rel="noreferrer"
          >
            Open customer in ServiceM8 <ExternalLink size={16} />
          </a>
        </>
      )}
    </Screen>
  )
}
function contactLabel(type: string) {
  const t = type.toLowerCase()
  return t === 'billing' || t === 'billing contact'
    ? 'Billing contact'
    : t === 'job' || t === 'job contact'
      ? 'Job contact'
      : type || 'Contact'
}
function JobContacts({ jobId }: { jobId: string }) {
  const r = useRead<{ contacts: Contact[] }>(endpoint('job-contacts', jobId))
  return (
    <>
      <Notice loading={r.loading} error={r.error} retry={r.reload} />
      {r.data?.contacts.map((c) => (
        <Group key={c.id} title={contactLabel(c.type)}>
          <Field label="Name">{c.name}</Field>
          <EditableField
            label="Email"
            value={c.email}
            kind="job-contact"
            clientId={jobId}
            recordId={c.id}
            field="email"
            reload={r.reload}
          />
          <EditableField
            label="Phone"
            value={c.phone}
            kind="job-contact"
            clientId={jobId}
            recordId={c.id}
            field="phone"
            reload={r.reload}
          />
          <EditableField
            label="Mobile"
            value={c.mobile}
            kind="job-contact"
            clientId={jobId}
            recordId={c.id}
            field="mobile"
            reload={r.reload}
          />
        </Group>
      ))}
      {r.data && !r.data.contacts.length && (
        <p className="mh-note">No job-specific contacts returned.</p>
      )}
    </>
  )
}
function JobHistoryList({
  clientId,
  exclude = '',
}: {
  clientId: string
  exclude?: string
}) {
  const r = useRead<{ jobs: RecordJob[] }>(
    endpoint('history-ordered', clientId),
  )
  return (
    <Group title="Job history">
      <Notice loading={r.loading} error={r.error} retry={r.reload} />
      {r.data?.jobs
        .filter((j) => j.id !== exclude)
        .map((j) => (
          <JobRow key={j.id} job={j} />
        ))}
      {r.data && !r.data.jobs.some((j) => j.id !== exclude) && (
        <p className="mh-note">No other jobs recorded.</p>
      )}
    </Group>
  )
}
function JobDiary({ jobId }: { jobId: string }) {
  const [view, setView] = useState<'notes' | 'documents' | 'messages'>('notes')
  const [cursor, setCursor] = useState('-1')
  const notes = useRead<{
    notes: { id: string; note: string; timestamp: string }[]
    next: string
  }>(view === 'notes' ? endpoint('job-notes', jobId, { cursor }) : '')
  const docs = useRead<{
    documents: { id: string; name: string; source: string; timestamp: string }[]
    next: string
  }>(view === 'documents' ? endpoint('job-documents', jobId, { cursor }) : '')
  const next = view === 'notes' ? notes.data?.next : docs.data?.next
  return (
    <section aria-label="Job diary" className="mh-group">
      <h2>Job diary</h2>
      <div
        className="mh-conversation-tabs"
        role="group"
        aria-label="Diary content"
      >
        {(['notes', 'documents', 'messages'] as const).map((v) => (
          <button
            key={v}
            type="button"
            aria-pressed={view === v}
            onClick={() => {
              setView(v)
              setCursor('-1')
            }}
          >
            {v === 'notes'
              ? 'Notes'
              : v === 'documents'
                ? 'Documents'
                : 'Texts & photos'}
          </button>
        ))}
      </div>
      {view === 'notes' && (
        <>
          <Notice
            loading={notes.loading}
            error={notes.error}
            retry={notes.reload}
          />
          {notes.data && (
            <Group>
              {[...notes.data.notes]
                .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
                .map((n) => (
                  <Field key={n.id} label={n.timestamp || 'Job note'}>
                    {n.note}
                  </Field>
                ))}
              {!notes.data.notes.length && (
                <p className="mh-note">No notes on this page.</p>
              )}
            </Group>
          )}
        </>
      )}
      {view === 'documents' && (
        <>
          <Notice
            loading={docs.loading}
            error={docs.error}
            retry={docs.reload}
          />
          {docs.data && (
            <Group>
              {[...docs.data.documents]
                .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
                .map((d) => (
                  <a
                    key={d.id}
                    className="mh-row"
                    href={
                      '/api/servicem8/mobile-document?' +
                      new URLSearchParams({ job: jobId, id: d.id })
                    }
                    target="_blank"
                    rel="noreferrer"
                  >
                    <FileText size={21} />
                    <span className="mh-row-content">
                      <strong>{d.name || 'PDF document'}</strong>
                      <small>
                        {[d.source, d.timestamp].filter(Boolean).join(' · ')}
                      </small>
                    </span>
                    <ExternalLink size={17} />
                  </a>
                ))}
              {!docs.data.documents.length && (
                <p className="mh-note">No PDF documents on this page.</p>
              )}
            </Group>
          )}
        </>
      )}
      {view === 'messages' ? (
        <JobConversation key={jobId} jobId={jobId} />
      ) : (
        <>
          {next && (
            <button className="mh-text-button" onClick={() => setCursor(next)}>
              More diary entries
            </button>
          )}
          {cursor !== '-1' && (
            <button className="mh-text-button" onClick={() => setCursor('-1')}>
              First page
            </button>
          )}
        </>
      )}
    </section>
  )
}
export function ClientContacts() {
  const { id = '' } = useParams()
  const r = useRead<{ contacts: Contact[] }>(endpoint('contacts', id))
  return (
    <Screen title="Contacts" back={'/clients/' + id}>
      <Notice loading={r.loading} error={r.error} retry={r.reload} />
      {r.data?.contacts.map((c, i) => (
        <Group title={contactLabel(c.type)} key={c.id || i}>
          <Field label="Name">{c.name}</Field>
          <EditableField
            label="Email"
            value={c.email}
            kind="contact"
            clientId={id}
            recordId={c.id}
            field="email"
            reload={r.reload}
          />
          <EditableField
            label="Phone"
            value={c.phone}
            kind="contact"
            clientId={id}
            recordId={c.id}
            field="phone"
            reload={r.reload}
          />
          <EditableField
            label="Mobile"
            value={c.mobile}
            kind="contact"
            clientId={id}
            recordId={c.id}
            field="mobile"
            reload={r.reload}
          />
          <div className="mh-contact-actions">
            {c.mobile && (
              <a href={'tel:' + c.mobile.replace(/[^+\d]/g, '')}>
                <Phone size={22} />
                Call
              </a>
            )}
            {c.phone && (
              <a href={'tel:' + c.phone.replace(/[^+\d]/g, '')}>
                <Phone size={22} />
                Landline
              </a>
            )}
            {c.email && (
              <a href={'mailto:' + c.email}>
                <Mail size={22} />
                Email
              </a>
            )}
          </div>
        </Group>
      ))}
      {r.data && !r.data.contacts.length && (
        <p className="mh-note">No contacts returned.</p>
      )}
    </Screen>
  )
}
export function ClientHistory() {
  const { id = '' } = useParams()
  return (
    <Screen title="Job history" back={'/clients/' + id}>
      <JobHistoryList key={id} clientId={id} />
    </Screen>
  )
}
export function JobRecordScreen() {
  const { id = '' } = useParams()
  const r = useRead<{ job: RecordJob }>(endpoint('job', id))
  const j = r.data?.job
  const customer = useRead<{ client: Client }>(
    j?.clientId ? endpoint('client', j.clientId) : '',
  )
  return (
    <Screen
      title={j?.number ? 'Job #' + j.number : 'Job details'}
      back="/diary"
    >
      <Notice loading={r.loading} error={r.error} retry={r.reload} />
      {j && (
        <>
          <Group>
            <div className="mh-field mh-job-heading">
              <Status status={j.status} />
              <div>
                <strong>{customer.data?.client.name || j.status}</strong>
                {customer.data?.client.name && <small>{j.status}</small>}
                <p>{j.address || 'Location unavailable'}</p>
              </div>
            </div>
          </Group>
          <Notice
            loading={customer.loading}
            error={customer.error}
            retry={customer.reload}
          />
          <Group title="Job information">
            <Field label="Job description">{j.description}</Field>
            <Field label="Work completed">{j.workDone}</Field>
          </Group>
          <JobContacts key={id} jobId={id} />
          <JobDiary key={id} jobId={id} />
          <Group>
            {j.clientId && (
              <RowLink to={'/clients/' + j.clientId} icon={<Users size={21} />}>
                Customer information
              </RowLink>
            )}
            <RowLink
              to={'/records/job/' + id + '/billing'}
              icon={<Wallet size={21} />}
              aside={
                j.grossPence === null
                  ? undefined
                  : money(j.grossPence) + ' inc VAT'
              }
            >
              Billing
            </RowLink>
            <RowLink
              to={'/records/job/' + id + '/description'}
              icon={<FileText size={21} />}
            >
              Job description
            </RowLink>
            <RowLink
              to={'/records/job/' + id + '/appointments'}
              icon={<CalendarDays size={21} />}
            >
              Appointments
            </RowLink>
            {j.clientId && (
              <RowLink
                to={'/clients/' + j.clientId + '/history'}
                icon={<Clock size={21} />}
              >
                Customer job history
              </RowLink>
            )}
          </Group>
          {j.clientId && (
            <JobHistoryList
              key={j.clientId}
              clientId={j.clientId}
              exclude={id}
            />
          )}
          <a
            className="mh-external"
            href={'https://go.servicem8.com/openjob/' + id}
            target="_blank"
            rel="noreferrer"
          >
            Other actions in ServiceM8 <ExternalLink size={16} />
          </a>
        </>
      )}
    </Screen>
  )
}
export function JobDescription() {
  const { id = '' } = useParams()
  const r = useRead<{ job: RecordJob }>(endpoint('job', id))
  return (
    <Screen title="Job description" back={'/records/job/' + id}>
      <Notice loading={r.loading} error={r.error} retry={r.reload} />
      {r.data && (
        <>
          <Group>
            <Field label="Job description">{r.data.job.description}</Field>
          </Group>
          <Group>
            <Field label="Work completed">{r.data.job.workDone}</Field>
          </Group>
        </>
      )}
    </Screen>
  )
}
export function JobAppointments() {
  const { id = '' } = useParams()
  const r = useRead<{ appointments: Appointment[] }>(
    endpoint('appointments', id),
  )
  return (
    <Screen title="Appointments" back={'/records/job/' + id}>
      <Notice loading={r.loading} error={r.error} retry={r.reload} />
      <Group>
        {r.data?.appointments.map((a, i) => (
          <Field key={a.id || i} label="Scheduled appointment">
            {a.start} – {a.end}
          </Field>
        ))}
        {r.data && !r.data.appointments.length && (
          <p className="mh-note">No scheduled appointments returned.</p>
        )}
      </Group>
    </Screen>
  )
}
export function JobBilling() {
  const { id = '' } = useParams()
  const r = useRead<{ lines: BillingLine[]; netPence: number | null }>(
    endpoint('billing', id),
  )
  const j = useRead<{ job: RecordJob }>(endpoint('job', id))
  return (
    <Screen title="Billing" back={'/records/job/' + id}>
      <Notice loading={j.loading} error={j.error} retry={j.reload} />
      {j.data && (
        <Group title="Invoice information">
          <Field label="Billing address">
            {j.data.job.billingAddress || j.data.job.address}
          </Field>
          <Field label="Invoice status">
            {j.data.job.paid
              ? 'Paid'
              : j.data.job.invoiceSent
                ? 'Sent'
                : 'Not sent'}
          </Field>
          <Field label="Invoice total · inc VAT">
            {money(j.data.job.grossPence)}
          </Field>
        </Group>
      )}
      <Notice loading={r.loading} error={r.error} retry={r.reload} />
      {r.data && (
        <>
          <Group title="Items and services">
            {r.data.lines.map((l) => (
              <div key={l.id}>
                <div className="mh-billing-line">
                  <div>
                    <strong>{l.name || 'Unnamed item'}</strong>
                    <small>
                      {l.quantity ?? '—'} × {money(l.unitPence)}
                    </small>
                  </div>
                  <b>{money(l.totalPence)}</b>
                </div>
                {j.data?.job.billingEditable &&
                  l.priceEditable &&
                  typeof l.priceRaw === 'string' && (
                    <EditableField
                      label="Unit selling price · £ ex VAT"
                      value={l.priceRaw}
                      kind="job-price"
                      clientId={id}
                      recordId={l.id}
                      field="price"
                      reload={() => {
                        r.reload()
                        j.reload()
                      }}
                    />
                  )}
              </div>
            ))}
            {!r.data.lines.length && (
              <p className="mh-note">No itemised charges returned.</p>
            )}
          </Group>
          <Group>
            <div className="mh-billing-line">
              <strong>Subtotal · ex VAT</strong>
              <b>{money(r.data.netPence)}</b>
            </div>
          </Group>
          <p className="mh-note">
            Itemised charges exclude VAT. Missing totals are not treated as
            zero. Only existing ex-VAT items on unissued quotes and work orders
            can be edited here. Issued, paid, exported and bundled items stay
            locked.
          </p>
        </>
      )}
    </Screen>
  )
}
