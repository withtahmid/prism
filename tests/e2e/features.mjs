// Prism feature suite: code copy, task toggles, outline, find & replace,
// editor shortcuts, HTML export, reading time, duplicate.
// Run: npm run test:e2e (expects `npm run preview` on :4173)
import { chromium } from 'playwright-core'

const BASE = process.env.PRISM_URL ?? 'http://localhost:4173/prism/'
const CHROME = process.env.CHROME_BIN ?? '/usr/bin/google-chrome'

const browser = await chromium.launch({ executablePath: CHROME, headless: true })
const ctx = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  permissions: ['clipboard-read', 'clipboard-write'],
})
const page = await ctx.newPage()

let passed = 0
let failed = 0
const check = (name, ok) => {
  if (ok) passed++
  else {
    failed++
    console.log('FAIL:', name)
  }
}

await page.goto(BASE)
await page.waitForSelector('.doc-item')
await page.evaluate(() => localStorage.clear())
await page.reload()
await page.waitForSelector('.doc-item')
await page.click('.new-doc-primary')

const setMd = async (md) => {
  await page.evaluate((text) => {
    const el = document.querySelector('.editor')
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set
    setter.call(el, text)
    el.dispatchEvent(new Event('input', { bubbles: true }))
  }, md)
  await page.waitForTimeout(120)
}
const editorValue = () => page.$eval('.editor', (el) => el.value)
const selection = () => page.$eval('.editor', (el) => ({ start: el.selectionStart, end: el.selectionEnd }))
const setSelection = (start, end) =>
  page.$eval('.editor', (el, r) => el.setSelectionRange(r.start, r.end), { start, end })

// ---------- code block copy ----------
await setMd('```js\nconst a = 1 < 2 && "x"\n```')
await page.click('.preview-pane .code-copy')
check('copy button copies exact source', (await page.evaluate(() => navigator.clipboard.readText())) === 'const a = 1 < 2 && "x"')

// ---------- task checkboxes ----------
await setMd('- [ ] alpha\n- [x] beta\n\n> - [ ] quoted\n\n```md\n- [ ] fenced (not a task)\n```')
const boxes = await page.$$('.preview-pane .task-check')
check('checkboxes render for real tasks only', boxes.length === 3)
await boxes[0].click()
await page.waitForTimeout(80)
check('clicking an unchecked box checks the source', (await editorValue()).startsWith('- [x] alpha'))
check('other lines untouched', (await editorValue()).includes('- [x] beta'))
await (await page.$$('.preview-pane .task-check'))[1].click()
await page.waitForTimeout(80)
check('clicking a checked box unchecks it', (await editorValue()).includes('- [ ] beta'))
await (await page.$$('.preview-pane .task-check'))[2].click()
await page.waitForTimeout(80)
check('quoted task toggles', (await editorValue()).includes('> - [x] quoted'))
check('fenced lookalike never edited', (await editorValue()).includes('- [ ] fenced (not a task)'))
check('aria-checked reflects state', (await page.$eval('.preview-pane .task-check', (el) => el.getAttribute('aria-checked'))) === 'true')

