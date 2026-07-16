import { useRef } from 'react'
import type { Doc } from '../types'

function formatUpdated(t: number): string {
  const d = new Date(t)
  const sameYear = d.getFullYear() === new Date().getFullYear()
  return (
    d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) }) +
    ' · ' +
    d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
  )
}

interface SidebarProps {
  docs: Doc[]
  activeId: string
  open: boolean
  onSelect: (id: string) => void
  onDelete: (id: string) => void
  onNew: () => void
  onImport: (files: FileList) => void
}

export function Sidebar({ docs, activeId, open, onSelect, onDelete, onNew, onImport }: SidebarProps) {
  const fileRef = useRef<HTMLInputElement>(null)
  return (
    <div className={'sidebar' + (open ? '' : ' closed')}>
      <div className="sidebar-inner">
        <button type="button" className="new-doc" onClick={onNew}>
          <span className="new-doc-plus">+</span> New document
        </button>
        <button type="button" className="new-doc open-file" onClick={() => fileRef.current?.click()}>
          <span className="new-doc-plus">↑</span> Open .md file
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".md,.markdown,.mdown,.txt,text/markdown,text/plain"
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files?.length) onImport(e.target.files)
            e.target.value = ''
          }}
        />
        <div className="doc-list">
          {docs.map((d, i) => (
            <div
              key={d.id}
              className={'doc-item' + (d.id === activeId ? ' active' : '')}
              role="button"
              tabIndex={0}
              aria-current={d.id === activeId ? 'true' : undefined}
              onClick={() => onSelect(d.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  onSelect(d.id)
                }
              }}
            >
              <div className="doc-row">
                <span className="doc-index">{String(i + 1).padStart(2, '0')}</span>
                <span className="doc-title">{d.title || 'Untitled'}</span>
                <button
                  type="button"
                  className="doc-delete"
                  title="Delete document"
                  aria-label={`Delete ${d.title || 'Untitled'}`}
                  onClick={(e) => {
                    e.stopPropagation()
                    if (window.confirm(`Delete "${d.title || 'Untitled'}"? This cannot be undone.`)) onDelete(d.id)
                  }}
                >
                  ×
                </button>
              </div>
              <div className="doc-meta">{formatUpdated(d.updated)}</div>
            </div>
          ))}
        </div>
        <div className="sidebar-footer">
          <span className="saved-dot" />
          saved locally
        </div>
      </div>
    </div>
  )
}
