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

// ---------- syntax highlighting ----------
const SYN = { kw: '#b48eff', str: '#7fd88f', num: '#f2a45c', com: '#5b6478', fn: '#6fb3ff', typ: '#5fd4d0', tag: '#8b9dff', attr: '#e2b55e', del: '#f27c7c' }
const lit = (token, key) => `<span style="color:${SYN[key]}">${token}</span>`
// one representative token per language family, plus the alias that reaches it
const LANGS = [
  ['cpp', '#include <vector>\nint x = 1; // c', [['#include', 'kw'], ['&lt;vector&gt;', 'str'], ['// c', 'com']]],
  ['c++', 'int main() { return 0; }', [['int', 'kw'], ['0', 'num']]],
  ['c', '#define A 1\nchar *s;', [['#define', 'kw'], ['char', 'kw']]],
  ['cs', 'public class A { }', [['public', 'kw'], ['class', 'kw']]],
  ['java', '@Override\npublic void f() {}', [['@Override', 'attr'], ['void', 'kw']]],
  ['kotlin', 'fun f() { val x = 1 }', [['fun', 'kw'], ['val', 'kw']]],
  ['swift', 'func f() { let x = 1 }', [['func', 'kw'], ['let', 'kw']]],
  ['yaml', '# c\nname: prism\nport: 8080', [['# c', 'com'], ['name', 'attr'], ['8080', 'num']]],
  ['yml', 'services:\n  web:\n    image: "nginx"', [['image', 'attr'], ['"nginx"', 'str']]],
  ['toml', '[server]\nport = 80', [['[server]', 'typ'], ['port', 'attr']]],
  ['ini', '[main]\nkey = v', [['[main]', 'typ'], ['key', 'attr']]],
  ['php', '<?php\n$x = "s";', [['&lt;?php', 'tag'], ['$x', 'attr']]],
  ['ruby', 'def f\n  :sym\nend', [['def', 'kw'], [':sym', 'typ']]],
  ['lua', '-- c\nlocal x = 1', [['-- c', 'com'], ['local', 'kw']]],
  ['diff', '+++ b/f\n@@ -1 +1 @@\n-old\n+new', [['@@ -1 +1 @@', 'typ'], ['-old', 'del'], ['+new', 'str']]],
  ['markdown', '# H\n**b** `c`', [['# H', 'kw'], ['**b**', 'typ'], ['`c`', 'str']]],
  ['dockerfile', 'FROM node:20\nRUN npm ci', [['FROM', 'kw'], ['RUN', 'kw']]],
  ['makefile', 'build:\n\tgcc $(F)', [['build', 'fn'], ['$(F)', 'attr']]],
  ['hcl', 'resource "a" "b" {\n  x = 1\n}', [['resource', 'kw'], ['x', 'attr']]],
  ['graphql', 'query Q { id }', [['query', 'kw'], ['Q', 'typ']]],
  ['powershell', '$x = 1\nif ($x) {}', [['$x', 'attr'], ['if', 'kw']]],
  ['haskell', '-- c\nmain :: IO ()', [['-- c', 'com'], ['IO', 'typ']]],
  ['clojure', '; c\n(defn f [x] 1)', [['; c', 'com'], ['defn', 'kw']]],
  ['elixir', 'defmodule M do\nend', [['defmodule', 'kw'], ['M', 'typ']]],
  ['zig', 'const s = @import("std");', [['const', 'kw'], ['@import', 'fn']]],
  ['solidity', 'contract C { uint256 x; }', [['contract', 'kw'], ['uint256', 'typ']]],
  ['proto', 'message M { string a = 1; }', [['message', 'kw'], ['string', 'kw']]],
  ['r', 'f <- function(x) x + 1', [['function', 'kw'], ['1', 'num']]],
  ['asm', '_start:\n  mov eax, 1', [['_start:', 'fn'], ['mov', 'kw']]],
  ['matlab', '% c\nfunction y = f(x)', [['% c', 'com'], ['function', 'kw']]],
  ['jsonc', '{\n  // c\n  "a": 1\n}', [['// c', 'com'], ['"a"', 'attr']]],
  ['vue', '<div class="x">hi</div>', [['&lt;div', 'tag'], ['class', 'attr']]],
  ['scss', '$c: red;\n.a { color: $c; }', [['$c', 'attr'], ['.a', 'typ']]],
]
for (const [lang, code, tokens] of LANGS) {
  const html = await render('```' + lang + '\n' + code + '\n```')
  const missing = tokens.filter(([t, k]) => !html.includes(lit(t, k))).map(([t, k]) => `${t}→${k}`)
  check(`highlighting: ${lang}${missing.length ? ' — ' + missing.join(', ') : ''}`, missing.length === 0)
}
// prose must not be lit up like code
out = await render('```text\njust "plain" words 123\n```')
check('text/plain blocks are not highlighted', !out.includes('<span style="color:'))
// names that read wrong when merely uppercased get a proper label
out = await render('```cpp\nint x;\n```')
check('cpp header reads C++', out.includes('>C++</span>'))
out = await render('```cs\nint x;\n```')
check('cs header reads C#', out.includes('>C#</span>'))
// an unknown language still gets the generic pass, not a crash
out = await render('```wobblescript\n// c\n"s" 42\n```')
check('unknown language falls back to generic rules', out.includes(lit('// c', 'com')) && out.includes(lit('42', 'num')))

console.log(failed === 0 ? `ALL ${passed} MARKDOWN CHECKS PASSED` : `${failed} FAILED, ${passed} passed`)
await browser.close()
process.exit(failed === 0 ? 0 : 1)