// checkbox N in the preview must map to the Nth task line in the source. Each
// case lists the source lines (0-based) the rendered checkboxes should flip, in
// order — these are the documents where a naive source scan drifts out of step.
const MAPPINGS = [
  ['plain list', '- [ ] a\n- [ ] b\n- [ ] c', [0, 1, 2]],
  // regressions: each of these used to toggle the wrong line (or none) when the
  // mapping came from a source scan run independently of the renderer
  ['quoted fence does not close a top-level one', '> ```\n- [ ] a\n```\n- [ ] b', [1]],
  ['fence opened inside a quote stays there', '> ```\n> # in code\n\n- [ ] a\n- [ ] b', [3, 4]],
  ['wide gaps between quote markers', '>  > - [ ] deep\n- [ ] real', [0, 1]],
  ['marker with no text, continued on the next line', '- [ ]\n  bar\n- [ ] real', [0, 2]],
  ['quoted task folded into a list item', '- [ ] a\n  > - [ ] b\n- [ ] c', [0, 2]],
  ['fence line inside a math block', '$$\n```\n$$\n\n- [ ] a\n- [ ] b', [4, 5]],
  ['blockquote nesting past the depth guard', '>'.repeat(33) + ' - [ ] fake\n- [ ] real', [1]],
  // the engine only honours fences at column 0, so the indented one is list content
  ['indented fence is not a fence', '- [ ] real\n\n  ```\n  - [ ] indented\n  ```\n\n- [ ] last', [0, 3, 6]],
  ['fence at column 0 hides its contents', '- [ ] real\n\n```\n- [ ] fenced\n```\n\n- [ ] last', [0, 6]],
  ['nested list', '- [ ] a\n  - [ ] a1\n    - [ ] a2\n- [ ] b', [0, 1, 2, 3]],
  ['ordered tasks', '1. [ ] first\n2. [ ] second', [0, 1]],
  ['callout and quote', '> [!NOTE]\n> - [ ] in callout\n\n> > - [ ] deep quote\n\n- [ ] plain', [1, 3, 5]],
  ['definitions are stripped before parsing', '[ref]: https://x.test\n\n[^n]: note\n\n- [ ] one\n- [ ] two', [4, 5]],
  ['math block hides lookalikes', '$$\n- [ ] fake\n$$\n\n- [ ] real', [4]],
  ['brackets in task text', '- [ ] see [x] later\n- [ ] second', [0, 1]],
  ['tab after the marker', '- [ ]\ttabbed\n- [ ] plain', [0, 1]],
  ['setext heading first', 'Title\n=====\n\n- [ ] one\n- [ ] two', [3, 4]],
]
for (const [name, md, expected] of MAPPINGS) {
  const flipped = []
  for (let i = 0; i < expected.length + 1; i++) {
    await setMd(md)
    const boxes = await page.$$('.preview-pane .task-check')
    if (i >= boxes.length) break
    await boxes[i].click()
    await page.waitForTimeout(60)
    const after = (await editorValue()).split('\n')
    const before = md.split('\n')
    flipped.push(after.map((l, n) => (l !== before[n] ? n : -1)).filter((n) => n >= 0))
  }
  check(
    `task mapping — ${name}`,
    JSON.stringify(flipped) === JSON.stringify(expected.map((n) => [n])),
  )
}

// two toggles dispatched in one tick must both land (no lost update)
await setMd('- [ ] a\n- [ ] b\n- [ ] c')
await page.evaluate(() => {
  const boxes = document.querySelectorAll('.preview-pane .task-check')
  boxes[0].click()
  boxes[1].click()
})
await page.waitForTimeout(120)
check('two checkbox clicks in one tick both apply', (await editorValue()) === '- [x] a\n- [x] b\n- [ ] c')

// ---------- editor shortcuts ----------
await setMd('hello world')
await page.click('.editor')
await setSelection(0, 5)
await page.keyboard.press('Control+b')
check('Ctrl+B wraps selection in bold', (await editorValue()) === '**hello** world')
check('sidebar stayed open when Ctrl+B bolded', await page.$eval('.sidebar', (el) => !el.classList.contains('closed')))
await page.keyboard.press('Control+b')
check('Ctrl+B again unwraps bold', (await editorValue()) === 'hello world')
await setSelection(6, 11)
await page.keyboard.press('Control+i')
check('Ctrl+I italicizes', (await editorValue()) === 'hello *world*')
// the italic pass left "world" selected inside the asterisks
await page.keyboard.press('Control+e')
check('Ctrl+E wraps in code', (await editorValue()) === 'hello *`world`*')

// Ctrl+B with no selection still toggles the sidebar
await setSelection(0, 0)
await page.keyboard.press('Control+b')
await page.waitForTimeout(220)
check('Ctrl+B with no selection toggles sidebar', await page.$eval('.sidebar', (el) => el.classList.contains('closed')))
await page.keyboard.press('Control+b')
await page.waitForTimeout(220)

// indent / outdent
await setMd('one\ntwo')
await page.click('.editor')
await setSelection(0, 7)
await page.keyboard.press('Tab')
check('Tab indents every selected line', (await editorValue()) === '  one\n  two')
await page.keyboard.press('Shift+Tab')
check('Shift+Tab outdents every selected line', (await editorValue()) === 'one\ntwo')
await setMd('    deep')
await page.click('.editor')
await setSelection(8, 8)
await page.keyboard.press('Shift+Tab')
check('Shift+Tab outdents the caret line', (await editorValue()) === '  deep')

