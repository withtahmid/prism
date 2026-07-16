export interface FontOption {
  key: string
  name: string
  stack: string
}

export const FONTS: FontOption[] = [
  { key: 'plex', name: 'IBM Plex Sans', stack: "'IBM Plex Sans', sans-serif" },
  { key: 'inter', name: 'Inter', stack: "'Inter', sans-serif" },
  { key: 'system', name: 'System UI', stack: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif" },
  { key: 'georgia', name: 'Georgia', stack: "Georgia, 'Times New Roman', serif" },
  { key: 'mono', name: 'JetBrains Mono', stack: "'JetBrains Mono', ui-monospace, monospace" },
]

export const DEFAULT_FONT = 'plex'

export function fontStack(key: string): string {
  return (FONTS.find((f) => f.key === key) ?? FONTS[0]).stack
}

export function isFontKey(key: unknown): key is string {
  return typeof key === 'string' && FONTS.some((f) => f.key === key)
}
