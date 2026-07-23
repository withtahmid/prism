import { useEffect, useMemo, useRef, useState } from 'react'
import type { Doc } from '../types'

interface Snippet {
  before: string
  match: string
  after: string
}

interface Hit {
  doc: Doc
  snippet: Snippet | null
}

const squash = (s: string) => s.replace(/\s+/g, ' ')

function findHits(docs: Doc[], query: string): Hit[] {
  const q = query.trim().toLowerCase()
  if (!q) return docs.slice(0, 20).map((doc) => ({ doc, snippet: null }))
  const titleHits: Hit[] = []
  const contentHits: Hit[] = []
  for (const doc of docs) {
    const ti = (doc.title || 'Untitled').toLowerCase().indexOf(q)
    const ci = doc.content.toLowerCase().indexOf(q)
    if (ti < 0 && ci < 0) continue
    let snippet: Snippet | null = null
    if (ci >= 0) {
      const start = Math.max(0, ci - 32)
      const end = Math.min(doc.content.length, ci + q.length + 56)
      snippet = {
        before: (start > 0 ? '…' : '') + squash(doc.content.slice(start, ci)),
        match: squash(doc.content.slice(ci, ci + q.length)),
        after: squash(doc.content.slice(ci + q.length, end)) + (end < doc.content.length ? '…' : ''),
      }
    }
    ;(ti >= 0 ? titleHits : contentHits).push({ doc, snippet })
  }
  return [...titleHits, ...contentHits].slice(0, 20)
}

interface SearchPaletteProps {
  docs: Doc[]
  onSelect: (id: string) => void
  onClose: () => void
}

export function SearchPalette({ docs, onSelect, onClose }: SearchPaletteProps) {
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const hits = useMemo(() => findHits(docs, query), [docs, query])

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  useEffect(() => {
    setSelected(0)
  }, [query])

  const pick = (i: number) => {
    const hit = hits[i]
    if (hit) {
      onSelect(hit.doc.id)
      onClose()
    }
  }

  return (
    <div className="modal-overlay palette-overlay" onClick={onClose}>
      <div
        className="palette"
        role="dialog"
        aria-modal="true"
        aria-label="Search documents"
        onClick={(e) => e.stopPropagation()}
      >
        <input
          ref={inputRef}
          className="palette-input"
          value={query}
          placeholder="Search documents…"
          aria-label="Search documents"
          role="combobox"
          aria-expanded="true"
          aria-controls="palette-results"
          aria-activedescendant={hits[selected] ? `palette-opt-${hits[selected].doc.id}` : undefined}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') onClose()
            else if (e.key === 'ArrowDown') {
              e.preventDefault()
              setSelected((s) => Math.min(hits.length - 1, s + 1))
            } else if (e.key === 'ArrowUp') {
              e.preventDefault()
              setSelected((s) => Math.max(0, s - 1))
            } else if (e.key === 'Enter') {
              e.preventDefault()
              pick(selected)
            }
          }}
        />
        <div className="palette-results" id="palette-results" role="listbox" aria-label="Results">
          {hits.length === 0 && <div className="palette-empty">No results for “{query}”</div>}
          {hits.map((h, i) => (
            <div
              key={h.doc.id}
              id={`palette-opt-${h.doc.id}`}
              role="option"
              aria-selected={i === selected}
              className={'palette-item' + (i === selected ? ' selected' : '')}
              onPointerEnter={() => setSelected(i)}
              onClick={() => pick(i)}
            >
              <div className="palette-item-title">{h.doc.title || 'Untitled'}</div>
              {h.snippet && (
                <div className="palette-item-snippet">
                  {h.snippet.before}
                  <span className="palette-match">{h.snippet.match}</span>
                  {h.snippet.after}
                </div>
              )}
            </div>
          ))}
        </div>
        <div className="palette-hint">
          <span>↑↓ navigate</span>
          <span>↵ open</span>
          <span>esc close</span>
        </div>
      </div>
    </div>
  )
}
