// Vertical offset of a character position inside a textarea, measured with a
// mirror element that copies the textarea's typography and width. Needed because
// scrolling to a selection is only automatic when the textarea has focus, and the
// find bar deliberately keeps focus in its own input.
const COPIED = [
  'fontFamily',
  'fontSize',
  'fontWeight',
  'fontStyle',
  'letterSpacing',
  'lineHeight',
  'textTransform',
  'wordSpacing',
  'tabSize',
  'textIndent',
  'paddingTop',
  'paddingRight',
  'paddingBottom',
  'paddingLeft',
  'borderTopWidth',
  'borderRightWidth',
  'borderBottomWidth',
  'borderLeftWidth',
] as const

export function caretTop(ta: HTMLTextAreaElement, offset: number): number {
  const cs = getComputedStyle(ta)
  const mirror = document.createElement('div')
  for (const prop of COPIED) mirror.style[prop] = cs[prop]
  mirror.style.position = 'absolute'
  mirror.style.top = '0'
  mirror.style.left = '-9999px'
  mirror.style.visibility = 'hidden'
  mirror.style.width = ta.clientWidth + 'px'
  mirror.style.boxSizing = 'border-box'
  mirror.style.whiteSpace = 'pre-wrap'
  mirror.style.overflowWrap = cs.overflowWrap || 'break-word'
  mirror.textContent = ta.value.slice(0, offset)
  // a zero-width marker at the position: its offsetTop is the line's top edge
  const marker = document.createElement('span')
  marker.textContent = '​'
  mirror.appendChild(marker)
  document.body.appendChild(mirror)
  const top = marker.offsetTop
  mirror.remove()
  return top
}

// scrolls a character position into view, roughly centered, without focusing
export function scrollOffsetIntoView(ta: HTMLTextAreaElement, offset: number): void {
  const top = caretTop(ta, offset)
  const max = ta.scrollHeight - ta.clientHeight
  if (max <= 0) return
  const target = top - ta.clientHeight / 2
  ta.scrollTop = Math.max(0, Math.min(max, target))
}
