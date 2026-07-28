import { useEffect, useRef } from 'react'
import type { OutlineItem } from '../lib/outline'

interface OutlineProps {
  items: OutlineItem[]
  activeId: string | null
  onJump: (item: OutlineItem) => void
  onClose: () => void
}

export function Outline({ items, activeId, onJump, onClose }: OutlineProps) {
  // headings deeper than the document's own top level shouldn't all hug the edge
  const minLevel = items.length ? Math.min(...items.map((i) => i.level)) : 1
  const listRef = useRef<HTMLElement>(null)

  // a long outline scrolls itself so the highlighted entry stays in sight
  useEffect(() => {
    if (!activeId) return
    listRef.current?.querySelector('.outline-item.active')?.scrollIntoView({ block: 'nearest' })
  }, [activeId])

  return (
    <aside className="outline" aria-label="Document outline">
      <div className="outline-head">
        <span className="outline-title">Outline</span>
        <span className="outline-count">{items.length}</span>
        <button type="button" className="outline-close" onClick={onClose} aria-label="Hide outline" title="Hide outline">
          ×
        </button>
      </div>
      {items.length ? (
        <nav className="outline-list" ref={listRef}>
          {items.map((item, i) => (
            <button
              key={`${item.id}-${i}`}
              type="button"
              className={'outline-item' + (item.id && item.id === activeId ? ' active' : '')}
              style={{ paddingLeft: 12 + Math.min(4, item.level - minLevel) * 13 }}
              title={item.text}
              onClick={() => onJump(item)}
            >
              <span className="outline-level">H{item.level}</span>
              <span className="outline-text">{item.text}</span>
            </button>
          ))}
        </nav>
      ) : (
        <div className="outline-empty">No headings yet. Start a line with # to add one.</div>
      )}
    </aside>
  )
}
