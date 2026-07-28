// Prism end-to-end suite. Run: npm run test:e2e (expects `npm run preview` on :4173)
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const BASE = process.env.PRISM_URL ?? 'http://localhost:4173/prism/'
const CHROME = process.env.CHROME_BIN ?? '/usr/bin/google-chrome'
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-e2e-'))

const browser = await chromium.launch({ executablePath: CHROME, headless: true })
const context = await browser.newContext({ acceptDownloads: true, viewport: { width: 1440, height: 900 } })
const page = await context.newPage()
page.on('dialog', (d) => d.accept())

let passed = 0
let failed = 0
const check = (name, ok) => {
  if (ok) passed++
  else {
    failed++
    console.log('FAIL:', name)
  }
}
const titles = () => page.$$eval('.doc-item .doc-title', (els) => els.map((e) => e.textContent))
const fresh = async () => {
  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await page.waitForSelector('.doc-item')
}
const newDoc = async (title) => {
  await page.click('.new-doc-primary')
  await page.waitForTimeout(200)
  if (title) await page.fill('.title-input', title)
  await page.waitForTimeout(150)
}

await page.goto(BASE)
await page.waitForSelector('.doc-item')

// ---------- smoke & layout organization ----------
check('boots with Markdown Handbook', (await page.textContent('.doc-title')) === 'Markdown Handbook')
check('primary new-doc button styled distinct', await page.$eval('.new-doc-primary', (el) => getComputedStyle(el).borderStyle === 'solid'))
check('sidebar has Documents section label with count', (await page.textContent('.sidebar-section')).includes('Documents') && (await page.textContent('.sidebar-count')) === '1')
check('open .md/backup sits at sidebar bottom', await page.evaluate(() => {
  const open = document.querySelector('.new-doc.open-file').getBoundingClientRect()
  const list = document.querySelector('.doc-list').getBoundingClientRect()
  return open.top > list.top
}))
check('topbar has three group dividers', await page.$$eval('.topbar-divider', (els) => els.length === 3))
check('topbar order: mode → zoom → download → settings', await page.evaluate(() => {
  const x = (sel) => document.querySelector(sel).getBoundingClientRect().x
  return x('.mode-toggle') < x('.zoom-control') && x('.zoom-control') < x('.download-btn') && x('.download-btn') < x('button[aria-label="Settings"]')
}))
await page.click('.mode-btn:has-text("Read")')
check('read mode', !(await page.isVisible('.editor')))
await page.click('.mode-btn:has-text("Split")')
check('split restored', await page.isVisible('.splitter'))
await page.keyboard.press('Control+b')
await page.waitForTimeout(250)
check('sidebar toggles', await page.$eval('.sidebar', (el) => el.classList.contains('closed')))
await page.keyboard.press('Control+b')
await page.waitForTimeout(250)

// ---------- settings organization ----------
await page.click('button[aria-label="Settings"]')
await page.waitForTimeout(200)
check('settings has three labeled sections', await page.$$eval('.settings-menu .settings-section', (els) => els.length === 3))
check('section titles Color/Typography/Layout', await page.$$eval('.settings-menu .download-menu-title', (els) => els.map((e) => e.textContent).join(',') === 'Color,Typography,Layout'))
check('6 accent swatches', await page.$$eval('.swatch', (els) => els.length === 6))
check('5 font options', await page.$$eval('.font-option', (els) => els.length === 5))
await page.click('.swatch[aria-label="Azure"]')
check('accent switch applies', (await page.$eval('.app', (el) => el.style.getPropertyValue('--accent').trim())) === '#5FB0E3')
await page.click('.swatch[aria-label="Notion Red"]')
await page.keyboard.press('Escape')
check('Escape closes settings', !(await page.isVisible('.settings-menu')))

// ---------- delete modal ----------
await newDoc('Doomed')
await page.hover('.doc-item.active')
await page.click('.doc-item.active .doc-delete')
await page.waitForTimeout(200)
check('delete opens styled dialog', await page.$eval('.modal', (el) => el.getAttribute('role') === 'dialog'))
check('cancel focused by default', await page.evaluate(() => document.activeElement?.classList.contains('modal-cancel')))
await page.keyboard.press('Escape')
await page.waitForTimeout(150)
check('Escape keeps doc', (await titles()).includes('Doomed'))
await page.click('.doc-item.active .doc-delete')
await page.click('.modal-confirm')
await page.waitForTimeout(150)
check('confirm deletes doc', !(await titles()).includes('Doomed'))

// ---------- handbook permanence ----------
await page.hover('.doc-item')
check('handbook has no delete button', !(await page.isVisible('.doc-item .doc-delete')))
check('handbook shows book icon, not a number', await page.isVisible('.doc-item .doc-index svg'))

// ---------- search ----------
await newDoc('Grocery list')
await page.fill('.editor', 'buy milk and eggs')
await page.waitForTimeout(200)
await page.keyboard.press('Control+k')
check('Ctrl+K opens palette', await page.isVisible('.palette'))
await page.fill('.palette-input', 'milk')
await page.waitForTimeout(250)
check('content match with snippet', (await page.textContent('.palette-item-title')) === 'Grocery list' && (await page.textContent('.palette-match')) === 'milk')
await page.keyboard.press('Enter')
await page.waitForTimeout(150)
check('Enter opens result', !(await page.isVisible('.palette')) && (await page.inputValue('.title-input')) === 'Grocery list')
await page.click('.sidebar-search')
check('sidebar button opens palette', await page.isVisible('.palette'))
await page.keyboard.press('Escape')