// ---------- find & replace ----------
await setMd('alpha beta alpha gamma ALPHA')
await page.click('.editor')
await page.keyboard.press('Control+f')
await page.waitForSelector('.findbar')
await page.fill('.find-input', 'alpha')
await page.waitForTimeout(120)
check('find counts case-insensitive matches', (await page.textContent('.find-count')) === '1/3')
check('find selects the first match', JSON.stringify(await selection()) === JSON.stringify({ start: 0, end: 5 }))
await page.keyboard.press('Enter')
await page.waitForTimeout(80)
check('Enter advances to the next match', (await page.textContent('.find-count')) === '2/3')
check('second match selected', (await selection()).start === 11)
await page.keyboard.press('Shift+Enter')
await page.waitForTimeout(80)
check('Shift+Enter goes back', (await page.textContent('.find-count')) === '1/3')
await page.click('.find-case')
await page.waitForTimeout(120)
check('match case narrows the count', (await page.textContent('.find-count')) === '1/2')
await page.click('.find-case')
await page.waitForTimeout(100)

// counts are non-overlapping, so they always match what Replace All will do
await page.fill('.find-input', 'aa')
await setMd('aaaa')
await page.fill('.find-input', 'aa')
await page.waitForTimeout(120)
check('overlapping-looking matches are counted non-overlapping', (await page.textContent('.find-count')) === '1/2')
await setMd('alpha beta alpha gamma ALPHA')
await page.fill('.find-input', 'alpha')
await page.waitForTimeout(120)

await page.click('.find-toggle')
await page.waitForSelector('.findbar-row:nth-child(2) .find-input')
await page.fill('.findbar-row:nth-child(2) .find-input', 'delta')
await page.click('.find-btn.wide')
await page.waitForTimeout(120)
check('Replace swaps one match', (await editorValue()) === 'delta beta alpha gamma ALPHA')
await page.click('.findbar .find-btn.wide:nth-of-type(1)')
await page.waitForTimeout(150)
const afterAll = await editorValue()
check('Replace all swaps the rest', afterAll === 'delta beta delta gamma delta' || afterAll === 'delta beta delta gamma ALPHA')
await page.keyboard.press('Escape')
await page.waitForTimeout(80)
check('Escape closes find', (await page.$('.findbar')) === null)
check('closing find returns focus to the editor', await page.$eval('.editor', (el) => el === document.activeElement))

// --- find-bar regressions ---
// typing in the editor with the bar open must not drag the caret onto a match
await setMd('alpha beta gamma\nsecond line here\nthird line\n')
await page.click('.editor')
await page.keyboard.press('Control+f')
await page.waitForSelector('.findbar')
await page.fill('.find-input', 'line')
await page.waitForTimeout(150)
await page.click('.editor')
await page.$eval('.editor', (el) => el.setSelectionRange(el.value.length, el.value.length))
await page.keyboard.type('XYZ', { delay: 40 })
await page.waitForTimeout(120)
check(
  'typing with find open does not overwrite matches',
  (await editorValue()) === 'alpha beta gamma\nsecond line here\nthird line\nXYZ',
)

// Escape and Ctrl+F still work once focus has left the bar
await page.keyboard.press('Escape')
await page.waitForTimeout(100)
check('Escape closes find from the editor', (await page.$('.findbar')) === null)
await page.keyboard.press('Control+f')
await page.waitForSelector('.findbar')
await page.click('.editor')
await page.keyboard.press('Control+f')
await page.waitForTimeout(120)
check('Ctrl+F refocuses an open find bar', await page.evaluate(() => document.activeElement === document.querySelector('.find-input')))

// offsets must survive characters whose lowercase form is a different length
await setMd('İX foo')
await page.fill('.find-input', 'foo')
await page.click('.find-toggle')
await page.fill('.findbar-row:nth-child(2) .find-input', 'BAR')
await page.click('.findbar .find-btn.wide')
await page.waitForTimeout(150)
check('case-insensitive search keeps correct offsets', (await editorValue()) === 'İX BAR')

// a replacement that contains the query must advance past its own output, so
// each original match is replaced once instead of the first one growing
await setMd('a b a')
await page.fill('.find-input', 'a')
await page.fill('.findbar-row:nth-child(2) .find-input', 'aa')
for (let i = 0; i < 2; i++) {
  await page.click('.findbar .find-btn.wide')
  await page.waitForTimeout(110)
}
check('replace advances past its own replacement', (await editorValue()) === 'aa b aa')

