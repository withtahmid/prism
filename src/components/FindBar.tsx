import { useEffect, useMemo, useRef, useState } from 'react'

interface Match {
  start: number
  end: number
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

// Literal (non-regex) search, but matched through a regex so every offset refers
// to the original text. Lowercasing the haystack instead would shift offsets for
// characters whose lowercase form has a different length (e.g. U+0130 'İ').
// Matches never overlap, so the count always equals what Replace All will change.
function findAll(content: string, query: string, caseSensitive: boolean): Match[] {
  if (!query) return []
  const re = new RegExp(escapeRegExp(query), caseSensitive ? 'g' : 'gi')
  const out: Match[] = []
  for (let m = re.exec(content); m; m = re.exec(content)) {
    out.push({ start: m.index, end: m.index + m[0].length })
    if (m[0].length === 0) re.lastIndex++
  }
  return out
}

interface FindBarProps {
  content: string
  initialQuery: string
  onNavigate: (start: number, end: number) => void
  onReplaceSpan: (start: number, end: number, text: string) => void
  onReplaceAll: (next: string) => void
  onClose: () => void
}

export function FindBar({ content, initialQuery, onNavigate, onReplaceSpan, onReplaceAll, onClose }: FindBarProps) {
  const [query, setQuery] = useState(initialQuery)
  const [replacement, setReplacement] = useState('')
  const [caseSensitive, setCaseSensitive] = useState(false)
  const [showReplace, setShowReplace] = useState(false)
  // the search position, in characters. Tracking an offset rather than a match
  // number keeps "current" meaningful after an edit shifts every match, and lets
  // a replacement that contains the query still advance past its own output.
  const [anchor, setAnchor] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  const matches = useMemo(() => findAll(content, query, caseSensitive), [content, query, caseSensitive])
  const current = useMemo(() => {
    if (!matches.length) return -1
    const i = matches.findIndex((m) => m.start >= anchor)
    return i === -1 ? 0 : i
  }, [matches, anchor])

  useEffect(() => {
    inputRef.current?.select()
  }, [])

  // reveal the current match, including after edits move it
  useEffect(() => {
    const m = matches[current]
    if (m) onNavigate(m.start, m.end)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matches, current])

  const retarget = (next: string) => {
    setQuery(next)
    setAnchor(0)
  }

  const step = (delta: number) => {
    if (!matches.length) return
    const from = current < 0 ? 0 : current
    const next = (from + delta + matches.length) % matches.length
    setAnchor(matches[next].start)
  }

  const replaceCurrent = () => {
    const m = matches[current]
    if (!m) return
    onReplaceSpan(m.start, m.end, replacement)
    // resume after the inserted text so a replacement containing the query
    // (a → aa) moves on instead of matching itself forever
    setAnchor(m.start + replacement.length)
  }

  const replaceAll = () => {
    if (!matches.length) return
    let out = ''
    let from = 0
    for (const m of matches) {
      out += content.slice(from, m.start) + replacement
      from = m.end
    }
    out += content.slice(from)
    onReplaceAll(out)
    setAnchor(0)
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      onClose()
    } else if (e.key === 'Enter') {
      e.preventDefault()
      step(e.shiftKey ? -1 : 1)
    }
  }

  return (
    <div className="findbar" role="search" aria-label="Find in document" onKeyDown={onKeyDown}>
      <div className="findbar-row">
        <button
          type="button"
          className={'find-toggle' + (showReplace ? ' open' : '')}
          onClick={() => setShowReplace((v) => !v)}
          aria-label={showReplace ? 'Hide replace' : 'Show replace'}
          aria-expanded={showReplace}
          title={showReplace ? 'Hide replace' : 'Show replace'}
        >
          <svg width="9" height="9" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.8">
            <path d={showReplace ? 'M2 3.5l3 3 3-3' : 'M3.5 2l3 3-3 3'} strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <input
          ref={inputRef}
          className="find-input"
          value={query}
          placeholder="Find in document"
          aria-label="Find in document"
          onChange={(e) => retarget(e.target.value)}
        />
        <span className={'find-count' + (query && !matches.length ? ' none' : '')} aria-live="polite">
          {query ? (matches.length ? `${current + 1}/${matches.length}` : 'none') : ''}
        </span>
        <button
          type="button"
          className={'find-btn find-case' + (caseSensitive ? ' active' : '')}
          onClick={() => {
            setCaseSensitive((v) => !v)
            setAnchor(0)
          }}
          aria-pressed={caseSensitive}
          title="Match case"
        >
          Aa
        </button>
        <button
          type="button"
          className="find-btn"
          onClick={() => step(-1)}
          disabled={!matches.length}
          aria-label="Previous match"
          title="Previous match (Shift+Enter)"
        >
          ↑
        </button>
        <button
          type="button"
          className="find-btn"
          onClick={() => step(1)}
          disabled={!matches.length}
          aria-label="Next match"
          title="Next match (Enter)"
        >
          ↓
        </button>
        <button type="button" className="find-btn" onClick={onClose} aria-label="Close find" title="Close (Esc)">
          ×
        </button>
      </div>
      {showReplace && (
        <div className="findbar-row">
          <span className="find-toggle-spacer" aria-hidden="true" />
          <input
            className="find-input"
            value={replacement}
            placeholder="Replace with"
            aria-label="Replace with"
            onChange={(e) => setReplacement(e.target.value)}
          />
          <button type="button" className="find-btn wide" onClick={replaceCurrent} disabled={!matches.length}>
            Replace
          </button>
          <button type="button" className="find-btn wide" onClick={replaceAll} disabled={!matches.length}>
            All
          </button>
        </div>
      )}
    </div>
  )
}
