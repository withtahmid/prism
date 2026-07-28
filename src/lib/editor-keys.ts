import type { KeyboardEvent } from 'react'

// execCommand keeps the native undo stack; fall back where unsupported
function insertText(el: HTMLTextAreaElement, text: string): void {
  if (!document.execCommand('insertText', false, text)) {
    el.setRangeText(text, el.selectionStart, el.selectionEnd, 'end')
    el.dispatchEvent(new Event('input', { bubbles: true }))
  }
}

function deleteRange(el: HTMLTextAreaElement, start: number, end: number): void {
  el.setSelectionRange(start, end)
  if (!document.execCommand('delete')) {
    el.setRangeText('', start, end, 'end')
    el.dispatchEvent(new Event('input', { bubbles: true }))
  }
}

// replaces [start,end) with text, then restores a selection over the result
function replaceRange(el: HTMLTextAreaElement, start: number, end: number, text: string, selStart: number, selEnd: number): void {
  el.setSelectionRange(start, end)
  insertText(el, text)
  el.setSelectionRange(selStart, selEnd)
}

const INDENT = '  '
const PREFIX_RE = /^(\s*)(?:([-*+])\s\[[ xX]\]\s|([-*+])\s|(\d+)([.)])\s|(>)\s?)(.*)$/

// start of the line containing `pos`
function lineStartAt(value: string, pos: number): number {
  return value.lastIndexOf('\n', pos - 1) + 1
}

// end of the line containing `pos` (exclusive of the newline)
function lineEndAt(value: string, pos: number): number {
  const nl = value.indexOf('\n', pos)
  return nl === -1 ? value.length : nl
}

// Tab / Shift+Tab over a multi-line selection shifts every touched line
function indentBlock(el: HTMLTextAreaElement, outdent: boolean): void {
  const { value, selectionStart, selectionEnd } = el
  const start = lineStartAt(value, selectionStart)
  const end = lineEndAt(value, selectionEnd)
  const lines = value.slice(start, end).split('\n')
  let firstDelta = 0
  let total = 0
  const next = lines.map((l, i) => {
    if (outdent) {
      const m = l.match(/^[ \t]{1,2}/)
      const cut = m ? m[0].length : 0
      if (i === 0) firstDelta = -cut
      total -= cut
      return l.slice(cut)
    }
    if (i === 0) firstDelta = INDENT.length
    total += INDENT.length
    return INDENT + l
  })
  if (total === 0) return
  const selStart = Math.max(start, selectionStart + firstDelta)
  replaceRange(el, start, end, next.join('\n'), selStart, selectionEnd + total)
}

// Shift+Tab with a caret (no selection) removes up to two spaces of indentation
function outdentLine(el: HTMLTextAreaElement): void {
  const { value, selectionStart } = el
  const start = lineStartAt(value, selectionStart)
  const m = value.slice(start).match(/^[ \t]{1,2}/)
  if (!m) return
  const cut = m[0].length
  deleteRange(el, start, start + cut)
  const caret = Math.max(start, selectionStart - cut)
  el.setSelectionRange(caret, caret)
}

// Wraps the selection in a marker, or unwraps it when already wrapped. With no
// selection the markers are inserted and the caret lands between them.
function toggleWrap(el: HTMLTextAreaElement, marker: string): void {
  const { value, selectionStart, selectionEnd } = el
  const sel = value.slice(selectionStart, selectionEnd)
  const len = marker.length

  if (sel.length >= 2 * len && sel.startsWith(marker) && sel.endsWith(marker)) {
    const inner = sel.slice(len, -len)
    replaceRange(el, selectionStart, selectionEnd, inner, selectionStart, selectionStart + inner.length)
    return
  }
  // markers just outside the selection — unwrap those instead of nesting
  if (value.slice(selectionStart - len, selectionStart) === marker && value.slice(selectionEnd, selectionEnd + len) === marker) {
    replaceRange(el, selectionStart - len, selectionEnd + len, sel, selectionStart - len, selectionStart - len + sel.length)
    return
  }
  replaceRange(el, selectionStart, selectionEnd, marker + sel + marker, selectionStart + len, selectionStart + len + sel.length)
}

const WRAP_KEYS: Record<string, string> = { b: '**', i: '*', e: '`' }

// Tab/Shift+Tab indent, Enter continues list/quote prefixes, Ctrl+B/I/E wrap the
// selection. Returns true when the key was consumed, so the caller can stop the
// event from reaching the window-level shortcuts (Ctrl+B also toggles the sidebar).
export function handleEditorKeyDown(e: KeyboardEvent<HTMLTextAreaElement>): boolean {
  const el = e.currentTarget

  if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey) {
    const marker = WRAP_KEYS[e.key.toLowerCase()]
    // Ctrl+B with no selection stays the sidebar toggle it has always been
    if (marker && !(marker === '**' && el.selectionStart === el.selectionEnd)) {
      e.preventDefault()
      toggleWrap(el, marker)
      return true
    }
  }

  if (e.key === 'Tab' && !e.ctrlKey && !e.metaKey && !e.altKey) {
    e.preventDefault()
    const multiline = el.value.slice(el.selectionStart, el.selectionEnd).includes('\n')
    if (multiline) indentBlock(el, e.shiftKey)
    else if (e.shiftKey) outdentLine(el)
    else insertText(el, INDENT)
    return true
  }

  if (e.key !== 'Enter' || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return false

  const pos = el.selectionStart
  const lineStart = lineStartAt(el.value, pos)
  const m = el.value.slice(lineStart, pos).match(PREFIX_RE)
  if (!m) return false
  const [, indent, taskBullet, bullet, num, sep, quote, rest] = m

  if (!rest.trim()) {
    // Enter on an empty item at line end exits the list by clearing the prefix
    const atLineEnd = pos === lineEndAt(el.value, pos)
    if (atLineEnd && pos > lineStart) {
      e.preventDefault()
      deleteRange(el, lineStart, pos)
      return true
    }
    return false
  }

  e.preventDefault()
  const prefix = taskBullet
    ? `${indent}${taskBullet} [ ] `
    : bullet
      ? `${indent}${bullet} `
      : num
        ? `${indent}${Number(num) + 1}${sep} `
        : `${indent}${quote} `
  insertText(el, '\n' + prefix)
  return true
}
