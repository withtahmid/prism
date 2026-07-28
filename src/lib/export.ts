import { renderMarkdown } from './md-engine'
import type { Doc } from '../types'

export type DownloadKind = 'md' | 'html' | 'pdf-themed' | 'pdf-formal' | 'backup'

export interface ExportOptions {
  accent: string
  colorfulHeadings: boolean
  readingWidth: number
  fontStack: string
  // async hook run against the print document before the snapshot (e.g. diagram rendering)
  prepare?: (doc: Document) => Promise<void>
}

function safeFilename(title: string): string {
  const name = (title || 'Untitled')
    .replace(/[/\\:*?"<>|]/g, '-')
    .replace(/[.\s]+$/, '')
    .trim()
  return name || 'Untitled'
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

export function downloadMarkdown(doc: Doc): void {
  downloadBlob(new Blob([doc.content], { type: 'text/markdown;charset=utf-8' }), safeFilename(doc.title) + '.md')
}

// diagrams are injected as raw SVG; these rules live in the app stylesheet, so
// exported pages need their own copy
const MERMAID_CSS = `
.mermaid-svg { display: flex; justify-content: center; padding: 12px 0; }
.mermaid-svg svg { max-width: 100%; height: auto; }
`

// Dark theme, exactly as the preview renders it. Full-bleed pages.
function themedCss(readingWidth: number, fontStack: string): string {
  return `
@page { margin: 0; }
* { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
html, body { margin: 0; padding: 0; background: #0e1015; }
body { font-family: ${fontStack}; color: #c7cfe2; }
main { max-width: ${readingWidth}px; margin: 0 auto; padding: 15mm 12mm 18mm; }
pre, table, blockquote, img { break-inside: avoid; }
h1, h2, h3, h4, h5, h6 { break-after: avoid; }
${MERMAID_CSS}`
}

// Formal black-on-white document style: serif body, plain code, grayscale chrome.
// The engine bakes dark colors into inline styles, so this restyles them with !important.
function formalCss(): string {
  return `
@page { margin: 18mm 16mm; }
* {
  color: #1c1c1e !important;
  background: transparent !important;
  border-color: #c9c9c9 !important;
  box-shadow: none !important;
  font-family: Georgia, 'Times New Roman', serif !important;
}
html, body { margin: 0; padding: 0; background: #fff !important; }
main { max-width: 100%; }
p { font-size: 12pt !important; line-height: 1.65 !important; margin: 0 0 10pt !important; }
li { font-size: 12pt !important; line-height: 1.55 !important; }
h1 { font-size: 22pt !important; margin: 0 0 12pt !important; padding-bottom: 6pt !important; }
h2 { font-size: 16.5pt !important; margin: 16pt 0 8pt !important; padding-bottom: 4pt !important; }
h3 { font-size: 14pt !important; margin: 14pt 0 6pt !important; }
h4 { font-size: 12.5pt !important; }
h5 { font-size: 11.5pt !important; }
h6 { font-size: 11pt !important; }
code, pre, pre * { font-family: 'Courier New', Courier, monospace !important; }
code { background: #f2f2ef !important; border: 1pt solid #ddd !important; font-size: 10pt !important; }
pre { background: #f7f7f5 !important; font-size: 9.5pt !important; line-height: 1.5 !important; }
a { color: #1a3fa8 !important; text-decoration: underline !important; border-bottom: none !important; }
mark { background: #ececec !important; }
th { background: #f0f0ed !important; text-transform: none !important; letter-spacing: 0 !important; font-size: 11pt !important; }
td { font-size: 11pt !important; }
hr { background: #c9c9c9 !important; }
img { max-width: 100% !important; }
/* the blanket color rule above would print an unticked box as a tick */
[data-task-done] { border: 1pt solid #8a8a86 !important; border-radius: 2pt !important; }
[data-task-done='0'] { color: transparent !important; }
[data-task-done='1'] { color: #1c1c1e !important; font-weight: 700 !important; }
pre, table, blockquote, img { break-inside: avoid; }
h1, h2, h3, h4, h5, h6 { break-after: avoid; }
${MERMAID_CSS}`
}

const FONTS_LINK =
  '<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600;700&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;700&display=swap" rel="stylesheet">'

// A single .html file: same markup as the preview, styles inlined and diagrams
// baked in as SVG. Web fonts and remote images still load from the network when
// available, and fall back cleanly when they don't.
export async function exportHtml(doc: Doc, opts: ExportOptions): Promise<void> {
  const title = doc.title || 'Untitled'
  const body = renderMarkdown(doc.content, { accent: opts.accent, colorfulHeadings: opts.colorfulHeadings })
  const css =
    themedCss(opts.readingWidth, opts.fontStack) +
    `
main { padding: 44px 26px 90px; }
@media (max-width: 640px) { main { padding: 28px 18px 60px; } }
`
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(
    title,
  )}</title>${FONTS_LINK}<style>${css}</style></head><body><main>${body}</main></body></html>`

  const iframe = document.createElement('iframe')
  iframe.setAttribute('data-export-frame', 'html')
  iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden'
  document.body.appendChild(iframe)
  try {
    const idoc = iframe.contentDocument
    if (!idoc) return
    idoc.open()
    idoc.write(html)
    idoc.close()
    // Render any diagrams into the staged document before serializing. A diagram
    // that never settles must not swallow the export, so the wait is bounded and
    // whatever rendered by then is what gets saved.
    if (opts.prepare) {
      await Promise.race([
        opts.prepare(idoc).catch(() => undefined),
        new Promise((resolve) => setTimeout(resolve, 15_000)),
      ])
    }
    const out = '<!doctype html>\n' + idoc.documentElement.outerHTML
    downloadBlob(new Blob([out], { type: 'text/html;charset=utf-8' }), safeFilename(title) + '.html')
  } finally {
    iframe.remove()
  }
}

export function exportPdf(doc: Doc, style: 'themed' | 'formal', opts: ExportOptions): void {
  const title = doc.title || 'Untitled'
  // formal: neutral link color, no accent hash glyphs — a plain document
  const body =
    style === 'themed'
      ? renderMarkdown(doc.content, { accent: opts.accent, colorfulHeadings: opts.colorfulHeadings })
      : renderMarkdown(doc.content, { accent: '#1a3fa8', colorfulHeadings: false })
  const css = style === 'themed' ? themedCss(opts.readingWidth, opts.fontStack) : formalCss()
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>${
    style === 'themed' ? FONTS_LINK : ''
  }<style>${css}</style></head><body><main>${body}</main></body></html>`

  const iframe = document.createElement('iframe')
  iframe.setAttribute('data-print-frame', style)
  iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden'
  document.body.appendChild(iframe)
  const idoc = iframe.contentDocument
  const win = iframe.contentWindow
  if (!idoc || !win) {
    iframe.remove()
    return
  }
  idoc.open()
  idoc.write(html)
  idoc.close()

  const cleanup = () => setTimeout(() => iframe.remove(), 100)
  win.addEventListener('afterprint', cleanup)
  // safety net in case afterprint never fires
  setTimeout(() => iframe.remove(), 120_000)

  const fontsReady: Promise<unknown> = idoc.fonts ? idoc.fonts.ready : Promise.resolve()
  const prepared: Promise<unknown> = opts.prepare ? opts.prepare(idoc).catch(() => undefined) : Promise.resolve()
  Promise.all([fontsReady, prepared]).then(() =>
    // small delay lets layout/images settle before the print snapshot
    setTimeout(() => {
      win.focus()
      win.print()
    }, 150),
  )
}