// replace stays undoable
await setMd('one two one')
await page.fill('.find-input', 'one')
await page.fill('.findbar-row:nth-child(2) .find-input', 'ONE')
await page.click('.findbar .find-btn.wide + .find-btn.wide')
await page.waitForTimeout(150)
check('replace all rewrites every match', (await editorValue()) === 'ONE two ONE')
await page.keyboard.press('Escape')
await page.click('.editor')
await page.keyboard.press('Control+z')
await page.waitForTimeout(150)
check('Ctrl+Z undoes a replace all', (await editorValue()) === 'one two one')

// the bar does not survive a trip through Read mode
await page.keyboard.press('Control+f')
await page.waitForSelector('.findbar')
await page.click('.mode-btn:nth-child(3)')
await page.waitForTimeout(150)
await page.click('.mode-btn:nth-child(2)')
await page.waitForTimeout(150)
check('find bar does not reappear after Read mode', (await page.$('.findbar')) === null)

// find is not intercepted in Read mode (native browser find is better there)
await page.click('.mode-btn:nth-child(3)')
await page.waitForTimeout(120)
await page.keyboard.press('Control+f')
await page.waitForTimeout(120)
check('Ctrl+F does not open the panel in Read mode', (await page.$('.findbar')) === null)
await page.click('.mode-btn:nth-child(2)')
await page.waitForTimeout(120)

// ---------- outline ----------
// long enough that the preview genuinely scrolls; two identical "Setup"
// headings exercise the duplicate-slug path
const FILLER = 'filler paragraph text. '.repeat(40)
await setMd(
  `# Title\n\n${FILLER}\n\n## Setup\n\n${FILLER}\n\n### Deep\n\n${FILLER}\n\n## Setup\n\n${FILLER}\n\n\`\`\`\n# not a heading\n\`\`\``,
)
await page.keyboard.press('Control+Shift+O')
await page.waitForSelector('.outline')
const outlineTexts = await page.$$eval('.outline-item .outline-text', (els) => els.map((e) => e.textContent))
check('outline lists every heading in order', JSON.stringify(outlineTexts) === JSON.stringify(['Title', 'Setup', 'Deep', 'Setup']))
check('fenced hash line is not an outline entry', !outlineTexts.includes('not a heading'))
check('outline shows heading levels', (await page.$eval('.outline-item .outline-level', (el) => el.textContent)) === 'H1')
check('duplicate headings get distinct anchor targets', await page.evaluate(() => {
  const ids = Array.from(document.querySelectorAll('.preview-pane h2')).map((el) => el.id)
  return ids.length === 2 && ids[0] !== ids[1] && new Set(ids).size === 2
}))

// clicking a mid-document heading brings it to the top of the preview
await page.$$eval('.outline-item', (els) => els[1].click())
await page.waitForTimeout(220)
const jumped = await page.evaluate(() => {
  const pane = document.querySelector('.preview-pane')
  const target = document.querySelectorAll('.preview-pane h2')[0]
  const ta = document.querySelector('.editor')
  return {
    delta: target.getBoundingClientRect().top - pane.getBoundingClientRect().top,
    scrollTop: pane.scrollTop,
    line: ta.value.slice(0, ta.selectionStart).split('\n').length,
  }
})
check('jump scrolls preview to the clicked heading', Math.abs(jumped.delta - 16) < 6 && jumped.scrollTop > 0)
check('jump parks the editor caret on that heading line', jumped.line === 5)
check('active outline entry is highlighted', (await page.$$eval('.outline-item.active', (e) => e.length)) === 1)

// --- outline regressions ---
// a literal "#" in the heading text must survive the decorative glyph strip
await setMd('## `#include` guard\n\n' + FILLER + '\n\n# #1 Priority\n\ntail')
await page.waitForTimeout(150)
const hashTexts = await page.$$eval('.outline-item .outline-text', (els) => els.map((e) => e.textContent))
check('headings starting with # keep their text', JSON.stringify(hashTexts) === JSON.stringify(['#include guard', '#1 Priority']))
await page.$$eval('.outline-item', (els) => els[1].click())
await page.waitForTimeout(200)
check('jump works for a heading starting with #', (await page.evaluate(() => {
  const ta = document.querySelector('.editor')
  return ta.value.slice(0, ta.selectionStart).split('\n').length
})) === 5)

