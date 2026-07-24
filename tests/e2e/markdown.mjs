// Prism markdown-rendering suite: covers engine behaviors fixed after the launch audit.
// Run: npm run test:e2e (expects `npm run preview` on :4173)
import { chromium } from 'playwright-core'

const BASE = process.env.PRISM_URL ?? 'http://localhost:4173/prism/'
const CHROME = process.env.CHROME_BIN ?? '/usr/bin/google-chrome'

const browser = await chromium.launch({ executablePath: CHROME, headless: true })
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage()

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

// types markdown into the editor and returns the preview pane's HTML
const render = async (md) => {
  await page.evaluate((text) => {
    const el = document.querySelector('.editor')
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set
    setter.call(el, text)
    el.dispatchEvent(new Event('input', { bubbles: true }))
  }, md)
  await page.waitForTimeout(150)
  return page.$eval('.preview-inner', (el) => el.innerHTML)
}

let out = await render('it costs $5 and later $10 more')
check('dollar amounts stay plain text', out.includes('$5') && out.includes('$10'))
out = await render('Euler: $e^{i\\pi} + 1 = 0$ holds')
check('inline math still renders', out.includes('Georgia') && !out.includes('$e'))

out = await render('line one  \nline two')
check('trailing-spaces hard break', out.includes('line one<br>line two'))
out = await render('line one\\\nline two')
check('backslash hard break', out.includes('line one<br>line two'))

out = await render('**bold *nested* bold**')
check('italic nests inside bold', /<strong[^>]*>bold <em>nested<\/em> bold<\/strong>/.test(out))

out = await render('[wiki](https://en.wikipedia.org/wiki/Foo_(bar))')
check('link URL with parentheses', out.includes('href="https://en.wikipedia.org/wiki/Foo_(bar)"'))

out = await render('[example][1]\n\n[1]: https://one.test')
check('reference-style link', out.includes('href="https://one.test"') && out.includes('>example</a>'))
out = await render('[GitHub][]\n\n[github]: https://github.com')
check('collapsed reference link', out.includes('href="https://github.com"'))
out = await render('undefined [ref] stays literal')
check('undefined reference stays literal', out.includes('[ref]') && !out.includes('<a '))
out = await render('[x][a]\n\n[a]: javascript:alert(1)')
check('reference link blocks javascript: scheme', out.includes('href="#"'))

out = await render('3. three\n4. four')
check('ordered list respects start number', out.includes('>3.</span>') && out.includes('>4.</span>'))

out = await render('text[^my note]\n\n[^my note]: hi')
check('footnote id with space resolves', out.includes('href="#fn-my-note"') && out.includes('id="fn-my-note"'))

out = await render('| a | b |\n|---|---|\n| x \\| y | z |')
check('escaped pipe stays inside table cell', out.includes('x | y'))

out = await render('Title\n=====\n\nSub\n---')
check('setext headings render', out.includes('<h1') && out.includes('<h2'))

console.log(failed === 0 ? `ALL ${passed} MARKDOWN CHECKS PASSED` : `${failed} FAILED, ${passed} passed`)
await browser.close()
process.exit(failed === 0 ? 0 : 1)
