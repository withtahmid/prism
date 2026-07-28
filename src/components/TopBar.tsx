import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Mode } from '../types'
import type { DownloadKind } from '../lib/export'
import { SettingsMenu, type Settings } from './SettingsMenu'
import { PrismLogo } from './PrismLogo'

const MODE_ICON_PROPS = {
  width: 13,
  height: 13,
  viewBox: '0 0 16 16',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.5,
} as const

const MODES: Array<{ id: Mode; label: string; icon: ReactNode }> = [
  {
    id: 'write',
    label: 'Write',
    icon: (
      <svg {...MODE_ICON_PROPS}>
        <path d="M11.5 2.5a1.7 1.7 0 0 1 2.4 2.4L5.6 13.2 2 14l.8-3.6 8.7-7.9z" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    id: 'split',
    label: 'Split',
    icon: (
      <svg {...MODE_ICON_PROPS}>
        <rect x="1.5" y="2.5" width="13" height="11" rx="2" />
        <line x1="8" y1="2.5" x2="8" y2="13.5" />
      </svg>
    ),
  },
  {
    id: 'read',
    label: 'Read',
    icon: (
      <svg {...MODE_ICON_PROPS}>
        <path
          d="M8 4C6.6 2.9 4.6 2.5 2 2.5v10.5c2.6 0 4.6.4 6 1.5 1.4-1.1 3.4-1.5 6-1.5V2.5c-2.6 0-4.6.4-6 1.5z"
          strokeLinejoin="round"
        />
        <path d="M8 4v10.5" />
      </svg>
    ),
  },
]

function MagnifierIcon({ plus }: { plus: boolean }) {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
      <circle cx="7" cy="7" r="4.6" />
      <path d="M10.6 10.6 L14 14" strokeLinecap="round" />
      <path d="M4.9 7h4.2" strokeLinecap="round" />
      {plus && <path d="M7 4.9v4.2" strokeLinecap="round" />}
    </svg>
  )
}

const DOC_LINES = (colors: string[]) => (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
    <rect x="1" y="2" width="12" height="2" rx="1" fill={colors[0]} />
    <rect x="1" y="6" width="8.5" height="2" rx="1" fill={colors[1]} />
    <rect x="1" y="10" width="10.5" height="2" rx="1" fill={colors[2]} />
  </svg>
)