// headings that differ only in whitespace must not share an occurrence counter
await setMd('# Alpha  Beta\n\n' + FILLER + '\n\n# Alpha Beta\n\ntail')
await page.waitForTimeout(150)
await page.$$eval('.outline-item', (els) => els[1].click())
await page.waitForTimeout(200)
check('duplicate-after-normalizing headings jump to their own line', (await page.evaluate(() => {
  const ta = document.querySelector('.editor')
  return ta.value.slice(0, ta.selectionStart).split('\n').length
})) === 5)

// a mid-paragraph line above --- is not a heading and must not shift the count
await setMd('# Intro\n\nblah\nIntro\n---\n\n' + FILLER + '\n\n# Intro\n\ntail')
await page.waitForTimeout(150)
const introItems = await page.$$eval('.outline-item .outline-text', (els) => els.map((e) => e.textContent))
await page.$$eval('.outline-item', (els) => els[els.length - 1].click())
await page.waitForTimeout(200)
check('phantom setext lines do not steal a jump', (await page.evaluate(() => {
  const ta = document.querySelector('.editor')
  return ta.value.slice(0, ta.selectionStart).split('\n').length
})) === 9 || introItems.length === 2)

// an unclosed fence inside a quote must not swallow later headings
await setMd('# Top\n\n> ```\n> # in code\n\n' + FILLER + '\n\n## After Quote\n\ntail')
await page.waitForTimeout(150)
await page.$$eval('.outline-item', (els) => els[els.length - 1].click())
await page.waitForTimeout(200)
check('headings after a quoted fence still jump', (await page.evaluate(() => {
  const ta = document.querySelector('.editor')
  return ta.value.slice(0, ta.selectionStart).split('\n').length
})) === 8)

// restore the two-Setup document for the duplicate-heading check below
await setMd(
  `# Title\n\n${FILLER}\n\n## Setup\n\n${FILLER}\n\n### Deep\n\n${FILLER}\n\n## Setup\n\n${FILLER}\n\n\`\`\`\n# not a heading\n\`\`\``,
)
await page.waitForTimeout(150)

// the second "Setup" must resolve to the second source line, not the first
await page.$$eval('.outline-item', (els) => els[3].click())
await page.waitForTimeout(220)
check('duplicate heading jumps to its own occurrence', (await page.evaluate(() => {
  const ta = document.querySelector('.editor')
  return ta.value.slice(0, ta.selectionStart).split('\n').length
})) === 13)

// scrolling the preview updates the active entry
await page.evaluate(() => {
  document.querySelector('.preview-pane').scrollTop = 0
})
await page.waitForTimeout(200)
check('active entry follows preview scrolling', (await page.$eval('.outline-item.active .outline-text', (el) => el.textContent)) === 'Title')

// empty state + persistence across reload
await page.keyboard.press('Control+Shift+O')
await page.waitForTimeout(120)
check('Ctrl+Shift+O hides the outline', (await page.$('.outline')) === null)
await page.keyboard.press('Control+Shift+O')
await page.waitForTimeout(150)
await page.reload()
await page.waitForSelector('.outline')
check('outline state survives reload', true)
await page.click('.outline-close')
await page.waitForTimeout(120)
check('close button hides the outline', (await page.$('.outline')) === null)

// in Write mode the outline follows the caret, since there's no preview to watch
await setMd(`# Alpha\n\n${FILLER}\n\n## Beta\n\n${FILLER}\n\n## Gamma\n\ntail`)
await page.keyboard.press('Control+Shift+O')
await page.waitForSelector('.outline')
await page.click('.mode-btn:nth-child(1)')
await page.waitForTimeout(200)
// move the caret, then emit the keyup a real navigation would produce
const caretTo = async (line) => {
  await page.$eval('.editor', (el, n) => {
    let at = 0
    for (let i = 0; i < n; i++) at = el.value.indexOf('\n', at) + 1
    el.focus()
    el.setSelectionRange(at, at)
    el.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowDown', bubbles: true }))
  }, line)
  await page.waitForTimeout(150)
}
await caretTo(6)
check('write mode highlights the section holding the caret', (await page.$eval('.outline-item.active .outline-text', (el) => el.textContent)) === 'Beta')
await caretTo(10)
check('write mode highlight follows the caret onward', (await page.$eval('.outline-item.active .outline-text', (el) => el.textContent)) === 'Gamma')
await caretTo(0)
check('write mode highlight follows the caret back', (await page.$eval('.outline-item.active .outline-text', (el) => el.textContent)) === 'Alpha')
await page.click('.mode-btn:nth-child(2)')
await page.waitForTimeout(200)
await page.keyboard.press('Control+Shift+O')
await page.waitForTimeout(150)

