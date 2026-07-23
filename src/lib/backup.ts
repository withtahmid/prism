import type { AppState, Doc } from '../types'
import { sanitizeDocs } from './docs'

export interface BackupSettings {
  accent?: unknown
  colorfulHeadings?: unknown
  readingWidth?: unknown
  font?: unknown
}

export interface ParsedBackup {
  docs: Doc[]
  settings: BackupSettings
}

type BackupSource = Pick<AppState, 'docs' | 'accent' | 'colorfulHeadings' | 'readingWidth' | 'font'>

export function buildBackup(state: BackupSource): string {
  return JSON.stringify(
    {
      app: 'prism',
      version: 1,
      exportedAt: new Date().toISOString(),
      docs: state.docs,
      settings: {
        accent: state.accent,
        colorfulHeadings: state.colorfulHeadings,
        readingWidth: state.readingWidth,
        font: state.font,
      },
    },
    null,
    2,
  )
}

export function downloadBackup(state: BackupSource): void {
  const blob = new Blob([buildBackup(state)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `prism-backup-${new Date().toISOString().slice(0, 10)}.json`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

// returns null for anything that isn't a Prism backup — caller shows a friendly error
export function parseBackup(text: string): ParsedBackup | null {
  try {
    const o = JSON.parse(text) as Record<string, unknown> | null
    if (!o || o.app !== 'prism' || !Array.isArray(o.docs)) return null
    const settings = o.settings && typeof o.settings === 'object' ? (o.settings as BackupSettings) : {}
    return { docs: sanitizeDocs(o.docs), settings }
  } catch {
    return null
  }
}
