// Lazy mermaid loader — the library (and its chunk) is only fetched the first
// time a document actually contains a diagram, keeping the base bundle lean.
import type { Mermaid } from 'mermaid'

export type MermaidTheme = 'dark' | 'neutral'

let mod: Mermaid | null = null
let currentTheme: MermaidTheme | '' = ''
let counter = 0

async function load(): Promise<Mermaid> {
  if (!mod) mod = (await import('mermaid')).default
  return mod
}

function configure(m: Mermaid, theme: MermaidTheme): void {
  if (currentTheme === theme) return
  m.initialize({
    startOnLoad: false,
    securityLevel: 'strict',
    fontFamily: "'IBM Plex Sans', sans-serif",
    theme: theme === 'dark' ? 'dark' : 'neutral',
    ...(theme === 'dark'
      ? {
          themeVariables: {
            darkMode: true,
            background: '#0e1015',
            primaryColor: '#161b2a',
            primaryTextColor: '#c7cfe2',
            primaryBorderColor: '#2a3147',
            lineColor: '#5b6478',
            fontFamily: "'IBM Plex Sans', sans-serif",
          },
        }
      : {}),
  })
  currentTheme = theme
}

export async function renderMermaid(src: string, theme: MermaidTheme): Promise<string> {
  const m = await load()
  configure(m, theme)
  const { svg } = await m.render(`mmd-${++counter}`, src)
  return svg
}

// swap every placeholder in a document for its rendered SVG; failures keep the
// source placeholder and gain an inline error line instead of a blank hole
export async function renderMermaidIn(
  root: ParentNode,
  theme: MermaidTheme,
  cache?: Map<string, string>,
): Promise<void> {
  const nodes = Array.from(root.querySelectorAll<HTMLElement>('[data-mermaid]:not([data-mermaid-done])'))
  for (const node of nodes) {
    const src = node.getAttribute('data-mermaid') ?? ''
    if (!src.trim() || !node.isConnected) continue
    const key = `${theme}:${src}`
    try {
      let svg = cache?.get(key)
      if (!svg) {
        svg = await renderMermaid(src, theme)
        cache?.set(key, svg)
      }
      if (node.isConnected) {
        node.innerHTML = `<div class="mermaid-svg">${svg}</div>`
        node.setAttribute('data-mermaid-done', '1')
      }
    } catch (err) {
      if (node.isConnected && !node.querySelector('.mermaid-error')) {
        const div = node.ownerDocument.createElement('div')
        div.className = 'mermaid-error'
        div.style.cssText = 'margin-top:10px;font-size:12px;color:#f27c7c'
        div.textContent = `Diagram error: ${err instanceof Error ? err.message.split('\n')[0] : 'invalid syntax'}`
        node.appendChild(div)
        node.setAttribute('data-mermaid-done', '1')
      }
    }
  }
}
