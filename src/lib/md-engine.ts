// Markdown render engine — outputs HTML strings with inline styles (dark theme)
export interface RenderOptions {
  accent?: string
  colorfulHeadings?: boolean
}

interface ResolvedOptions {
  accent: string
  colorfulHeadings: boolean
}

type Rule = [RegExp, string]

const MONO = "'JetBrains Mono', ui-monospace, monospace"
const SYN = {
  kw: '#b48eff',
  str: '#7fd88f',
  num: '#f2a45c',
  com: '#5b6478',
  fn: '#6fb3ff',
  typ: '#5fd4d0',
  tag: '#8b9dff',
  attr: '#e2b55e',
  punc: '#8b93a7',
}
const CALLOUTS: Record<string, { c: string; icon: string; label: string }> = {
  NOTE: { c: '#7c9eff', icon: 'ℹ', label: 'Note' },
  TIP: { c: '#7fd88f', icon: '✦', label: 'Tip' },
  IMPORTANT: { c: '#b48eff', icon: '❗', label: 'Important' },
  WARNING: { c: '#f2c14e', icon: '⚠', label: 'Warning' },
  CAUTION: { c: '#f27c7c', icon: '✕', label: 'Caution' },
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

// block javascript:/data:/vbscript: URLs — matters for imported/shared documents
function safeHref(url: string): string {
  return /^\s*(?:javascript|data|vbscript)\s*:/i.test(url) ? '#' : url
}

// GitHub-style heading slugs so [TOC links](#like-this) scroll to their section
let usedSlugs: Map<string, number>
function slugify(text: string): string {
  const base =
    text
      .toLowerCase()
      .trim()
      .replace(/[`*_~=$[\]()!<>&#'".,:;?/\\]/g, '')
      .replace(/\s+/g, '-') || 'section'
  const n = usedSlugs.get(base) ?? 0
  usedSlugs.set(base, n + 1)
  return n === 0 ? base : `${base}-${n}`
}
function span(t: string, c: string): string {
  return `<span style="color:${c}">${t}</span>`
}

// footnote keys may contain spaces, which are invalid in URL fragments — the
// same transform must produce both the href and the id or anchors never resolve
function fnId(id: string): string {
  return id.replace(/\s+/g, '-')
}

// reference-style link definitions ([label]: url), collected per render
let refDefs: Map<string, string>

// ---------- syntax highlighting ----------
const KW: Record<string, string> = {
  js: 'const let var function return if else for while do switch case break continue new class extends super import export from default async await try catch finally throw typeof instanceof in of this yield static get set delete void null undefined true false',
  py: 'def return if elif else for while in not and or is None True False import from as class try except finally raise with lambda pass break continue global nonlocal yield assert del async await',
  sql: 'select from where insert into values update set delete create table drop alter join left right inner outer on group by order having limit as and or not null primary key distinct count sum avg min max',
  rust: 'fn let mut const if else match for while loop impl struct enum trait pub use mod return self Self true false Some None Ok Err async await move ref where type dyn box',
  go: 'func var const if else for range return package import type struct interface map chan go defer select switch case break continue true false nil',
}
KW.ts = KW.js + ' interface type enum implements readonly public private protected namespace declare keyof as any string number boolean unknown never'

function words(s: string): RegExp {
  return new RegExp('\\b(?:' + s.trim().split(/\s+/).join('|') + ')\\b', 'g')
}

function rulesFor(lang?: string): Rule[] {
  const l = (lang || '').toLowerCase()
  if (['js', 'jsx', 'javascript', 'ts', 'tsx', 'typescript'].includes(l))
    return [
      [/\/\/[^\n]*/g, SYN.com],
      [/\/\*[\s\S]*?\*\//g, SYN.com],
      [/`(?:\\.|[^`\\])*`|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g, SYN.str],
      [/\b\d[\d_]*(?:\.\d+)?\b/g, SYN.num],
      [words(l[0] === 't' ? KW.ts : KW.js), SYN.kw],
      [/\b[A-Z][A-Za-z0-9_]*\b/g, SYN.typ],
      [/[A-Za-z_$][\w$]*(?=\s*\()/g, SYN.fn],
    ]
  if (['py', 'python'].includes(l))
    return [
      [/#[^\n]*/g, SYN.com],
      [/"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g, SYN.str],
      [/\b\d[\d_]*(?:\.\d+)?\b/g, SYN.num],
      [words(KW.py), SYN.kw],
      [/\b[A-Z][A-Za-z0-9_]*\b/g, SYN.typ],
      [/[A-Za-z_]\w*(?=\s*\()/g, SYN.fn],
    ]
  if (['html', 'xml', 'svg'].includes(l))
    return [
      [/<!--[\s\S]*?-->/g, SYN.com],
      [/<\/?[a-zA-Z][\w-]*/g, SYN.tag],
      [/\/?>/g, SYN.tag],
      [/"[^"]*"|'[^']*'/g, SYN.str],
      [/[a-zA-Z-]+(?==)/g, SYN.attr],
    ]
  if (['css', 'scss'].includes(l))
    return [
      [/\/\*[\s\S]*?\*\//g, SYN.com],
      [/"[^"]*"|'[^']*'/g, SYN.str],
      [/#[0-9a-fA-F]{3,8}\b|\b\d+(?:\.\d+)?(?:px|em|rem|%|vh|vw|s|ms|fr|deg)?\b/g, SYN.num],
      [/[.#][A-Za-z_-][\w-]*/g, SYN.typ],
      [/[a-z-]+(?=\s*:)/g, SYN.attr],
      [/@[a-z-]+/g, SYN.kw],
    ]
  if (l === 'json')
    return [
      [/"(?:\\.|[^"\\])*"(?=\s*:)/g, SYN.attr],
      [/"(?:\\.|[^"\\])*"/g, SYN.str],
      [/\b-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b/g, SYN.num],
      [/\b(?:true|false|null)\b/g, SYN.kw],
    ]
  if (['bash', 'sh', 'shell', 'zsh'].includes(l))
    return [
      [/#[^\n]*/g, SYN.com],
      [/"(?:\\.|[^"\\])*"|'[^']*'/g, SYN.str],
      [/\$\w+|\$\{[^}]*\}/g, SYN.attr],
      [/\b(?:cd|ls|echo|export|npm|npx|yarn|pnpm|git|sudo|mkdir|rm|cp|mv|cat|grep|curl|source|if|then|else|fi|for|do|done|function)\b/g, SYN.kw],
      [/^[a-z][\w-]*/gm, SYN.fn],
    ]
  if (l === 'sql')
    return [
      [/--[^\n]*/g, SYN.com],
      [/'[^']*'/g, SYN.str],
      [/\b\d+(?:\.\d+)?\b/g, SYN.num],
      [new RegExp('\\b(?:' + KW.sql.trim().split(/\s+/).map((w) => w.toUpperCase() + '|' + w).join('|') + ')\\b', 'g'), SYN.kw],
    ]
  if (['rust', 'rs'].includes(l))
    return [
      [/\/\/[^\n]*/g, SYN.com],
      [/"(?:\\.|[^"\\])*"/g, SYN.str],
      [/\b\d[\d_]*(?:\.\d+)?\b/g, SYN.num],
      [words(KW.rust), SYN.kw],
      [/\b[A-Z][A-Za-z0-9_]*\b/g, SYN.typ],
      [/[a-z_]\w*(?=\s*[(!])/g, SYN.fn],
    ]
  if (['go', 'golang'].includes(l))
    return [
      [/\/\/[^\n]*/g, SYN.com],
      [/`[^`]*`|"(?:\\.|[^"\\])*"/g, SYN.str],
      [/\b\d[\d_]*(?:\.\d+)?\b/g, SYN.num],
      [words(KW.go), SYN.kw],
      [/\b[A-Z][A-Za-z0-9_]*\b/g, SYN.typ],
      [/[a-zA-Z_]\w*(?=\s*\()/g, SYN.fn],
    ]
  return [
    [/(?:\/\/|#)[^\n]*/g, SYN.com],
    [/"[^"\n]*"|'[^'\n]*'/g, SYN.str],
    [/\b\d+(?:\.\d+)?\b/g, SYN.num],
  ]
}

export function highlight(code: string, lang?: string): string {
  const rules = rulesFor(lang)
  // each rule's next match at or after the cursor is cached and only re-searched
  // once the cursor passes it, so every regex scans the code once overall —
  // without this, large code blocks are re-scanned from every character
  const next: (RegExpExecArray | null | undefined)[] = new Array(rules.length)
  let out = ''
  let i = 0
  while (i < code.length) {
    let hit: string | null = null
    let color: string | null = null
    for (let r = 0; r < rules.length; r++) {
      let m = next[r]
      if (m === undefined || (m && m.index < i)) {
        const re = rules[r][0]
        re.lastIndex = i
        m = re.exec(code)
        next[r] = m
      }
      if (m && m.index === i) {
        hit = m[0]
        color = rules[r][1]
        next[r] = undefined // consumed — re-search past it on the next lookup
        break
      }
    }
    if (hit && color) {
      out += span(esc(hit), color)
      i += hit.length
    } else {
      out += esc(code[i])
      i++
    }
  }
  return out
}

// ---------- lightweight TeX ----------
const GREEK: Record<string, string> = {
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', zeta: 'ζ', eta: 'η', theta: 'θ',
  lambda: 'λ', mu: 'μ', pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ', phi: 'φ', chi: 'χ', psi: 'ψ',
  omega: 'ω', Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Pi: 'Π', Sigma: 'Σ', Phi: 'Φ',
  Psi: 'Ψ', Omega: 'Ω', infty: '∞', partial: '∂', nabla: '∇', sum: '∑', prod: '∏', int: '∫',
  pm: '±', times: '×', cdot: '·', div: '÷', le: '≤', leq: '≤', ge: '≥', geq: '≥', ne: '≠',
  neq: '≠', approx: '≈', equiv: '≡', to: '→', rightarrow: '→', leftarrow: '←', in: '∈',
  notin: '∉', subset: '⊂', cup: '∪', cap: '∩', forall: '∀', exists: '∃', sqrt: '√',
  ldots: '…', cdots: '⋯', hbar: 'ℏ', ell: 'ℓ',
}

function tex(s: string): string {
  s = esc(s)
  for (let k = 0; k < 4; k++)
    s = s.replace(
      /\\frac\{([^{}]*)\}\{([^{}]*)\}/g,
      '<span style="display:inline-flex;flex-direction:column;text-align:center;vertical-align:-0.5em;font-size:0.82em;line-height:1.25;margin:0 2px"><span style="border-bottom:1px solid currentColor;padding:0 4px">$1</span><span style="padding:0 4px">$2</span></span>',
    )
  s = s.replace(/\\sqrt\{([^{}]*)\}/g, '√<span style="border-top:1px solid currentColor">$1</span>')
  s = s.replace(/\\(?:text|mathrm)\{([^{}]*)\}/g, '<span style="font-style:normal">$1</span>')
  s = s.replace(/\\left|\\right|\\,|\\;|\\!/g, '')
  s = s.replace(/\\([a-zA-Z]+)/g, (_m, w: string) => GREEK[w] || w)
  for (let k = 0; k < 3; k++) {
    s = s.replace(/\^\{([^{}]*)\}/g, '<sup style="font-size:0.72em">$1</sup>').replace(/\^(\S)/g, '<sup style="font-size:0.72em">$1</sup>')
    s = s.replace(/_\{([^{}]*)\}/g, '<sub style="font-size:0.72em">$1</sub>').replace(/_(\S)/g, '<sub style="font-size:0.72em">$1</sub>')
  }
  return s
}

// ---------- inline ----------
// emphasis passes shared by body text and link text (which is stashed before these run)
function emphasize(s: string, o: ResolvedOptions): string {
  s = s.replace(/\*\*\*([^*]+)\*\*\*/g, '<strong><em>$1</em></strong>')
  // bold may contain single *s so the italic pass below can nest inside it
  s = s.replace(/\*\*((?:[^*]|\*(?!\*))+)\*\*/g, '<strong style="color:#f0f3fa;font-weight:600">$1</strong>')
  s = s.replace(/(^|[^*\w])\*([^*\n]+)\*(?!\*)/g, '$1<em>$2</em>')
  s = s.replace(/(^|[^_\w])_([^_\n]+)_(?!\w)/g, '$1<em>$2</em>')
  s = s.replace(/~~([^~]+)~~/g, '<del style="color:#6b7288">$1</del>')
  s = s.replace(/==([^=]+)==/g, `<mark style="background:${o.accent}2e;color:#eef1f9;padding:1px 4px;border-radius:4px">$1</mark>`)
  return s
}

function inline(raw: string, o: ResolvedOptions): string {
  const stash: string[] = []
  const put = (h: string) => {
    stash.push(h)
    return '\uE000' + (stash.length - 1) + '\uE000'
  }
  // strip the private-use stash sentinel from input so typed U+E000 can't hijack placeholders
  let s = esc(raw).replace(/\uE000/g, '')
  // Notion-style chip: neutral translucent background, accent-colored text
  s = s.replace(/`([^`\n]+)`/g, (_m, c: string) =>
    put(`<code style="font-family:${MONO};font-size:0.86em;background:rgba(135,131,120,0.15);color:${o.accent};padding:2px 6px;border-radius:4px">${c}</code>`),
  )
  // Pandoc-style delimiters so dollar amounts ("costs $5 and $10 more") stay
  // plain text: no whitespace just inside either $, and no digit after the close
  s = s.replace(/\$((?=\S)[^$\n]*?[^\s$])\$(?!\d)/g, (_m, t: string) =>
    put(`<span style="font-family:Georgia,serif;font-style:italic;color:#d8def0">${tex(t)}</span>`),
  )
  // URL patterns allow one level of balanced parens for links like /wiki/Foo_(bar)
  s = s.replace(/!\[([^\]]*)\]\(((?:[^()\s]|\([^)\s]*\))+)[^)]*\)/g, (_m, alt: string, src: string) =>
    put(`<img src="${safeHref(src)}" alt="${alt}" style="max-width:100%;border-radius:10px;border:1px solid #232733;margin:8px 0"/>`),
  )
  s = s.replace(/\[\^([^\]]+)\]/g, (_m, id: string) =>
    put(`<sup style="color:${o.accent};font-size:0.75em;font-weight:600"><a href="#fn-${fnId(id)}" style="color:inherit;text-decoration:none">[${id}]</a></sup>`),
  )
  s = s.replace(/\[([^\]]+)\]\(((?:[^()\s]|\([^)\s]*\))+)(?:\s+&quot;[^&]*&quot;)?\)/g, (_m, txt: string, href: string) =>
    put(`<a href="${safeHref(href)}" style="color:${o.accent};text-decoration:none;border-bottom:1px solid ${o.accent}55">${emphasize(txt, o)}</a>`),
  )
  // reference-style links/images: ![alt][ref], [text][ref], [text][] and
  // shortcut [ref] — resolved against definitions collected in renderMarkdown;
  // undefined references stay literal text
  s = s.replace(/!\[([^\]]*)\]\[([^\]]*)\]/g, (m, alt: string, ref: string) => {
    const url = refDefs.get((ref || alt).toLowerCase())
    if (url === undefined) return m
    return put(`<img src="${safeHref(esc(url))}" alt="${alt}" style="max-width:100%;border-radius:10px;border:1px solid #232733;margin:8px 0"/>`)
  })
  s = s.replace(/\[([^\]]+)\](?:\[([^\]]*)\])?(?!\()/g, (m, txt: string, ref: string | undefined) => {
    const url = refDefs.get((ref || txt).toLowerCase())
    if (url === undefined) return m
    return put(`<a href="${safeHref(esc(url))}" style="color:${o.accent};text-decoration:none;border-bottom:1px solid ${o.accent}55">${emphasize(txt, o)}</a>`)
  })
  s = s.replace(/(^|[\s(])((?:https?:\/\/)(?:[^\s<()]|\([^\s<()]*\))+)/g, (_m, p: string, url: string) =>
    p + put(`<a href="${url}" style="color:${o.accent};text-decoration:none;border-bottom:1px solid ${o.accent}55">${url}</a>`),
  )
  s = emphasize(s, o)
  s = s.replace(/\uE000(\d+)\uE000/g, (_m, i: string) => stash[+i])
  return s
}

// ---------- blocks ----------
const H_COLORS = ['#f2f5fb', '#dfe6f5', '#c9d4ec', '#b6c3de', '#a8b4d0', '#9aa6c2']

function headingHtml(level: number, text: string, o: ResolvedOptions): string {
  const sizes = [34, 26, 21, 18, 16, 15]
  const colorful = o.colorfulHeadings !== false
  const color = colorful && level >= 2 ? (o.accent && level === 2 ? '#e6ebf7' : H_COLORS[level - 1]) : H_COLORS[level - 1]
  const hash = colorful
    ? `<span style="color:${o.accent};opacity:0.85;font-weight:500;margin-right:10px;font-family:${MONO};font-size:0.7em;vertical-align:2px">${'#'.repeat(level)}</span>`
    : ''
  const border = level <= 2 ? `border-bottom:1px solid #222839;padding-bottom:${level === 1 ? 12 : 8}px;` : ''
  return `<h${level} id="${slugify(text)}" style="font-size:${sizes[level - 1]}px;font-weight:${level === 1 ? 700 : 600};color:${color};margin:${level === 1 ? '8px' : '34px'} 0 14px;line-height:1.25;letter-spacing:${level === 1 ? '-0.02em' : '-0.01em'};${border}">${hash}${inline(text, o)}</h${level}>`
}

function codeBlockHtml(code: string, lang: string, o: ResolvedOptions): string {
  const isMermaid = (lang || '').toLowerCase() === 'mermaid'
  if (isMermaid) {
    // data-mermaid carries the source; a runtime pass swaps this placeholder for the rendered SVG
    return `<div data-mermaid="${esc(code)}" style="margin:18px 0;border:1px dashed #33405c;border-radius:12px;background:repeating-linear-gradient(-45deg,#12151d,#12151d 12px,#141824 12px,#141824 24px);padding:20px 22px"><div style="font-family:${MONO};font-size:11px;letter-spacing:0.14em;color:${o.accent};margin-bottom:12px">◇ MERMAID DIAGRAM</div><pre style="margin:0;font-family:${MONO};font-size:13px;line-height:1.7;color:#8b93a7;white-space:pre-wrap">${esc(code)}</pre></div>`
  }
  const label = lang
    ? `<div style="display:flex;justify-content:space-between;align-items:center;padding:9px 18px;border-bottom:1px solid #1f2536"><span style="font-family:${MONO};font-size:11px;letter-spacing:0.12em;color:#6b7288;text-transform:uppercase">${esc(lang)}</span><span style="display:flex;gap:6px"><span style="width:9px;height:9px;border-radius:50%;background:#2a3147;display:inline-block"></span><span style="width:9px;height:9px;border-radius:50%;background:#2a3147;display:inline-block"></span><span style="width:9px;height:9px;border-radius:50%;background:${o.accent}66;display:inline-block"></span></span></div>`
    : ''
  return `<div style="margin:18px 0;border:1px solid #1f2536;border-radius:12px;background:#0b0e14;overflow:hidden">${label}<pre style="margin:0;padding:16px 18px;overflow-x:auto;font-family:${MONO};font-size:13.5px;line-height:1.75;color:#c7cfe2">${highlight(code, lang)}</pre></div>`
}

function tableHtml(rows: string[][], aligns: string[], o: ResolvedOptions): string {
  const th = rows[0]
    .map((c, i) => `<th style="text-align:${aligns[i] || 'left'};padding:10px 16px;font-size:12.5px;letter-spacing:0.06em;text-transform:uppercase;color:${o.accent};font-weight:600;border-bottom:1px solid #2a3147;font-family:${MONO}">${inline(c, o)}</th>`)
    .join('')
  const body = rows
    .slice(1)
    .map((r, ri) => `<tr style="background:${ri % 2 ? '#12151e' : 'transparent'}">${r.map((c, i) => `<td style="text-align:${aligns[i] || 'left'};padding:10px 16px;font-size:14.5px;color:#c7cfe2;border-bottom:1px solid #1b2130">${inline(c, o)}</td>`).join('')}</tr>`)
    .join('')
  return `<div style="margin:18px 0;border:1px solid #1f2536;border-radius:12px;overflow:auto"><table style="border-collapse:collapse;width:100%;background:#0e1119"><thead><tr style="background:#12151e">${th}</tr></thead><tbody>${body}</tbody></table></div>`
}

export function renderMarkdown(src: string, opts?: RenderOptions): string {
  const o: ResolvedOptions = { accent: '#7c9eff', colorfulHeadings: true, ...opts }
  usedSlugs = new Map()
  refDefs = new Map()
  const footnotes: Record<string, string> = {}
  const lines = src
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .filter((l) => {
      const m = l.match(/^\[\^([^\]]+)\]:\s+(.*)$/)
      if (m) {
        // key is escaped so it matches the ids produced by inline() (which escapes first)
        footnotes[esc(m[1])] = m[2]
        return false
      }
      // link definition: keys escaped+lowercased to match inline()'s post-esc lookups
      const ref = l.match(/^\s{0,3}\[([^\]]+)\]:\s*(\S+)(?:\s+(?:"[^"]*"|'[^']*'|\([^)]*\)))?\s*$/)
      if (ref && ref[1][0] !== '^') {
        refDefs.set(esc(ref[1]).toLowerCase(), ref[2])
        return false
      }
      return true
    })
  let html = blocks(lines, o)
  const fnKeys = Object.keys(footnotes)
  if (fnKeys.length) {
    html += `<div style="margin-top:36px;padding-top:16px;border-top:1px solid #222839">${fnKeys.map((k) => `<div id="fn-${fnId(k)}" style="font-size:13px;color:#8b93a7;margin:6px 0;line-height:1.6"><span style="color:${o.accent};font-family:${MONO};margin-right:8px">[${k}]</span>${inline(footnotes[k], o)}</div>`).join('')}</div>`
  }
  return html
}

// recursion guard: pathological input (thousands of nested `>`s) must degrade to
// literal text instead of overflowing the call stack — the crash would persist
// into every reload since the doc is already saved
const MAX_DEPTH = 32

function blocks(lines: string[], o: ResolvedOptions, depth = 0): string {
  let out = ''
  let i = 0
  const P = 'font-size:15.5px;line-height:1.8;color:#c7cfe2;margin:12px 0;text-wrap:pretty'
  while (i < lines.length) {
    const line = lines[i]
    if (!line.trim()) {
      i++
      continue
    }
    let m: RegExpMatchArray | null
    if ((m = line.match(/^(#{1,6})\s+(.*)/))) {
      out += headingHtml(m[1].length, m[2].replace(/\s#+\s*$/, ''), o)
      i++
      continue
    }
    if (/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
      out += `<hr style="border:none;height:1px;background:linear-gradient(90deg,#2a3147,transparent);margin:28px 0"/>`
      i++
      continue
    }
    if ((m = line.match(/^```(\S*)/))) {
      const lang = m[1]
      const buf: string[] = []
      i++
      while (i < lines.length && !/^```/.test(lines[i])) {
        buf.push(lines[i])
        i++
      }
      i++
      out += codeBlockHtml(buf.join('\n'), lang, o)
      continue
    }
    if (/^\$\$\s*$/.test(line)) {
      const buf: string[] = []
      i++
      while (i < lines.length && !/^\$\$\s*$/.test(lines[i])) {
        buf.push(lines[i])
        i++
      }
      i++
      out += `<div style="margin:22px 0;padding:20px;text-align:center;font-family:Georgia,serif;font-style:italic;font-size:19px;color:#e2e7f4;background:#10131c;border:1px solid #1f2536;border-radius:12px">${tex(buf.join(' '))}</div>`
      continue
    }
    if (depth < MAX_DEPTH && /^\s*>/.test(line)) {
      const buf: string[] = []
      while (i < lines.length && /^\s*>/.test(lines[i])) {
        buf.push(lines[i].replace(/^\s*>\s?/, ''))
        i++
      }
      const cm = buf[0] && buf[0].match(/^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*(.*)/)
      if (cm) {
        const t = CALLOUTS[cm[1]]
        const rest = [cm[2], ...buf.slice(1)].filter(Boolean)
        out += `<div style="margin:18px 0;border:1px solid ${t.c}33;background:${t.c}0f;border-radius:12px;padding:14px 18px"><div style="display:flex;align-items:center;gap:8px;font-weight:600;font-size:13.5px;color:${t.c};margin-bottom:${rest.length ? '6px' : '0'}"><span>${t.icon}</span>${t.label}</div>${rest.length ? `<div style="font-size:14.5px;line-height:1.7;color:#c7cfe2">${blocks(rest, o, depth + 1)}</div>` : ''}</div>`
      } else {
        out += `<blockquote style="margin:18px 0;padding:4px 22px;border-left:3px solid ${o.accent};background:${o.accent}0d;border-radius:0 10px 10px 0;color:#aab3c9;font-style:italic">${blocks(buf, o, depth + 1)}</blockquote>`
      }
      continue
    }
    if (/^\s*(?:[-*+]|\d+[.)])\s/.test(line)) {
      const buf: string[] = []
      while (i < lines.length && (/^\s*(?:[-*+]|\d+[.)])\s/.test(lines[i]) || /^\s{2,}\S/.test(lines[i]))) {
        buf.push(lines[i])
        i++
      }
      out += listHtml(buf, o)
      continue
    }
    if (/^\s*\|.*\|\s*$/.test(line) && i + 1 < lines.length && /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1])) {
      const rows: string[][] = []
      // \| is an escaped pipe inside a cell, not a column separator
      const parseRow = (l: string) =>
        l
          .trim()
          .replace(/^\|/, '')
          .replace(/(?<!\\)\|$/, '')
          .split(/(?<!\\)\|/)
          .map((c) => c.trim().replace(/\\\|/g, '|'))
      const header = parseRow(line)
      const aligns = parseRow(lines[i + 1]).map((c) => (/^:-+:$/.test(c) ? 'center' : /-+:$/.test(c) ? 'right' : 'left'))
      rows.push(header)
      i += 2
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) {
        rows.push(parseRow(lines[i]))
        i++
      }
      out += tableHtml(rows, aligns, o)
      continue
    }
    // setext heading: a single text line underlined with = (h1) or - (h2)
    if (i + 1 < lines.length && /^\s{0,3}(?:=+|-+)\s*$/.test(lines[i + 1])) {
      out += headingHtml(lines[i + 1].trim().startsWith('=') ? 1 : 2, line.trim(), o)
      i += 2
      continue
    }
    const buf = [line]
    i++
    while (i < lines.length && lines[i].trim() && !/^(#{1,6}\s|```|\s*>|\s*(?:[-*+]|\d+[.)])\s|\s*\|.*\||\$\$|\s*(?:-{3,}|\*{3,}|_{3,})\s*$)/.test(lines[i])) {
      buf.push(lines[i])
      i++
    }
    // a line ending in two+ spaces or a backslash is a hard break; each segment
    // is rendered separately so the break lands between them
    const parts: string[][] = [[]]
    for (const l of buf) {
      const br = /(?:[ \t]{2,}|\\)$/.test(l)
      parts[parts.length - 1].push(br ? l.replace(/(?:[ \t]{2,}|\\)$/, '') : l)
      if (br) parts.push([])
    }
    const body = parts
      .map((p) => p.join(' '))
      .filter((t) => t.trim())
      .map((t) => inline(t, o))
      .join('<br/>')
    out += `<p style="${P}">${body}</p>`
  }
  return out
}

interface ListItem {
  indent: number
  ordered: boolean
  num?: number
  text: string
}

function listHtml(rawLines: string[], o: ResolvedOptions): string {
  const items: ListItem[] = []
  for (const l of rawLines) {
    const m = l.match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/)
    if (m)
      items.push({
        indent: Math.min(MAX_DEPTH, Math.floor(m[1].length / 2)),
        ordered: /\d/.test(m[2]),
        num: /\d/.test(m[2]) ? parseInt(m[2], 10) : undefined,
        text: m[3],
      })
    else if (items.length) items[items.length - 1].text += ' ' + l.trim()
  }
  let idx = 0
  // eslint-disable-next-line no-inner-declarations
  function build(depth: number): string {
    let html = ''
    let ordered: boolean | null = null
    let start = 1 // ordered lists number from their first item's written value
    let group: string[] = []
    const flush = () => {
      if (!group.length) return
      const tag = ordered ? 'ol' : 'ul'
      html += `<${tag} style="margin:10px 0;padding-left:6px;list-style:none">${group.join('')}</${tag}>`
      group = []
    }
    while (idx < items.length && items[idx].indent >= depth) {
      if (items[idx].indent > depth) {
        const sub = build(items[idx].indent)
        // nest inside the text span so the sub-list flows below the text, not beside it in the flex row
        if (group.length) group[group.length - 1] = group[group.length - 1].replace(/<\/span><\/li>$/, sub + '</span></li>')
        else html += sub
        continue
      }
      const it = items[idx]
      if (ordered !== null && it.ordered !== ordered) flush()
      ordered = it.ordered
      const task = it.text.match(/^\[([ xX])\]\s+(.*)$/)
      let marker: string
      let text = it.text
      if (task) {
        const done = task[1] !== ' '
        text = task[2]
        marker = `<span style="display:inline-flex;align-items:center;justify-content:center;width:17px;height:17px;border-radius:5px;flex:none;margin-top:4px;font-size:11px;${done ? `background:${o.accent};color:#0b0e14;font-weight:700` : 'border:1.5px solid #3a445e;color:transparent'}">✓</span>`
        text = done
          ? `<span style="color:#7b849c;text-decoration:line-through;text-decoration-color:#3a445e">${inline(text, o)}</span>`
          : inline(text, o)
      } else if (it.ordered) {
        if (!group.length) start = it.num ?? 1
        const n = start + group.length
        marker = `<span style="color:${o.accent};font-family:${MONO};font-size:12.5px;flex:none;min-width:20px;margin-top:3px;font-weight:600">${n}.</span>`
        text = inline(text, o)
      } else {
        marker = `<span style="color:${o.accent};flex:none;margin-top:1px">•</span>`
        text = inline(text, o)
      }
      group.push(`<li style="display:flex;gap:10px;margin:7px 0;font-size:15.5px;line-height:1.7;color:#c7cfe2">${marker}<span>${text}</span></li>`)
      idx++
    }
    flush()
    return html
  }
  // keep building until every item is consumed — a dedent below the first item's
  // level would otherwise end the top-level build() early and drop the rest
  let out = ''
  while (idx < items.length) out += build(items[idx].indent)
  return out
}