const DOWNLOADS: Array<{ kind: DownloadKind; label: string; hint: string; icon: ReactNode; tile: string }> = [
  { kind: 'md', label: 'Markdown (.md)', hint: 'raw source file', icon: 'MD', tile: 'icon-md' },
  {
    kind: 'html',
    label: 'Web page (.html)',
    hint: 'single styled file, diagrams included',
    icon: (
      <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
        <path d="M6 5.5 3.5 8 6 10.5M10 5.5 12.5 8 10 10.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
    tile: 'icon-html',
  },
  {
    kind: 'pdf-themed',
    label: 'PDF — as shown',
    hint: 'dark, exactly like the preview',
    icon: DOC_LINES(['#FF7369', '#5FB0E3', '#3a4560']),
    tile: 'icon-pdf-dark',
  },
  {
    kind: 'pdf-formal',
    label: 'PDF — formal',
    hint: 'clean black-on-white document',
    icon: DOC_LINES(['#1c1c1e', '#8a8a86', '#8a8a86']),
    tile: 'icon-pdf-light',
  },
  {
    kind: 'backup',
    label: 'Back up workspace',
    hint: 'all documents + settings (.json)',
    icon: (
      <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
        <rect x="1.5" y="2.5" width="13" height="3.5" rx="1" />
        <path d="M3 6v6.5A1.5 1.5 0 0 0 4.5 14h7a1.5 1.5 0 0 0 1.5-1.5V6" />
        <path d="M6.5 9h3" strokeLinecap="round" />
      </svg>
    ),
    tile: 'icon-md',
  },
]

// average adult silent-reading speed for prose
const WORDS_PER_MINUTE = 200

interface TopBarProps {
  title: string
  wordCount: number
  mode: Mode
  sidebarOpen: boolean
  outlineOpen: boolean
  zoom: number
  settings: Settings
  onTitleChange: (title: string) => void
  onModeChange: (mode: Mode) => void
  onToggleSidebar: () => void
  onToggleOutline: () => void
  onDownload: (kind: DownloadKind) => void
  onZoomBy: (delta: number) => void
  onZoomReset: () => void
  onSettingsChange: (patch: Partial<Settings>) => void
}

export function TopBar({
  title,
  wordCount,
  mode,
  sidebarOpen,
  outlineOpen,
  zoom,
  settings,
  onTitleChange,
  onModeChange,
  onToggleSidebar,
  onToggleOutline,
  onDownload,
  onZoomBy,
  onZoomReset,
  onSettingsChange,
}: TopBarProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!menuOpen) return
    const onDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [menuOpen])

  return (
    <div className="topbar">
      <button
        type="button"
        className="sidebar-toggle"
        onClick={onToggleSidebar}
        title={sidebarOpen ? 'Hide sidebar (Ctrl+B)' : 'Show sidebar (Ctrl+B)'}
        aria-label={sidebarOpen ? 'Hide sidebar' : 'Show sidebar'}
      >
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3">
          <rect x="1.5" y="2.5" width="13" height="11" rx="2" />
          <line x1="6" y1="2.5" x2="6" y2="13.5" />
        </svg>
      </button>
      <span className="topbar-brand" title="Prism">
        <PrismLogo size={24} />
        <span className="topbar-brand-name">Prism</span>
      </span>
      <input
        className="title-input"
        value={title}
        onChange={(e) => onTitleChange(e.target.value)}
        placeholder="Untitled"
      />
      <div className="word-count" title={`${wordCount} ${wordCount === 1 ? 'word' : 'words'}`}>
        {wordCount} {wordCount === 1 ? 'word' : 'words'}
        {wordCount > 0 && (
          <span className="read-time"> · {Math.max(1, Math.round(wordCount / WORDS_PER_MINUTE))} min read</span>
        )}
      </div>
      <span className="topbar-divider" aria-hidden="true" />
      <button
        type="button"
        className={'icon-btn outline-toggle' + (outlineOpen ? ' open' : '')}
        onClick={onToggleOutline}
        title={outlineOpen ? 'Hide outline (Ctrl+Shift+O)' : 'Show outline (Ctrl+Shift+O)'}
        aria-label={outlineOpen ? 'Hide outline' : 'Show outline'}
        aria-pressed={outlineOpen}
      >
        <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
          <path d="M2.5 4h4M2.5 8h7M2.5 12h5" strokeLinecap="round" />
          <circle cx="12.4" cy="4" r="0.9" fill="currentColor" stroke="none" />
          <circle cx="12.4" cy="12" r="0.9" fill="currentColor" stroke="none" />
        </svg>
      </button>
      <span className="topbar-divider" aria-hidden="true" />
      <div className="mode-toggle">
        {MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            className={'mode-btn' + (mode === m.id ? ' active' : '')}
            onClick={() => onModeChange(m.id)}
            title={m.label}
            aria-label={m.label}
          >
            {m.icon}
            <span className="mode-label">{m.label}</span>
          </button>
        ))}
      </div>
      <div className="zoom-control">
        <button
          type="button"
          className="zoom-btn"
          onClick={() => onZoomBy(-0.1)}
          disabled={zoom <= 0.5}
          title="Zoom out (Ctrl+-)"
          aria-label="Zoom out"
        >
          <MagnifierIcon plus={false} />
        </button>
        <button
          type="button"
          className="zoom-value"
          onClick={onZoomReset}
          title="Reset zoom (Ctrl+0)"
          aria-label="Reset zoom"
        >
          {Math.round(zoom * 100)}%
        </button>
        <button
          type="button"
          className="zoom-btn"
          onClick={() => onZoomBy(0.1)}
          disabled={zoom >= 2}
          title="Zoom in (Ctrl+=)"
          aria-label="Zoom in"
        >
          <MagnifierIcon plus={true} />
        </button>
      </div>
      <span className="topbar-divider" aria-hidden="true" />
      <div className="download-wrap" ref={menuRef}>
        <button
          type="button"
          className={'download-btn' + (menuOpen ? ' open' : '')}
          onClick={() => setMenuOpen((o) => !o)}
          aria-label="Download"
          aria-expanded={menuOpen}
        >
          <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6">
            <path d="M8 2v8M4.6 6.8L8 10.2 11.4 6.8" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M2.5 11.5v1a1.5 1.5 0 0 0 1.5 1.5h8a1.5 1.5 0 0 0 1.5-1.5v-1" strokeLinecap="round" />
          </svg>
          <span className="download-label">Download</span>
          <svg className="chevron" width="9" height="9" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.6">
            <path d="M2 3.5l3 3 3-3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        {menuOpen && (
          <div className="download-menu" role="menu">
            <div className="download-menu-title">Export document</div>
            {DOWNLOADS.map((d) => (
              <button
                key={d.kind}
                type="button"
                className="download-item"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false)
                  onDownload(d.kind)
                }}
              >
                <span className={'download-icon ' + d.tile}>{d.icon}</span>
                <span>
                  <span className="download-item-label">{d.label}</span>
                  <span className="download-item-hint">{d.hint}</span>
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
      <SettingsMenu settings={settings} onChange={onSettingsChange} />
    </div>
  )
}