// ---------- list continuation ----------
await newDoc('Lists')
await page.click('.editor')
await page.keyboard.type('- first')
await page.keyboard.press('Enter')
await page.keyboard.type('second')
check('bullet continues', (await page.inputValue('.editor')) === '- first\n- second')
await page.fill('.editor', '')
await page.click('.editor')
await page.keyboard.type('1. one')
await page.keyboard.press('Enter')
check('ordered increments', (await page.inputValue('.editor')) === '1. one\n2. ')
await page.keyboard.press('Enter')
check('empty item exits list', (await page.inputValue('.editor')) === '1. one\n')
await page.fill('.editor', '')
await page.click('.editor')
await page.keyboard.type('- [x] done')
await page.keyboard.press('Enter')
check('task continues unchecked', (await page.inputValue('.editor')) === '- [x] done\n- [ ] ')

// ---------- mermaid ----------
await page.click('.doc-item:has-text("Markdown Handbook")')
await page.waitForTimeout(3000)
check('handbook diagram renders to SVG', await page.$eval('.preview-inner', (el) => !!el.querySelector('[data-mermaid] .mermaid-svg svg')))
await newDoc('Bad diagram')
await page.fill('.editor', '```mermaid\nnot a diagram\n```')
await page.waitForTimeout(2000)
check('invalid diagram shows inline error', await page.isVisible('.mermaid-error'))
check('source preserved on error', await page.$eval('[data-mermaid]', (el) => el.textContent.includes('not a diagram')))

// ---------- backup & restore ----------
await fresh()
await newDoc('Alpha')
await page.fill('.editor', '# alpha content')
await page.waitForTimeout(200)
await page.click('.download-btn')
const [download] = await Promise.all([page.waitForEvent('download'), page.click('.download-item:has-text("Back up workspace")')])
check('backup filename dated', /^prism-backup-\d{4}-\d{2}-\d{2}\.json$/.test(download.suggestedFilename()))
const backupPath = path.join(TMP, 'backup.json')
await download.saveAs(backupPath)
const backup = JSON.parse(fs.readFileSync(backupPath, 'utf8'))
check('backup shape valid', backup.app === 'prism' && Array.isArray(backup.docs) && backup.docs.length === 2)
await fresh()
const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('.new-doc.open-file')])
await chooser.setFiles(backupPath)
await page.waitForTimeout(300)
check('restore confirm appears', (await page.textContent('.modal-message')).includes('1 document'))
await page.click('.modal-confirm')
await page.waitForTimeout(300)
check('doc restored intact', (await titles()).includes('Alpha') && (await page.inputValue('.editor')) === '# alpha content')
const badPath = path.join(TMP, 'broken.json')
fs.writeFileSync(badPath, '{nope')
const [chooser2] = await Promise.all([page.waitForEvent('filechooser'), page.click('.new-doc.open-file')])
await chooser2.setFiles(badPath)
await page.waitForTimeout(300)
check('corrupt backup rejected politely', (await page.textContent('.modal-title')) === 'Restore failed')
await page.click('.modal-confirm')

// ---------- sidebar management ----------
await fresh()
await newDoc('Bravo')
await newDoc('Alpha')
check('mgmt setup', (await titles()).join(',') === 'Alpha,Bravo,Markdown Handbook')
await page.dblclick('.doc-item:has-text("Bravo") .doc-title')
await page.fill('.doc-rename', 'Bravo II')
await page.keyboard.press('Enter')
await page.waitForTimeout(200)
check('inline rename commits', (await titles()).includes('Bravo II'))
await page.dblclick('.doc-item:has-text("Alpha") .doc-title')
await page.fill('.doc-rename', 'discard me')
await page.keyboard.press('Escape')
await page.waitForTimeout(200)
check('escape cancels rename', (await titles()).includes('Alpha'))
await page.click('.doc-item:has-text("Alpha")')
await page.keyboard.press('Alt+ArrowDown')
await page.waitForTimeout(200)
check('Alt+Down reorders', (await titles()).join(',') === 'Bravo II,Alpha,Markdown Handbook')
await page.evaluate(() => {
  const rows = [...document.querySelectorAll('.doc-item')]
  const src = rows.find((r) => r.textContent.includes('Alpha'))
  const dst = rows.find((r) => r.textContent.includes('Bravo II'))
  const dt = new DataTransfer()
  src.dispatchEvent(new DragEvent('dragstart', { dataTransfer: dt, bubbles: true }))
  dst.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }))
})
await page.waitForTimeout(200)
check('drag reorders', (await titles()).join(',') === 'Alpha,Bravo II,Markdown Handbook')
await page.reload()
await page.waitForSelector('.doc-item')
check('order persists, handbook pinned last', (await titles()).join(',') === 'Alpha,Bravo II,Markdown Handbook')

console.log(failed === 0 ? `ALL ${passed} CHECKS PASSED` : `${failed} FAILED, ${passed} passed`)
await browser.close()
process.exit(failed === 0 ? 0 : 1)
