// Toggling a task checkbox from the preview.
//
// The renderer stamps each checkbox with the source line its marker sits on
// (`data-task-line`), so there is no second parse to keep in step: whatever the
// engine decided was a task is exactly what can be toggled here.

// the first bracket pair on the line is the marker — anything before it is only
// indentation, blockquote markers and the list bullet
const MARKER_RE = /\[([ xX])\](?=\s|$)/

// flips the checkbox on `line`; returns null when that line holds no marker
// (a stale click against a document that changed underneath the preview)
export function toggleTaskAt(content: string, line: number): string | null {
  // the renderer numbers lines after normalizing line endings, so match that
  const lines = content.replace(/\r\n?/g, '\n').split('\n')
  if (!Number.isInteger(line) || line < 0 || line >= lines.length) return null
  const raw = lines[line]
  if (!MARKER_RE.test(raw)) return null
  lines[line] = raw.replace(MARKER_RE, (_m, mark: string) => (mark === ' ' ? '[x]' : '[ ]'))
  return lines.join('\n')
}
