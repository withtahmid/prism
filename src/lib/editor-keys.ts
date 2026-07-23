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

const PREFIX_RE = /^(\s*)(?:([-*+])\s\[[ xX]\]\s|([-*+])\s|(\d+)([.)])\s|(>)\s?)(.*)$/

// Tab indents (2 spaces = the renderer's nesting unit); Enter continues list/quote prefixes
export function handleEditorKeyDown(e: KeyboardEvent<HTMLTextAreaElement>): void {
  const el = e.currentTarget

  if (e.key === 'Tab' && !e.shiftKey) {
    e.preventDefault()
    insertText(el, '  ')
    return
  }

  if (e.key !== 'Enter' || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return

  const pos = el.selectionStart
  const lineStart = el.value.lastIndexOf('\n', pos - 1) + 1
  const m = el.value.slice(lineStart, pos).match(PREFIX_RE)
  if (!m) return
  const [, indent, taskBullet, bullet, num, sep, quote, rest] = m

  if (!rest.trim()) {
    // Enter on an empty item at line end exits the list by clearing the prefix
    const lineEnd = el.value.indexOf('\n', pos)
    const atLineEnd = pos === (lineEnd === -1 ? el.value.length : lineEnd)
    if (atLineEnd && pos > lineStart) {
      e.preventDefault()
      deleteRange(el, lineStart, pos)
    }
    return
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
}