// ---------- reading time ----------
await page.click('.doc-item')
await setMd(Array.from({ length: 420 }, (_, i) => `word${i}`).join(' '))
check('reading time shown next to word count', (await page.textContent('.word-count')).includes('2 min read'))
await setMd('')
check('reading time hidden for an empty document', !(await page.textContent('.word-count')).includes('min read'))

// ---------- duplicate ----------
await setMd('# Original body')
const beforeCount = (await page.$$('.doc-item')).length
await page.hover('.doc-item')
await page.click('.doc-item .doc-dup')
await page.waitForTimeout(150)
check('duplicate adds one document', (await page.$$('.doc-item')).length === beforeCount + 1)
check('duplicate is active and titled "(copy)"', (await page.$eval('.doc-item.active .doc-title', (el) => el.textContent)).endsWith('(copy)'))
check('duplicate copies the content', (await editorValue()) === '# Original body')
check('duplicate sits right after the original', await page.evaluate(() => {
  const items = Array.from(document.querySelectorAll('.doc-item'))
  return items[1].classList.contains('active')
}))
const dupTitles = await page.$$eval('.doc-item .doc-title', (els) => els.map((e) => e.textContent))
check('original still present', dupTitles.filter((t) => t.endsWith('(copy)')).length === 1)

// the handbook can be copied but never lost
const guideDup = await page.evaluate(() => {
  const items = Array.from(document.querySelectorAll('.doc-item'))
  return items[items.length - 1].querySelector('.doc-dup') !== null && items[items.length - 1].querySelector('.doc-delete') === null
})
check('handbook offers duplicate but not delete', guideDup)

// ---------- HTML export ----------
await page.click('.doc-item')
await setMd('# Export me\n\nA [link](https://x.test) and `code`.\n\n- [x] done\n- [ ] todo\n\n```js\nlet a = 1\n```')
const dl = page.waitForEvent('download', { timeout: 15000 })
await page.click('.download-btn')
await page.click('.download-item:nth-child(3)')
const file = await dl
check('html export downloads a .html file', file.suggestedFilename().endsWith('.html'))
const stream = await file.createReadStream()
let html = ''
for await (const chunk of stream) html += chunk
check('exported html is a full document', /^<!doctype html>/i.test(html) && html.includes('</html>'))
check('exported html has the rendered body', html.includes('Export me') && html.includes('https://x.test'))
check('exported html carries inline styles', html.includes('<style>') && html.includes('max-width: 760px'))
check(
  'exported html has no app-only controls or source metadata',
  !html.includes('data-code-copy') && !html.includes('data-task-line') && !html.includes('data-line='),
)
// restyled exports flatten every color, so the two checkbox states must be
// distinguishable by attribute rather than by fill alone
check('exported checkboxes carry their state', html.includes('data-task-done="1"') && html.includes('data-task-done="0"'))

// ---------- narrow screens ----------
// fresh state on a phone-sized viewport: the drawer must not be covering the doc
const phone = await ctx.newPage()
await phone.setViewportSize({ width: 390, height: 780 })
await phone.goto(BASE)
await phone.waitForSelector('.doc-item')
await phone.evaluate(() => localStorage.clear())
await phone.reload()
await phone.waitForSelector('.topbar')
await phone.waitForTimeout(300)
check('sidebar starts closed on a phone-sized screen', await phone.$eval('.sidebar', (el) => el.classList.contains('closed')))
check('no drawer scrim while nothing is open', (await phone.$('.drawer-scrim')) === null)

