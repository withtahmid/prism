// Prism resilience suite: multi-tab merging, storage failure, corrupt data, pathological input.
// Run: npm run test:e2e (expects `npm run preview` on :4173)
import { chromium } from 'playwright-core'

const BASE = process.env.PRISM_URL ?? 'http://localhost:4173/prism/'
const CHROME = process.env.CHROME_BIN ?? '/usr/bin/google-chrome'

const browser = await chromium.launch({ executablePath: CHROME, headless: true })
const context = await browser.newContext({ viewport: { width: 1200, height: 800 } })

let passed = 0
let failed = 0
const check = (name, ok) => {
  if (ok) passed++
  else {
    failed++
    console.log('FAIL:', name)
  }
}

// ---------- multi-tab: concurrent edits in two visible tabs must both survive ----------
const a = await context.newPage()
await a.goto(BASE)
await a.waitForSelector('.doc-item')
await a.evaluate(() => localStorage.clear())
await a.reload()
await a.waitForSelector('.doc-item')

await a.click('.new-doc-primary')
await a.fill('.title-input', 'DocOne')
await a.waitForTimeout(200)
await a.click('.new-doc-primary')
await a.fill('.title-input', 'DocTwo')
await a.waitForTimeout(300)

const b = await context.newPage()
await b.goto(BASE)
await b.waitForSelector('.doc-item')

await a.click('.doc-item:has-text("DocOne")')
await a.fill('.editor', 'content from tab A')
await b.click('.doc-item:has-text("DocTwo")')
await b.fill('.editor', 'content from tab B')
await a.waitForTimeout(600)
await a.fill('.editor', 'content from tab A v2')
await a.waitForTimeout(400)
await b.fill('.editor', 'content from tab B v2')
await b.waitForTimeout(600)

const stored = await a.evaluate(() => JSON.parse(localStorage.getItem('prism-md.v1')))
const byTitle = (t) => stored.docs.find((d) => d.title === t)
check('concurrent edits both persisted (tab A)', byTitle('DocOne')?.content === 'content from tab A v2')
check('concurrent edits both persisted (tab B)', byTitle('DocTwo')?.content === 'content from tab B v2')

await a.reload()
await a.waitForSelector('.doc-item')
await a.click('.doc-item:has-text("DocTwo")')
check('tab A sees tab B edits after reload', (await a.inputValue('.editor')) === 'content from tab B v2')

await b.click('.doc-item:has-text("DocOne")')
await b.hover('.doc-item:has-text("DocOne")')
await b.click('.doc-item:has-text("DocOne") .doc-delete')
await b.click('.modal-confirm')
await b.waitForTimeout(600)
check(
  'deletion in one tab propagates to a visible other tab',
  !(await a.$$eval('.doc-item .doc-title', (els) => els.map((e) => e.textContent))).includes('DocOne'),
)
await b.close()

// ---------- pathological input: must not crash the app or hang typing ----------
await a.click('.new-doc-primary')
await a.fill('.title-input', 'Hostile')
await a.evaluate(() => {
  const el = document.querySelector('.editor')
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set
  setter.call(el, '>'.repeat(20000) + ' deep quote')
  el.dispatchEvent(new Event('input', { bubbles: true }))
})
await a.waitForTimeout(400)
check('20000-deep blockquote does not crash the app', await a.isVisible('.editor'))
const bigCode = '```js\n' + 'the quick brown fox jumps over the lazy dog. '.repeat(700) + '\n```'
const t0 = Date.now()
await a.evaluate((text) => {
  const el = document.querySelector('.editor')
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set
  setter.call(el, text)
  el.dispatchEvent(new Event('input', { bubbles: true }))
}, bigCode)
await a.waitForSelector('.preview-inner pre')
check('30KB code block renders in under 3s', Date.now() - t0 < 3000)
await a.reload()
await a.waitForSelector('.doc-item')
check('app boots normally with pathological doc persisted', await a.isVisible('.editor'))

// ---------- storage write failure: footer must warn instead of claiming saved ----------
const q = await context.newPage()
await q.addInitScript(() => {
  const orig = Storage.prototype.setItem
  let broken = false
  window.__breakStorage = () => {
    broken = true
  }
  Storage.prototype.setItem = function (...args) {
    if (broken && args[0] === 'prism-md.v1') throw new DOMException('quota', 'QuotaExceededError')
    return orig.apply(this, args)
  }
})
await q.goto(BASE)
await q.waitForSelector('.doc-item')
check('footer shows saved locally by default', (await q.textContent('.sidebar-footer')).includes('saved locally'))
await q.evaluate(() => window.__breakStorage())
await q.click('.new-doc-primary')
await q.fill('.title-input', 'Unsaveable')
await q.waitForTimeout(300)
check('footer warns when storage write fails', (await q.textContent('.sidebar-footer')).includes('not saved'))
await q.close()

// ---------- corrupt storage: preserve a copy and say so, never silently destroy ----------
await a.close() // no other live tab may repair storage before the reload
const c = await context.newPage()
await c.goto(BASE)
await c.waitForSelector('.doc-item')
await c.evaluate(() => localStorage.setItem('prism-md.v1', '{"docs":[{"id":"x","title":"precious","content":"data'))
await c.reload()
await c.waitForSelector('.doc-item')
check('corrupt-storage notice shown', (await c.textContent('.modal-title')) === "Saved data couldn't be read")
const corrupt = await c.evaluate(() => localStorage.getItem('prism-md.v1.corrupt'))
check('corrupt blob preserved for manual recovery', corrupt !== null && corrupt.includes('precious'))
await c.click('.modal-confirm')
check('app usable after corrupt recovery', await c.isVisible('.editor'))
await c.evaluate(() => {
  localStorage.clear()
})
await c.close()

console.log(failed === 0 ? `ALL ${passed} RESILIENCE CHECKS PASSED` : `${failed} FAILED, ${passed} passed`)
await browser.close()
process.exit(failed === 0 ? 0 : 1)
