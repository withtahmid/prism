import { useEffect, useRef } from 'react'

interface ConfirmDialogProps {
  title: string
  message: string
  confirmLabel?: string
  variant?: 'danger' | 'accent'
  hideCancel?: boolean
  onConfirm: () => void
  onCancel: () => void
}

export function ConfirmDialog({
  title,
  message,
  confirmLabel = 'Delete',
  variant = 'danger',
  hideCancel = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null)
  const confirmRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    // safe default: focus lands on Cancel, so Enter never destroys by accident
    ;(hideCancel ? confirmRef : cancelRef).current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onCancel, hideCancel])

  return (
    <div className="modal-overlay" onClick={onCancel}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby="confirm-message"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          // at most two focusable elements — cycle between them
          if (e.key === 'Tab' && !hideCancel) {
            e.preventDefault()
            ;(document.activeElement === cancelRef.current ? confirmRef : cancelRef).current?.focus()
          }
        }}
      >
        <div className="modal-title" id="confirm-title">
          {title}
        </div>
        <div className="modal-message" id="confirm-message">
          {message}
        </div>
        <div className="modal-actions">
          {!hideCancel && (
            <button type="button" ref={cancelRef} className="modal-btn modal-cancel" onClick={onCancel}>
              Cancel
            </button>
          )}
          <button
            type="button"
            ref={confirmRef}
            className={'modal-btn modal-confirm' + (variant === 'accent' ? ' accent' : '')}
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