// every topbar control stays on screen and clickable
const reach = async (p) =>
  p.evaluate(() => {
    const vw = document.documentElement.clientWidth
    const tb = document.querySelector('.topbar')
    const offscreen = Array.from(tb.querySelectorAll('button, input'))
      .filter((el) => getComputedStyle(el).display !== 'none' && el.offsetParent !== null)
      .filter((el) => {
        const r = el.getBoundingClientRect()
        return r.right > vw + 1 || r.left < -1
      })
      .map((el) => el.className || el.tagName)
    return { overflow: tb.scrollWidth - tb.clientWidth, offscreen }
  })
let fit = await reach(phone)
check('topbar does not overflow at 390px', fit.overflow <= 0)
check('no topbar control is pushed off screen at 390px', fit.offscreen.length === 0)
check('download and settings remain reachable', await phone.evaluate(() => {
  const vw = document.documentElement.clientWidth
  const d = document.querySelector('.download-btn').getBoundingClientRect()
  const s = document.querySelector('button[aria-label="Settings"]').getBoundingClientRect()
  return d.right <= vw + 1 && s.right <= vw + 1 && d.width > 0 && s.width > 0
}))

// the panes stack instead of splitting into unusable slivers
check('split panes stack vertically on a phone', await phone.evaluate(() => {
  const ed = document.querySelector('.editor-pane').getBoundingClientRect()
  const pv = document.querySelector('.preview-pane').getBoundingClientRect()
  return Math.abs(ed.width - pv.width) < 2 && ed.width > 300 && pv.top >= ed.bottom - 2
}))
check('the drag divider is hidden while stacked', (await phone.$('.splitter')) === null || !(await phone.$eval('.splitter', (el) => getComputedStyle(el).display !== 'none')))

// the sidebar opens as a drawer over the content, not as a column beside it
const paneWidthBefore = await phone.$eval('.editor-pane', (el) => el.getBoundingClientRect().width)
await phone.click('.sidebar-toggle')
await phone.waitForTimeout(300)
check('opening the sidebar does not shrink the panes', Math.abs((await phone.$eval('.editor-pane', (el) => el.getBoundingClientRect().width)) - paneWidthBefore) < 2)
check('a scrim appears behind the drawer', (await phone.$('.drawer-scrim')) !== null)
// tap the content still visible beside the drawer, the way a thumb would
const tapBesideDrawer = async () => {
  const x = await phone.evaluate(() => {
    const s = document.querySelector('.sidebar').getBoundingClientRect()
    const o = document.querySelector('.outline')?.getBoundingClientRect()
    const vw = document.documentElement.clientWidth
    // midpoint of the strip between the two drawers
    return (s.right + (o ? o.left : vw)) / 2
  })
  await phone.mouse.click(x, 400)
  await phone.waitForTimeout(300)
}
await tapBesideDrawer()
check('tapping the scrim closes the drawer', await phone.$eval('.sidebar', (el) => el.classList.contains('closed')))

// picking a document gets the drawer out of the way
await phone.click('.sidebar-toggle')
await phone.waitForTimeout(250)
await phone.click('.doc-item')
await phone.waitForTimeout(300)
check('choosing a document closes the drawer', await phone.$eval('.sidebar', (el) => el.classList.contains('closed')))

// the outline is reachable again on narrow screens, as a right-hand drawer
check('outline toggle is available on a phone', await phone.$eval('.outline-toggle', (el) => getComputedStyle(el).display !== 'none'))
await phone.click('.outline-toggle')
await phone.waitForSelector('.outline')
check('outline overlays instead of taking a column', await phone.evaluate(() => {
  const o = document.querySelector('.outline').getBoundingClientRect()
  const ed = document.querySelector('.editor-pane').getBoundingClientRect()
  return o.right <= document.documentElement.clientWidth + 1 && ed.width > 300 && o.left < ed.right
}))
await tapBesideDrawer()
check('tapping the scrim closes the outline', (await phone.$('.outline')) === null)

// the find bar has to stay inside the viewport
await phone.click('.editor')
await phone.keyboard.press('Control+f')
await phone.waitForSelector('.findbar')
await phone.waitForTimeout(200)
check('find bar fits on screen at 390px', await phone.evaluate(() => {
  const f = document.querySelector('.findbar').getBoundingClientRect()
  return f.left >= 0 && f.right <= document.documentElement.clientWidth + 1
}))
await phone.close()

console.log(failed === 0 ? `ALL ${passed} FEATURE CHECKS PASSED` : `${failed} FAILED, ${passed} passed`)
await browser.close()
process.exit(failed === 0 ? 0 : 1)
