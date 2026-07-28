// Document outline, read back out of the rendered HTML. The renderer stamps each
// heading with its anchor id and its source line, so scrolling the preview and
// moving the editor caret both use values the parser itself produced — there is
// no second pass over the markdown that could disagree with it.

export interface OutlineItem {
  level: number
  text: string
  id: string
  // line in the source document, or -1 if the renderer didn't stamp one
  line: number
}

const HEADING_RE = /<h([1-6]) id="([^"]*)"([^>]*)>([\s\S]*?)<\/h\1>/g
// the colorful-heading glyph is decoration, and dropping it by attribute avoids
// eating a literal leading "#" from the heading's own text
const GLYPH_RE = /<span [^>]*data-h-glyph[^>]*>[\s\S]*?<\/span>/g

export function parseOutline(html: string): OutlineItem[] {
  const out: OutlineItem[] = []
  HEADING_RE.lastIndex = 0
  for (let m = HEADING_RE.exec(html); m; m = HEADING_RE.exec(html)) {
    const text = decode(m[4].replace(GLYPH_RE, '').replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim()
    if (!text) continue
    const line = m[3].match(/ data-line="(\d+)"/)
    out.push({ level: Number(m[1]), text, id: m[2], line: line ? Number(line[1]) : -1 })
  }
  return out
}

function decode(s: string): string {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
}
