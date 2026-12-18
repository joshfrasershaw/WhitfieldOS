import { useEffect, useMemo, useState } from 'react'
import type { DragEvent, FormEvent } from 'react'
import {
  CalendarDays,
  Check,
  GripVertical,
  Copy,
  List,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react'
import {
  deleteSocialPost,
  groupSocialPosts,
  nextSocialPostId,
  upsertSocialPost,
} from '../lib/socialSchedule'
import { socialImageSrc, socialImages } from '../lib/socialImages'
import type {
  SocialPlatforms,
  SocialPost,
  SocialStatus,
} from '../lib/socialSchedule'
import { socialScheduleRepository } from '../lib/socialScheduleRepository'
import {
  nextFreeDate,
  postFromTemplate,
  socialTemplates,
} from '../lib/socialTemplates'
import type { SocialTemplate } from '../lib/socialTemplates'
import './social.css'

const statusLabel: Record<SocialStatus, string> = {
  ready: 'Awaiting approval',
  'needs-content': 'Needs content',
  scheduled: 'Scheduled',
  posted: 'Posted',
}

const formatDate = (date: string) =>
  new Date(`${date}T12:00:00`).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })

function PostCard({
  post,
  onEdit,
}: {
  post: SocialPost
  onEdit: (post: SocialPost) => void
}) {
  const [copied, setCopied] = useState(false)
  const src = socialImageSrc(post.imageKey)
  const copyCaption = async () => {
    try {
      await navigator.clipboard.writeText(post.caption)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }
  return (
    <article className="panel social-card">
      {src ? (
        <img
          className="social-card-image"
          src={src}
          alt={post.title}
          loading="lazy"
        />
      ) : (
        <div className="social-card-image social-card-no-image">No photo</div>
      )}
      <div className="social-card-body">
        <div className="social-card-meta">
          <span>
            {formatDate(post.date)} · {post.time}
          </span>
          <span className="social-badge">
            {post.platforms === 'both' ? 'FB + IG' : 'FB'}
          </span>
          <span className="social-badge social-badge-grey">{post.pillar}</span>
          <span className={`social-badge social-status-${post.status}`}>
            {statusLabel[post.status]}
          </span>
        </div>
        <h3>{post.title}</h3>
        {post.notes && <p className="social-notes">{post.notes}</p>}
        <details className="social-caption">
          <summary>Caption</summary>
          <p>{post.caption}</p>
        </details>
        <div className="social-card-actions">
          <button
            type="button"
            className="button secondary"
            onClick={copyCaption}
          >
            {copied ? <Check size={14} /> : <Copy size={14} />}
            {copied ? 'Copied' : 'Copy caption'}
          </button>
          <button
            type="button"
            className="button secondary"
            onClick={() => onEdit(post)}
          >
            <Pencil size={14} /> Edit
          </button>
        </div>
      </div>
    </article>
  )
}

function PostEditor({
  post,
  onSave,
  onDelete,
  onClose,
}: {
  post: SocialPost
  onSave: (post: SocialPost) => void
  onDelete: (id: number) => void
  onClose: () => void
}) {
  const [draft, setDraft] = useState(post)
  const set = <K extends keyof SocialPost>(key: K, value: SocialPost[K]) =>
    setDraft((current) => ({ ...current, [key]: value }))
  const submit = (event: FormEvent) => {
    event.preventDefault()
    onSave({ ...draft, notes: draft.notes?.trim() ? draft.notes : null })
  }
  return (
    <form className="panel social-editor" onSubmit={submit}>
      <div className="social-editor-head">
        <h2>{post.title ? `Edit — ${post.title}` : 'New post'}</h2>
        <button
          type="button"
          className="social-icon-button"
          onClick={onClose}
          aria-label="Close editor"
        >
          <X size={16} />
        </button>
      </div>
      <div className="social-editor-grid">
        <label>
          Title
          <input
            required
            value={draft.title}
            onChange={(e) => set('title', e.target.value)}
          />
        </label>
        <label>
          Date
          <input
            required
            type="date"
            value={draft.date}
            onChange={(e) => set('date', e.target.value)}
          />
        </label>
        <label>
          Time
          <input
            required
            type="time"
            value={draft.time}
            onChange={(e) => set('time', e.target.value)}
          />
        </label>
        <label>
          Status
          <select
            value={draft.status}
            onChange={(e) => set('status', e.target.value as SocialStatus)}
          >
            <option value="ready">Awaiting approval</option>
            <option value="needs-content">Needs content</option>
            <option value="scheduled">Scheduled</option>
            <option value="posted">Posted</option>
          </select>
        </label>
        <label>
          Platforms
          <select
            value={draft.platforms}
            onChange={(e) =>
              set('platforms', e.target.value as SocialPlatforms)
            }
          >
            <option value="facebook">Facebook</option>
            <option value="both">Facebook + Instagram</option>
          </select>
        </label>
        <label>
          Type
          <input
            value={draft.pillar}
            onChange={(e) => set('pillar', e.target.value)}
          />
        </label>
        <label>
          Photo
          <select
            value={draft.imageKey ?? ''}
            onChange={(e) => set('imageKey', e.target.value || null)}
          >
            <option value="">No photo</option>
            {socialImages.map((image) => (
              <option key={image.key} value={image.key}>
                {image.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Notes
          <input
            value={draft.notes ?? ''}
            onChange={(e) => set('notes', e.target.value)}
          />
        </label>
      </div>
      {socialImageSrc(draft.imageKey) && (
        <img
          className="social-editor-image"
          src={socialImageSrc(draft.imageKey) ?? undefined}
          alt={draft.title}
        />
      )}
      <label className="social-editor-caption">
        Caption
        <textarea
          required
          rows={10}
          value={draft.caption}
          onChange={(e) => set('caption', e.target.value)}
        />
      </label>
      <div className="social-editor-actions">
        <button type="submit" className="button">
          Save changes
        </button>
        <button type="button" className="button secondary" onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className="button secondary social-delete"
          onClick={() => {
            if (window.confirm(`Delete “${post.title}”?`)) onDelete(post.id)
          }}
        >
          <Trash2 size={14} /> Delete post
        </button>
      </div>
      <p className="social-editor-note">
        Changes save in this browser. They do not change posts already scheduled
        on Facebook or Instagram.
      </p>
    </form>
  )
}

function TemplatesPanel({
  onAdd,
}: {
  onAdd: (template: SocialTemplate) => void
}) {
  const dragStart = (event: DragEvent, template: SocialTemplate) => {
    event.dataTransfer.setData('text/plain', template.id)
    event.dataTransfer.effectAllowed = 'copy'
  }
  return (
    <section className="panel social-templates">
      <div className="social-templates-head">
        <h2>Approved templates</h2>
        <p>
          Drag a template onto a day in the calendar, or use Add and pick the
          date in the editor. Image and caption come with it — the new post
          starts as awaiting approval.
        </p>
      </div>
      <div className="social-templates-grid">
        {socialTemplates.map((template) => (
          <article
            className="social-template-card"
            key={template.id}
            draggable
            onDragStart={(event) => dragStart(event, template)}
          >
            <img
              className="social-template-image"
              src={socialImageSrc(template.imageKey) ?? undefined}
              alt={template.title}
              loading="lazy"
              draggable={false}
            />
            <div className="social-template-body">
              <div className="social-card-meta">
                <span className="social-badge">
                  {template.platforms === 'both' ? 'FB + IG' : 'FB'}
                </span>
                <span className="social-badge social-badge-grey">
                  {template.pillar}
                </span>
              </div>
              <h3>{template.title}</h3>
              <p>{template.description}</p>
              <div className="social-template-actions">
                <span className="social-template-drag-hint">
                  <GripVertical size={14} /> Drag to a day
                </span>
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => onAdd(template)}
                >
                  <Plus size={14} /> Add
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}

function CalendarView({
  posts,
  onEdit,
  onDropTemplate,
}: {
  posts: SocialPost[]
  onEdit: (post: SocialPost) => void
  onDropTemplate: (templateId: string, date: string) => void
}) {
  const [month, setMonth] = useState('2026-12')
  const [dropDate, setDropDate] = useState<string | null>(null)
  const [year, monthNumber] = month.split('-').map(Number)
  const first = new Date(year, monthNumber - 1, 1)
  const daysInMonth = new Date(year, monthNumber, 0).getDate()
  const leadBlanks = (first.getDay() + 6) % 7
  const move = (offset: number) => {
    const next = new Date(year, monthNumber - 1 + offset, 1)
    setMonth(
      `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`,
    )
  }
  return (
    <section className="panel social-calendar">
      <div className="social-calendar-head">
        <button
          type="button"
          className="button secondary"
          onClick={() => move(-1)}
        >
          Previous
        </button>
        <h2>
          {first.toLocaleDateString('en-GB', {
            month: 'long',
            year: 'numeric',
          })}
        </h2>
        <button
          type="button"
          className="button secondary"
          onClick={() => move(1)}
        >
          Next
        </button>
      </div>
      <div className="social-calendar-grid">
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => (
          <div className="social-calendar-dayname" key={day}>
            {day}
          </div>
        ))}
        {Array.from({ length: leadBlanks }, (_, i) => (
          <div key={`blank-${i}`} />
        ))}
        {Array.from({ length: daysInMonth }, (_, i) => {
          const day = i + 1
          const date = `${month}-${String(day).padStart(2, '0')}`
          const dayPosts = posts.filter((p) => p.date === date)
          return (
            <div
              className={`social-calendar-cell${
                dropDate === date ? ' social-calendar-cell-drop' : ''
              }`}
              key={date}
              onDragOver={(event) => {
                event.preventDefault()
                event.dataTransfer.dropEffect = 'copy'
                setDropDate(date)
              }}
              onDragLeave={() => setDropDate(null)}
              onDrop={(event) => {
                event.preventDefault()
                setDropDate(null)
                const templateId = event.dataTransfer.getData('text/plain')
                if (templateId) onDropTemplate(templateId, date)
              }}
            >
              <span>{day}</span>
              {dayPosts.map((post) => (
                <button
                  type="button"
                  key={post.id}
                  className={`social-calendar-post social-status-${post.status}`}
                  onClick={() => onEdit(post)}
                >
                  {post.time} {post.title}
                </button>
              ))}
            </div>
          )
        })}
      </div>
    </section>
  )
}

export default function SocialMedia() {
  const [posts, setPosts] = useState<SocialPost[]>(() =>
    socialScheduleRepository.load(),
  )
  const [editing, setEditing] = useState<SocialPost | null>(null)
  const [view, setView] = useState<'list' | 'calendar'>('list')
  const groups = useMemo(() => groupSocialPosts(posts), [posts])

  useEffect(() => {
    socialScheduleRepository.save(posts)
  }, [posts])

  const addFromTemplate = (template: SocialTemplate, date: string) => {
    setEditing(postFromTemplate(template, date, nextSocialPostId(posts)))
  }

  const addPost = () => {
    const today = new Date().toISOString().slice(0, 10)
    setEditing({
      id: nextSocialPostId(posts),
      date: today,
      time: '07:30',
      title: '',
      pillar: 'People',
      platforms: 'facebook',
      status: 'ready',
      caption: '',
      imageKey: null,
      notes: null,
    })
  }

  return (
    <>
      <div className="page-heading social-heading">
        <div>
          <h1>Social Media</h1>
          <p className="page-description">
            Facebook posting schedule, with Instagram cross-posts once
            connected. Posts go out at 9am or earlier.
          </p>
        </div>
        <div className="social-heading-actions">
          <div className="social-view-toggle" role="group" aria-label="View">
            <button
              type="button"
              className={view === 'list' ? 'selected' : ''}
              onClick={() => setView('list')}
            >
              <List size={14} /> List
            </button>
            <button
              type="button"
              className={view === 'calendar' ? 'selected' : ''}
              onClick={() => setView('calendar')}
            >
              <CalendarDays size={14} /> Calendar
            </button>
          </div>
          <button type="button" className="button" onClick={addPost}>
            <Plus size={14} /> Add post
          </button>
          <button
            type="button"
            className="button secondary"
            onClick={() => {
              if (
                window.confirm(
                  'Reset the schedule to the original 27 posts? Your edits in this browser will be lost.',
                )
              ) {
                setPosts(socialScheduleRepository.reset())
                setEditing(null)
              }
            }}
          >
            <RotateCcw size={14} /> Reset
          </button>
        </div>
      </div>

      <div className="social-summary">
        {groups.map((group) => (
          <span key={group.status}>
            <strong>{group.posts.length}</strong> {group.label.toLowerCase()}
          </span>
        ))}
      </div>

      <TemplatesPanel
        onAdd={(template) => addFromTemplate(template, nextFreeDate(posts))}
      />

      {editing && (
        <PostEditor
          key={editing.id}
          post={editing}
          onSave={(post) => {
            setPosts((current) => upsertSocialPost(current, post))
            setEditing(null)
          }}
          onDelete={(id) => {
            setPosts((current) => deleteSocialPost(current, id))
            setEditing(null)
          }}
          onClose={() => setEditing(null)}
        />
      )}

      {view === 'calendar' ? (
        <CalendarView
          posts={posts}
          onEdit={setEditing}
          onDropTemplate={(templateId, date) => {
            const template = socialTemplates.find((t) => t.id === templateId)
            if (template) addFromTemplate(template, date)
          }}
        />
      ) : (
        groups.map((group) => (
          <section className="social-group" key={group.status}>
            <h2>
              {group.label} <span>({group.posts.length})</span>
            </h2>
            <div className="social-grid">
              {group.posts.map((post) => (
                <PostCard key={post.id} post={post} onEdit={setEditing} />
              ))}
            </div>
          </section>
        ))
      )}
    </>
  )
}
