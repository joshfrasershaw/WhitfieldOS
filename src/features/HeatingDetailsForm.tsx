import { useState } from 'react'
import {
  boilerTypes,
  emptyHeating,
  fuelOptions,
  heatingFields,
  validateHeating,
} from '../lib/heatingRecord'
import type { HeatingRecord } from '../lib/heatingRecord'

export default function HeatingDetailsForm({
  record,
  onSave,
  onReload,
}: {
  record: HeatingRecord | null
  onSave: (record: HeatingRecord) => void
  onReload: () => void
}) {
  const [draft, setDraft] = useState(record?.details ?? emptyHeating)
  const [editing, setEditing] = useState(!record)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [conflict, setConflict] = useState(false)
  const [saved, setSaved] = useState(false)

  async function save() {
    const validated = validateHeating(draft)
    if ('error' in validated) {
      setError(validated.error)
      return
    }
    setBusy(true)
    setError('')
    setSaved(false)
    try {
      const response = await fetch('/api/passport/heating', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          details: validated.details,
          expectedVersion: record?.version ?? null,
        }),
      })
      const result = await response.json()
      if (!response.ok) {
        if (response.status === 409) setConflict(true)
        throw new Error(
          typeof result.error === 'string'
            ? result.error
            : 'Could not save your details.',
        )
      }
      if (!result.record?.version || !result.record?.details)
        throw new Error(
          'Could not confirm your details were saved. Please reload.',
        )
      onSave(result.record)
      setDraft(result.record.details)
      setEditing(false)
      setSaved(true)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save your details.')
    } finally {
      setBusy(false)
    }
  }

  if (!editing && record)
    return (
      <div className="wc-section">
        <p className="wc-muted">
          Provided by you · Not verified by a Whitfield engineer
        </p>
        {saved && (
          <p className="wc-positive" role="status">
            Boiler details saved.
          </p>
        )}
        {heatingFields
          .filter(({ key }) => record.details[key])
          .map(({ key, label }) => (
            <div className="wc-info" key={key}>
              <small>{label}</small>
              <strong>{record.details[key]}</strong>
            </div>
          ))}
        <button
          className="wc-primary"
          type="button"
          onClick={() => {
            setEditing(true)
            setSaved(false)
          }}
        >
          Edit boiler details
        </button>
      </div>
    )
  return (
    <form
      className="wc-boiler-form"
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      <h2>{record ? 'Edit boiler details' : 'Add boiler details'}</h2>
      <p className="wc-muted">
        Enter what you know. Leave anything you’re unsure about blank. These
        details will be shared with Whitfield.
      </p>
      {heatingFields.map(({ key, label, placeholder, max }) => {
        const options =
          key === 'fuel'
            ? fuelOptions
            : key === 'boilerType'
              ? boilerTypes
              : null
        return (
          <label className="wc-boiler-field" key={key}>
            <span>{label}</span>
            {options ? (
              <select
                value={draft[key]}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, [key]: e.target.value }))
                }
              >
                <option value="">Not sure</option>
                {options.map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
            ) : key === 'notes' ? (
              <textarea
                rows={3}
                value={draft[key]}
                maxLength={max}
                placeholder={placeholder}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, [key]: e.target.value }))
                }
              />
            ) : (
              <input
                value={draft[key]}
                maxLength={max}
                placeholder={placeholder}
                inputMode={
                  key === 'installationYear'
                    ? 'numeric'
                    : key === 'outputKw'
                      ? 'decimal'
                      : 'text'
                }
                onChange={(e) =>
                  setDraft((d) => ({ ...d, [key]: e.target.value }))
                }
              />
            )}
          </label>
        )
      })}
      <p className="wc-muted">
        Only include information you already know or can read from the outside
        of your boiler or its paperwork.
      </p>
      {error && (
        <p role="alert" className="wc-notice">
          {error}
        </p>
      )}
      {conflict && (
        <button className="wc-inline" type="button" onClick={onReload}>
          Reload saved details
        </button>
      )}
      <button type="submit" className="wc-primary" disabled={busy || conflict}>
        {busy ? 'Saving…' : 'Save boiler details'}
      </button>
      {record && (
        <button
          className="wc-inline"
          type="button"
          disabled={busy}
          onClick={() => {
            setDraft(record.details)
            setEditing(false)
            setError('')
            setConflict(false)
          }}
        >
          Cancel
        </button>
      )}
    </form>
  )
}
