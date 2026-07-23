import type { Doc } from '../types'

export function uid(): string {
  return 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
}

export function sanitizeDocs(raw: unknown): Doc[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter((d): d is Record<string, unknown> => !!d && typeof d === 'object')
    .filter((d) => typeof d.id === 'string' && typeof d.content === 'string')
    .map((d) => ({
      id: d.id as string,
      title: typeof d.title === 'string' ? d.title : '',
      content: d.content as string,
      updated: typeof d.updated === 'number' ? d.updated : Date.now(),
    }))
}
