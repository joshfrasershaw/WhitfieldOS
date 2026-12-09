import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'

export default function AdaptiveSheet({
  children,
  onClose,
  label,
  className = '',
}: {
  children: ReactNode
  onClose: () => void
  label: string
  className?: string
}) {
  const [mobile, setMobile] = useState(
    () => window.matchMedia('(max-width:800px)').matches,
  )
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const query = window.matchMedia('(max-width:800px)')
    const update = () => setMobile(query.matches)
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  useEffect(() => {
    if (!mobile || !dialog.current) return
    const el = dialog.current
    const previous =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null
    if (!el.open) el.showModal()
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      if (el.open) el.close()
      document.body.style.overflow = overflow
      previous?.focus()
    }
  }, [mobile])
  if (!mobile) return <section className={className}>{children}</section>
  return (
    <dialog
      ref={dialog}
      className={'app-adaptive-sheet ' + className}
      aria-label={label}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          const b = e.currentTarget.getBoundingClientRect()
          if (
            e.clientX < b.left ||
            e.clientX > b.right ||
            e.clientY < b.top ||
            e.clientY > b.bottom
          )
            onClose()
        }
      }}
    >
      <div className="app-sheet-handle" aria-hidden="true" />
      {children}
    </dialog>
  )
}
