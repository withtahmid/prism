import { useRef, useState } from 'react'
import type { Doc } from '../types'
import { GUIDE_ID } from '../lib/sample'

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
  onDuplicate: (id: string) => void
  onNew: () => void
  onImport: (files: FileList) => void
  onSearch: () => void
  onRename: (id: string, title: string) => void
  onReorder: (id: string, toIndex: number) => void
  saveFailed: boolean
}

export function Sidebar({
  docs,
  activeId,
  open,
  onSelect,
  onDelete,
  onDuplicate,
  onNew,
  onImport,
  onSearch,
  onRename,
  onReorder,
  saveFailed,
}: SidebarProps) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [dropIndex, setDropIndex] = useState<number | null>(null)
  const [announce, setAnnounce] = useState('')

  const userDocs = docs.filter((d) => d.id !== GUIDE_ID)
  const userIndexOf = (id: string) => userDocs.findIndex((d) => d.id === id)

  const commitRename = (id: string) => {
    onRename(id, draft.trim())
    setEditingId(null)
  }

  const move = (d: Doc, delta: number) => {
    const from = userIndexOf(d.id)
    const to = from + delta
    if (to < 0 || to >= userDocs.length) return
    onReorder(d.id, to)
    setAnnounce(`${d.title || 'Untitled'} moved to position ${to + 1} of ${userDocs.length}`)
  }

  let n = 0
  return (
    <div className={'sidebar' + (open ? '' : ' closed')}>
      <div className="sidebar-inner">
        <button type="button" className="new-doc new-doc-primary" onClick={onNew}>
          <span className="new-doc-plus">+</span> New document
        </button>
        <button type="button" className="new-doc sidebar-search" onClick={onSearch}>
          <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
            <circle cx="7" cy="7" r="4.6" />
            <path d="M10.6 10.6 L14 14" strokeLinecap="round" />
          </svg>
          Search
          <kbd className="sidebar-kbd">Ctrl K</kbd>
        </button>
        <div className="sidebar-section">
          Documents
          <span className="sidebar-count">{docs.length}</span>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept=".md,.markdown,.mdown,.txt,.json,text/markdown,text/plain,application/json"
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files?.length) onImport(e.target.files)
            e.target.value = ''
          }}
        />
        <div className="doc-list">
          {docs.map((d) => {
            const isGuide = d.id === GUIDE_ID
            const index = isGuide ? 0 : ++n
            const uIdx = isGuide ? -1 : index - 1
            return (
              <div
                key={d.id}
                className={
                  'doc-item' +
                  (d.id === activeId ? ' active' : '') +
                  (dropIndex !== null && dropIndex === uIdx ? ' drop-before' : '')
                }
                role="button"
                tabIndex={0}
                aria-current={d.id === activeId ? 'true' : undefined}
                draggable={!isGuide && editingId !== d.id}
                onDragStart={(e) => {
                  if (isGuide) return
                  e.dataTransfer.setData('text/prism-doc', d.id)
                  e.dataTransfer.effectAllowed = 'move'
                }}
                onDragOver={(e) => {
                  if (!e.dataTransfer.types.includes('text/prism-doc')) return
                  e.preventDefault()
                  e.dataTransfer.dropEffect = 'move'
                  setDropIndex(isGuide ? userDocs.length - 1 : uIdx)
                }}
                onDragLeave={() => setDropIndex(null)}
                onDragEnd={() => setDropIndex(null)}
                onDrop={(e) => {
                  if (!e.dataTransfer.types.includes('text/prism-doc')) return
                  e.preventDefault()
                  e.stopPropagation()
                  const id = e.dataTransfer.getData('text/prism-doc')
                  onReorder(id, isGuide ? userDocs.length - 1 : uIdx)
                  setDropIndex(null)
                }}
                onClick={() => onSelect(d.id)}
                onKeyDown={(e) => {
                  if (editingId === d.id) return
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    onSelect(d.id)
                  } else if (!isGuide && e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
                    e.preventDefault()
                    move(d, e.key === 'ArrowUp' ? -1 : 1)
                  }
                }}
              >
                <div className="doc-row">
                  <span className="doc-index" title={isGuide ? 'Built-in handbook — always here' : undefined}>
                    {isGuide ? (
                      <svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8">
                        <path
                          d="M8 4C6.6 2.9 4.6 2.5 2 2.5v10.5c2.6 0 4.6.4 6 1.5 1.4-1.1 3.4-1.5 6-1.5V2.5c-2.6 0-4.6.4-6 1.5z"
                          strokeLinejoin="round"
                        />
                        <path d="M8 4v10.5" />
                      </svg>
                    ) : (
                      String(index).padStart(2, '0')
                    )}
                  </span>
                  {editingId === d.id ? (
                    <input
                      className="doc-rename"
                      value={draft}
                      autoFocus
                      aria-label="Rename document"
                      onChange={(e) => setDraft(e.target.value)}
                      onClick={(e) => e.stopPropagation()}
                      onBlur={() => commitRename(d.id)}
                      onKeyDown={(e) => {
                        e.stopPropagation()
                        if (e.key === 'Enter') commitRename(d.id)
                        else if (e.key === 'Escape') setEditingId(null)
                      }}
                    />
                  ) : (
                    <span
                      className="doc-title"
                      title={isGuide ? undefined : 'Double-click to rename'}
                      onDoubleClick={(e) => {
                        if (isGuide) return
                        e.stopPropagation()
                        setEditingId(d.id)
                        setDraft(d.title)
                      }}
                    >
                      {d.title || 'Untitled'}
                    </span>
                  )}
                  <button
                    type="button"
                    className="doc-action doc-dup"
                    title={isGuide ? 'Make an editable copy' : 'Duplicate document'}
                    aria-label={`Duplicate ${d.title || 'Untitled'}`}
                    onClick={(e) => {
                      e.stopPropagation()
                      onDuplicate(d.id)
                    }}
                  >
                    <svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
                      <rect x="5.5" y="5.5" width="8" height="8" rx="1.5" />
                      <path d="M10.5 5.5v-1a1.5 1.5 0 0 0-1.5-1.5H4a1.5 1.5 0 0 0-1.5 1.5v5A1.5 1.5 0 0 0 4 11h1.5" />
                    </svg>
                  </button>
                  {!isGuide && (
                    <button
                      type="button"
                      className="doc-action doc-delete"
                      title="Delete document"
                      aria-label={`Delete ${d.title || 'Untitled'}`}
                      onClick={(e) => {
                        e.stopPropagation()
                        onDelete(d.id)
                      }}
                    >
                      ×
                    </button>
                  )}
                </div>
                <div className="doc-meta">{formatUpdated(d.updated)}</div>
              </div>
            )
          })}
        </div>
        <div className="sr-only" aria-live="polite">
          {announce}
        </div>
        <button type="button" className="new-doc open-file" onClick={() => fileRef.current?.click()}>
          <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M8 10.5V2.5M4.8 5.7 8 2.5l3.2 3.2" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M2.5 10.5v1.5A1.5 1.5 0 0 0 4 13.5h8a1.5 1.5 0 0 0 1.5-1.5v-1.5" strokeLinecap="round" />
          </svg>
          Open .md / backup
        </button>
        <div
          className={'sidebar-footer' + (saveFailed ? ' save-failed' : '')}
          title={
            saveFailed
              ? 'This browser refused to store your changes (storage may be full). Recent edits live in memory only — back up your workspace now to avoid losing them.'
              : undefined
          }
        >
          <span className="saved-dot" />
          {saveFailed ? 'not saved — storage full' : 'saved locally'}
        </div>
      </div>
    </div>
  )
}
