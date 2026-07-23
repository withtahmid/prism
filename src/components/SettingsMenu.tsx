import { useEffect, useRef, useState } from 'react'
import { FONTS } from '../lib/fonts'

export interface Settings {
  accent: string
  colorfulHeadings: boolean
  readingWidth: number
  font: string
}

// derived from Notion's dark-mode text palette, brightened so every hue
// carries the same punch as the red; all ≥6.5:1 WCAG contrast on #0e1015
const ACCENTS = [
  { c: '#FF7369', name: 'Notion Red' },
  { c: '#5FB0E3', name: 'Azure' },
  { c: '#57C2AE', name: 'Jade' },
  { c: '#FFA344', name: 'Marigold' },
  { c: '#AC85E8', name: 'Iris' },
  { c: '#ED74B5', name: 'Orchid' },
]

interface SettingsMenuProps {
  settings: Settings
  onChange: (patch: Partial<Settings>) => void
}

export function SettingsMenu({ settings, onChange }: SettingsMenuProps) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div className="download-wrap" ref={ref}>
      <button
        type="button"
        className={'icon-btn' + (open ? ' open' : '')}
        onClick={() => setOpen((o) => !o)}
        title="Settings"
        aria-label="Settings"
        aria-expanded={open}
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <circle cx="12" cy="12" r="3.2" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </svg>
      </button>
      {open && (
        <div className="settings-menu" role="group" aria-label="Appearance settings">
          <div className="settings-section">
            <div className="download-menu-title">Color</div>
            <div className="swatch-row" role="radiogroup" aria-label="Accent color">
              {ACCENTS.map((a) => (
                <button
                  key={a.c}
                  type="button"
                  className={'swatch' + (settings.accent === a.c ? ' active' : '')}
                  style={{ background: a.c }}
                  title={a.name}
                  aria-label={a.name}
                  role="radio"
                  aria-checked={settings.accent === a.c}
                  onClick={() => onChange({ accent: a.c })}
                />
              ))}
            </div>
            <label className="settings-row">
              Colorful headings
              <input
                type="checkbox"
                checked={settings.colorfulHeadings}
                onChange={(e) => onChange({ colorfulHeadings: e.target.checked })}
              />
            </label>
          </div>
          <div className="settings-section">
            <div className="download-menu-title">Typography</div>
            <div className="font-list" role="radiogroup" aria-label="Reading font">
              {FONTS.map((f) => (
                <button
                  key={f.key}
                  type="button"
                  className={'font-option' + (settings.font === f.key ? ' active' : '')}
                  style={{ fontFamily: f.stack }}
                  role="radio"
                  aria-checked={settings.font === f.key}
                  onClick={() => onChange({ font: f.key })}
                >
                  {f.name}
                  {settings.font === f.key && <span className="font-check">✓</span>}
                </button>
              ))}
            </div>
          </div>
          <div className="settings-section">
            <div className="download-menu-title">Layout</div>
            <div className="settings-row">
              Reading width
              <span className="settings-range">
                <input
                  type="range"
                  min={560}
                  max={1040}
                  step={20}
                  value={settings.readingWidth}
                  onChange={(e) => onChange({ readingWidth: Number(e.target.value) })}
                  aria-label="Reading width"
                />
                <span className="settings-value">{settings.readingWidth}px</span>
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
