// Markdown render engine — outputs HTML strings with inline styles (dark theme)
export interface RenderOptions {
  accent?: string
  colorfulHeadings?: boolean
  // interactive copy button on code blocks — only for the live preview, never for PDF export
  copyButton?: boolean
  // render task checkboxes as clickable buttons — live preview only
  taskToggle?: boolean
  // stamp headings with their source line so the outline can address them
  sourceLines?: boolean
}

interface ResolvedOptions {
  accent: string
  colorfulHeadings: boolean
  copyButton: boolean
  taskToggle: boolean
  sourceLines: boolean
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
  del: '#f27c7c',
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

// plain-text version of inline markdown, for accessible labels
function stripInline(s: string): string {
  return s.replace(/[*_~`=]/g, '').replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').trim()
}

// block javascript:/data:/vbscript: URLs — matters for imported/shared documents
function safeHref(url: string): string {
  return /^\s*(?:javascript|data|vbscript)\s*:/i.test(url) ? '#' : url
}

// GitHub-style heading slugs so [TOC links](#like-this) scroll to their section.
// A slugger instance dedupes repeats within a single render.
function createSlugger(): (text: string) => string {
  const used = new Map<string, number>()
  return (text) => {
    const base =
      text
        .toLowerCase()
        .trim()
        .replace(/[`*_~=$[\]()!<>&#'".,:;?/\\]/g, '')
        .replace(/\s+/g, '-') || 'section'
    const n = used.get(base) ?? 0
    used.set(base, n + 1)
    return n === 0 ? base : `${base}-${n}`
  }
}
let slugify: (text: string) => string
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
  py: 'def return if elif else for while in not and or is None True False import from as class try except finally raise with lambda pass break continue global nonlocal yield assert del async await match case',
  sql: 'select from where insert into values update set delete create table drop alter join left right inner outer on group by order having limit as and or not null primary key distinct count sum avg min max',
  rust: 'fn let mut const if else match for while loop impl struct enum trait pub use mod return self Self true false Some None Ok Err async await move ref where type dyn box',
  go: 'func var const if else for range return package import type struct interface map chan go defer select switch case break continue true false nil',
  c: 'auto break case char const continue default do double else enum extern float for goto if inline int long register restrict return short signed sizeof static struct switch typedef union unsigned void volatile while bool true false NULL size_t ssize_t ptrdiff_t int8_t int16_t int32_t int64_t uint8_t uint16_t uint32_t uint64_t',
  cs: 'abstract as async await base bool break byte case catch char checked class const continue decimal default delegate do double else enum event explicit extern false finally fixed float for foreach get goto if implicit in init int interface internal is lock long nameof namespace new null object operator out override params private protected public readonly record ref return sbyte sealed set short sizeof stackalloc static string struct switch this throw true try typeof uint ulong unchecked unsafe ushort using var virtual void volatile when where while yield',
  java: 'abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for goto if implements import instanceof int interface long native new package permits private protected public record return sealed short static strictfp super switch synchronized this throw throws transient try var void volatile while yield true false null',
  kotlin: 'as break by catch class companion const constructor continue crossinline data do dynamic else enum external false final finally for fun get if import in infix init inline inner interface internal is lateinit lazy null object open operator out override package private protected public reified return sealed set super suspend tailrec this throw true try typealias val var vararg when where while',
  swift: 'actor as associatedtype async await break case catch class continue default defer deinit do else enum extension fallthrough false fileprivate final for func guard if import in indirect init inout internal is lazy let mutating nil nonmutating open operator override private protocol public repeat rethrows return self Self static struct subscript super switch throw throws true try typealias var weak where while some Any',
  scala: 'abstract case catch class def do else enum export extends extension false final finally for given if implicit import lazy match new null object override package private protected return sealed super this throw trait true try type using val var while with yield',
  dart: 'abstract as assert async await break case catch class const continue covariant default deferred do dynamic else enum export extends extension external factory false final finally for get hide if implements import in interface is late library mixin new null on operator part required rethrow return sealed set show static super switch sync this throw true try typedef var void while with yield',
  php: 'abstract and array as break callable case catch class clone const continue declare default do echo else elseif empty enum extends final finally fn for foreach function global if implements include include_once instanceof insteadof interface isset list match namespace new null or print private protected public readonly require require_once return static switch throw trait try unset use var while xor yield true false',
  ruby: 'alias and begin break case class def defined? do else elsif end ensure false for if in module next nil not or redo rescue retry return self super then true undef unless until when while yield require require_relative attr_accessor attr_reader attr_writer lambda proc new puts',
  lua: 'and break do else elseif end false for function goto if in local nil not or repeat return then true until while self',
  r: 'if else repeat while function for in next break TRUE FALSE NULL Inf NaN NA library require return',
  perl: 'my our local sub if elsif else unless while until for foreach do last next redo return use no package require and or not eq ne lt gt le ge cmp defined undef print printf say scalar keys values push pop shift unshift split join map grep sort reverse',
  elixir: 'def defp defmodule defstruct defprotocol defimpl defmacro do end if else unless case cond with fn when and or not in nil true false raise rescue after catch throw try receive use import require alias quote unquote',
  haskell: 'module import data type newtype class instance where let in case of if then else do deriving infix infixl infixr foreign forall',
  clojure: 'def defn defmacro defprotocol defrecord deftype let fn if when cond case do loop recur try catch finally throw ns require use import quote true false nil and or not',
  powershell: 'if elseif else switch foreach for while do until break continue return function filter param begin process end try catch finally throw class enum using exit',
  graphql: 'query mutation subscription fragment on type interface union enum input scalar schema extend implements directive repeatable true false null',
  proto: 'syntax package import option message enum service rpc returns repeated optional required reserved oneof map extend stream double float int32 int64 uint32 uint64 sint32 sint64 fixed32 fixed64 sfixed32 sfixed64 bool string bytes',
  hcl: 'resource variable provider module output data locals terraform provisioner backend dynamic for_each count depends_on true false null for in if else',
  zig: 'const var fn pub return if else while for switch break continue defer errdefer try catch struct enum union error test comptime inline export extern packed align volatile orelse unreachable async await suspend resume nosuspend usingnamespace true false null undefined',
  solidity: 'pragma solidity contract interface library function modifier event struct enum mapping address memory storage calldata public private internal external pure view payable returns return if else for while do break continue new delete emit require revert assert constructor receive fallback using is import indexed immutable constant override virtual abstract try catch unchecked',
  matlab: 'function end if elseif else switch case otherwise for while break continue return try catch global persistent classdef properties methods events arguments',
  batch: 'if else for in do goto call exit set setlocal endlocal echo rem pause shift not exist defined errorlevel',
}
KW.ts = KW.js + ' interface type enum implements readonly public private protected namespace declare keyof as any string number boolean unknown never satisfies'
KW.cpp =
  KW.c +
  ' class namespace template typename public private protected virtual override final new delete this using friend operator explicit constexpr consteval constinit noexcept nullptr try catch throw static_cast dynamic_cast const_cast reinterpret_cast decltype mutable thread_local co_await co_return co_yield concept requires export import module static_assert alignas alignof'
KW.objc = KW.c + ' id nil Nil BOOL YES NO SEL IMP instancetype self super nonatomic atomic strong weak copy assign retain readonly readwrite'
KW.groovy = KW.java + ' def it as in with trait'

function words(s: string): RegExp {
  return new RegExp('\\b(?:' + s.trim().split(/\s+/).join('|') + ')\\b', 'g')
}

// case-insensitive keyword list that still respects word boundaries
function wordsI(s: string): RegExp {
  return new RegExp('\\b(?:' + s.trim().split(/\s+/).join('|') + ')\\b', 'gi')
}

// shared fragments — the highlighter always sets lastIndex before each exec, so
// reusing regex objects across languages is safe
const C_COMMENTS: Rule[] = [
  [/\/\/[^\n]*/g, SYN.com],
  [/\/\*[\s\S]*?\*\//g, SYN.com],
]
const HASH_COMMENT: Rule = [/#[^\n]*/g, SYN.com]
const QUOTED: Rule = [/"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g, SYN.str]
const C_NUMBER: Rule = [
  /\b0[xXbBoO][0-9a-fA-F_]+[uUlLfF]*\b|\b\d[\d_]*(?:\.\d*)?(?:[eE][+-]?\d+)?[uUlLfFdD]*\b/g,
  SYN.num,
]
const CAP_TYPE: Rule = [/\b[A-Z][A-Za-z0-9_]*\b/g, SYN.typ]
const FN_CALL: Rule = [/[A-Za-z_]\w*(?=\s*\()/g, SYN.fn]

// curly-brace family: same shape, different keyword list and a few extras
function cFamily(kw: string, extra: Rule[] = []): Rule[] {
  return [...extra, ...C_COMMENTS, QUOTED, C_NUMBER, [words(kw), SYN.kw], CAP_TYPE, FN_CALL]
}

const RULES: Record<string, Rule[]> = {
  js: [
    ...C_COMMENTS,
    [/`(?:\\.|[^`\\])*`|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g, SYN.str],
    [/\b\d[\d_]*(?:\.\d+)?\b/g, SYN.num],
    [words(KW.js), SYN.kw],
    CAP_TYPE,
    [/[A-Za-z_$][\w$]*(?=\s*\()/g, SYN.fn],
  ],
  ts: [
    ...C_COMMENTS,
    [/`(?:\\.|[^`\\])*`|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g, SYN.str],
    [/\b\d[\d_]*(?:\.\d+)?\b/g, SYN.num],
    [words(KW.ts), SYN.kw],
    CAP_TYPE,
    [/[A-Za-z_$][\w$]*(?=\s*\()/g, SYN.fn],
  ],
  py: [
    HASH_COMMENT,
    [/"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g, SYN.str],
    [/\b\d[\d_]*(?:\.\d+)?\b/g, SYN.num],
    [words(KW.py), SYN.kw],
    [/@[\w.]+/g, SYN.attr],
    CAP_TYPE,
    FN_CALL,
  ],
  html: [
    [/<!--[\s\S]*?-->/g, SYN.com],
    [/<\/?[a-zA-Z][\w-]*/g, SYN.tag],
    [/\/?>/g, SYN.tag],
    [/"[^"]*"|'[^']*'/g, SYN.str],
    [/[a-zA-Z-]+(?==)/g, SYN.attr],
  ],
  css: [
    [/\/\*[\s\S]*?\*\//g, SYN.com],
    [/"[^"]*"|'[^']*'/g, SYN.str],
    [/#[0-9a-fA-F]{3,8}\b|\b\d+(?:\.\d+)?(?:px|em|rem|%|vh|vw|s|ms|fr|deg)?\b/g, SYN.num],
    [/[.#][A-Za-z_-][\w-]*/g, SYN.typ],
    [/[a-z-]+(?=\s*:)/g, SYN.attr],
    [/@[a-z-]+/g, SYN.kw],
    [/\$[\w-]+|--[\w-]+/g, SYN.attr],
  ],
  json: [
    [/"(?:\\.|[^"\\])*"(?=\s*:)/g, SYN.attr],
    [/"(?:\\.|[^"\\])*"/g, SYN.str],
    [/\b-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b/g, SYN.num],
    [/\b(?:true|false|null)\b/g, SYN.kw],
    // jsonc/json5 comments; plain JSON simply never contains them
    ...C_COMMENTS,
  ],
  bash: [
    HASH_COMMENT,
    [/"(?:\\.|[^"\\])*"|'[^']*'/g, SYN.str],
    [/\$\w+|\$\{[^}]*\}|\$\([^)]*\)/g, SYN.attr],
    [
      /\b(?:cd|ls|echo|export|npm|npx|yarn|pnpm|git|sudo|mkdir|rm|cp|mv|cat|grep|sed|awk|curl|wget|tar|chmod|chown|kill|ps|ssh|scp|docker|kubectl|make|source|alias|read|test|if|then|elif|else|fi|for|while|until|do|done|case|esac|function|return|local|exit|trap|set|unset)\b/g,
      SYN.kw,
    ],
    [/^[a-z][\w-]*/gm, SYN.fn],
  ],
  sql: [
    [/--[^\n]*/g, SYN.com],
    [/\/\*[\s\S]*?\*\//g, SYN.com],
    [/'[^']*'/g, SYN.str],
    [/\b\d+(?:\.\d+)?\b/g, SYN.num],
    [wordsI(KW.sql), SYN.kw],
  ],
  rust: [
    ...C_COMMENTS,
    [/r#*"[\s\S]*?"#*|"(?:\\.|[^"\\])*"/g, SYN.str],
    [/\b\d[\d_]*(?:\.\d+)?\b/g, SYN.num],
    [words(KW.rust), SYN.kw],
    [/#!?\[[^\]]*\]/g, SYN.attr],
    CAP_TYPE,
    [/[a-z_]\w*(?=\s*[(!])/g, SYN.fn],
  ],
  go: [
    ...C_COMMENTS,
    [/`[^`]*`|"(?:\\.|[^"\\])*"/g, SYN.str],
    [/\b\d[\d_]*(?:\.\d+)?\b/g, SYN.num],
    [words(KW.go), SYN.kw],
    CAP_TYPE,
    [/[a-zA-Z_]\w*(?=\s*\()/g, SYN.fn],
  ],
  // C and friends: the preprocessor and include paths come first
  c: cFamily(KW.c, [
    [/^[ \t]*#[ \t]*\w+/gm, SYN.kw],
    [/(?<=#[ \t]*include[ \t]*)<[^>\n]*>/g, SYN.str],
  ]),
  cpp: cFamily(KW.cpp, [
    [/^[ \t]*#[ \t]*\w+/gm, SYN.kw],
    [/(?<=#[ \t]*include[ \t]*)<[^>\n]*>/g, SYN.str],
    [/R"([^(\s]*)\([\s\S]*?\)\1"/g, SYN.str],
  ]),
  objc: cFamily(KW.objc, [
    [/^[ \t]*#[ \t]*\w+/gm, SYN.kw],
    [/(?<=#[ \t]*import[ \t]*|#[ \t]*include[ \t]*)<[^>\n]*>/g, SYN.str],
    [/@[a-zA-Z_]\w*/g, SYN.kw],
    [/@"(?:\\.|[^"\\\n])*"/g, SYN.str],
  ]),
  cs: cFamily(KW.cs, [[/^[ \t]*#[ \t]*\w+/gm, SYN.kw], [/\$?@?"(?:""|\\.|[^"\\])*"/g, SYN.str], [/\[[A-Z]\w*(?:\([^)]*\))?\]/g, SYN.attr]]),
  java: cFamily(KW.java, [[/@[A-Za-z_]\w*/g, SYN.attr]]),
  kotlin: cFamily(KW.kotlin, [[/"""[\s\S]*?"""/g, SYN.str], [/@[A-Za-z_]\w*/g, SYN.attr]]),
  swift: cFamily(KW.swift, [[/"""[\s\S]*?"""/g, SYN.str], [/@[A-Za-z_]\w*|#[A-Za-z_]\w*/g, SYN.attr]]),
  scala: cFamily(KW.scala, [[/"""[\s\S]*?"""/g, SYN.str], [/@[A-Za-z_]\w*/g, SYN.attr]]),
  dart: cFamily(KW.dart, [[/@[A-Za-z_]\w*/g, SYN.attr]]),
  groovy: cFamily(KW.groovy, [[/"""[\s\S]*?"""|'''[\s\S]*?'''/g, SYN.str], [/@[A-Za-z_]\w*/g, SYN.attr]]),
  zig: cFamily(KW.zig, [[/@[a-zA-Z_]\w*/g, SYN.fn], [/\\\\[^\n]*/g, SYN.str]]),
  solidity: cFamily(KW.solidity, [[/\b(?:uint|int|bytes|fixed|ufixed)\d*\b/g, SYN.typ]]),
  proto: cFamily(KW.proto),
  php: [
    ...C_COMMENTS,
    HASH_COMMENT,
    [/<\?php|<\?=|\?>/g, SYN.tag],
    [/<<<'?\w+'?[\s\S]*?\n\s*\w+;/g, SYN.str],
    QUOTED,
    C_NUMBER,
    [words(KW.php), SYN.kw],
    [/\$\w+/g, SYN.attr],
    CAP_TYPE,
    FN_CALL,
  ],
  ruby: [
    HASH_COMMENT,
    [/=begin[\s\S]*?=end/g, SYN.com],
    [/%[wiqQ]?[[({][\s\S]*?[\])}]|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g, SYN.str],
    [/\b\d[\d_]*(?:\.\d+)?\b/g, SYN.num],
    [words(KW.ruby), SYN.kw],
    [/:[A-Za-z_]\w*[?!]?/g, SYN.typ],
    [/[@$]{1,2}\w+/g, SYN.attr],
    CAP_TYPE,
    FN_CALL,
  ],
  lua: [
    [/--\[\[[\s\S]*?\]\]|--[^\n]*/g, SYN.com],
    [/\[\[[\s\S]*?\]\]|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g, SYN.str],
    [/\b\d[\d_]*(?:\.\d+)?\b/g, SYN.num],
    [words(KW.lua), SYN.kw],
    CAP_TYPE,
    FN_CALL,
  ],
  r: [HASH_COMMENT, QUOTED, [/\b\d+(?:\.\d+)?[Li]?\b/g, SYN.num], [words(KW.r), SYN.kw], FN_CALL],
  perl: [
    HASH_COMMENT,
    [/=\w+[\s\S]*?=cut/g, SYN.com],
    [/qw?[[({][\s\S]*?[\])}]|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g, SYN.str],
    [/\b\d+(?:\.\d+)?\b/g, SYN.num],
    [words(KW.perl), SYN.kw],
    [/[$@%]\w+/g, SYN.attr],
    FN_CALL,
  ],
  elixir: [
    HASH_COMMENT,
    [/"""[\s\S]*?"""|"(?:\\.|[^"\\\n])*"/g, SYN.str],
    [/\b\d[\d_]*(?:\.\d+)?\b/g, SYN.num],
    [words(KW.elixir), SYN.kw],
    [/:[A-Za-z_]\w*[?!]?|@[a-z_]\w*/g, SYN.typ],
    CAP_TYPE,
    FN_CALL,
  ],
  haskell: [
    [/--[^\n]*/g, SYN.com],
    [/\{-[\s\S]*?-\}/g, SYN.com],
    [/"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])'/g, SYN.str],
    [/\b\d+(?:\.\d+)?\b/g, SYN.num],
    [words(KW.haskell), SYN.kw],
    [/::|->|<-|=>|\|/g, SYN.punc],
    CAP_TYPE,
  ],
  clojure: [
    [/;[^\n]*/g, SYN.com],
    [/"(?:\\.|[^"\\])*"/g, SYN.str],
    [/\b\d+(?:\.\d+)?\b/g, SYN.num],
    [words(KW.clojure), SYN.kw],
    [/:[\w/.-]+/g, SYN.typ],
    [/[()[\]{}]/g, SYN.punc],
  ],
  powershell: [
    [/<#[\s\S]*?#>|#[^\n]*/g, SYN.com],
    [/@"[\s\S]*?"@|@'[\s\S]*?'@|"(?:`.|[^"`])*"|'[^']*'/g, SYN.str],
    [/\b\d+(?:\.\d+)?\b/g, SYN.num],
    [wordsI(KW.powershell), SYN.kw],
    [/\$[\w:]+/g, SYN.attr],
    [/-[A-Za-z]\w+/g, SYN.typ],
    [/\b[A-Z][a-z]+-[A-Z]\w+/g, SYN.fn],
  ],
  batch: [
    [/^[ \t]*(?:rem|::)[^\n]*/gim, SYN.com],
    [/"[^"\n]*"/g, SYN.str],
    [/%~?\w+%?|%%\w/g, SYN.attr],
    [/\b\d+\b/g, SYN.num],
    [wordsI(KW.batch), SYN.kw],
    [/^[ \t]*:[\w.-]+/gm, SYN.fn],
  ],
  yaml: [
    HASH_COMMENT,
    // a key is the first token on a line (optionally after a "- ") before its colon
    [/(?<=^[ \t]*(?:-[ \t]+)?)(?:"(?:\\.|[^"\\])*"|'[^']*'|[\w.$/@+-]+)(?=[ \t]*:(?:[ \t]|$))/gm, SYN.attr],
    [/"(?:\\.|[^"\\])*"|'(?:''|[^'])*'/g, SYN.str],
    [/\b(?:true|false|null|yes|no|on|off)\b/gi, SYN.kw],
    [/\b\d[\d_]*(?:\.\d+)?\b/g, SYN.num],
    [/[&*][\w-]+|!!?[\w/]+/g, SYN.typ],
    [/^(?:---|\.\.\.)[ \t]*$/gm, SYN.punc],
    [/^[ \t]*-(?=[ \t]|$)/gm, SYN.punc],
    [/[|>][+-]?$/gm, SYN.punc],
  ],
  toml: [
    [/[#;][^\n]*/g, SYN.com],
    [/^[ \t]*\[\[?[^\]\n]*\]\]?/gm, SYN.typ],
    [/(?<=^[ \t]*)[\w.$"'-]+(?=[ \t]*=)/gm, SYN.attr],
    [/"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\])*"|'[^']*'/g, SYN.str],
    [/\b(?:true|false)\b/g, SYN.kw],
    [/\b\d{4}-\d{2}-\d{2}(?:[T ][\d:.+Z-]*)?|\b\d[\d_]*(?:\.\d+)?\b/g, SYN.num],
  ],
  dockerfile: [
    HASH_COMMENT,
    [
      /^[ \t]*(?:FROM|RUN|CMD|LABEL|MAINTAINER|EXPOSE|ENV|ADD|COPY|ENTRYPOINT|VOLUME|USER|WORKDIR|ARG|ONBUILD|STOPSIGNAL|HEALTHCHECK|SHELL)\b/gim,
      SYN.kw,
    ],
    [/\b(?:AS|as)\b/g, SYN.kw],
    [/"[^"\n]*"|'[^'\n]*'/g, SYN.str],
    [/\$\w+|\$\{[^}]*\}/g, SYN.attr],
  ],
  makefile: [
    HASH_COMMENT,
    [/^\.[A-Z]+\b/gm, SYN.kw],
    [/^[\w%.$/-]+(?=[ \t]*:(?!=))/gm, SYN.fn],
    [/\$[({][^)}]*[)}]|\$\w/g, SYN.attr],
    [/"[^"\n]*"|'[^'\n]*'/g, SYN.str],
    [/\b(?:ifeq|ifneq|ifdef|ifndef|else|endif|include|export|define|endef)\b/g, SYN.kw],
  ],
  hcl: [
    HASH_COMMENT,
    ...C_COMMENTS,
    [/<<-?\w+[\s\S]*?\n\s*\w+/g, SYN.str],
    QUOTED,
    C_NUMBER,
    [words(KW.hcl), SYN.kw],
    [/(?<=^[ \t]*)[\w-]+(?=[ \t]*=)/gm, SYN.attr],
    FN_CALL,
  ],
  graphql: [
    HASH_COMMENT,
    [/"""[\s\S]*?"""|"(?:\\.|[^"\\])*"/g, SYN.str],
    [/\b\d+(?:\.\d+)?\b/g, SYN.num],
    [words(KW.graphql), SYN.kw],
    [/\$\w+|@\w+/g, SYN.attr],
    CAP_TYPE,
  ],
  matlab: [
    [/%\{[\s\S]*?%\}|%[^\n]*/g, SYN.com],
    [/'[^'\n]*'|"[^"\n]*"/g, SYN.str],
    [/\b\d+(?:\.\d+)?\b/g, SYN.num],
    [words(KW.matlab), SYN.kw],
    FN_CALL,
  ],
  asm: [
    [/[;#][^\n]*/g, SYN.com],
    [/"[^"\n]*"|'[^'\n]*'/g, SYN.str],
    [/\b0[xX][0-9a-fA-F]+\b|\b\d+\b/g, SYN.num],
    [/^[ \t]*\.?[\w$.]+:/gm, SYN.fn],
    [/%[a-z]\w*|\$\w+/g, SYN.attr],
    [/(?<=^[ \t]*)[a-zA-Z][a-zA-Z0-9]*\b/gm, SYN.kw],
    [/^[ \t]*\.\w+/gm, SYN.typ],
  ],
  // markdown inside markdown — the handbook's own examples use it
  markdown: [
    [/^ {0,3}#{1,6}[^\n]*/gm, SYN.kw],
    [/```[\s\S]*?```|``[^`]*``|`[^`\n]+`/g, SYN.str],
    [/^ {0,3}>[^\n]*/gm, SYN.com],
    [/!?\[[^\]\n]*\]\([^)\n]*\)|!?\[[^\]\n]*\]\[[^\]\n]*\]/g, SYN.fn],
    [/^ {0,3}(?:-{3,}|\*{3,}|_{3,})[ \t]*$/gm, SYN.punc],
    [/\*\*[^*\n]+\*\*|__[^_\n]+__/g, SYN.typ],
    [/(?<![*\w])\*[^*\n]+\*(?!\*)/g, SYN.typ],
    [/~~[^~\n]+~~|==[^=\n]+==/g, SYN.typ],
    [/^ {0,3}(?:[-*+]|\d+[.)])(?=[ \t])/gm, SYN.num],
    [/^ {0,3}\|[^\n]*/gm, SYN.attr],
  ],
  diff: [
    [/^(?:\+\+\+|---)[^\n]*/gm, SYN.kw],
    [/^@@[^\n]*/gm, SYN.typ],
    [/^(?:diff|index|similarity|rename|new file|deleted file)[^\n]*/gm, SYN.com],
    [/^\+[^\n]*/gm, SYN.str],
    [/^-[^\n]*/gm, SYN.del],
  ],
  // explicit "no highlighting" — plain prose looks wrong with strings/numbers lit up
  text: [],
}

// every alias users actually type, mapped to the rule set that handles it
const LANG_ALIAS: Record<string, string> = {
  javascript: 'js', jsx: 'js', mjs: 'js', cjs: 'js', node: 'js',
  typescript: 'ts', tsx: 'ts', mts: 'ts', cts: 'ts',
  python: 'py', py3: 'py', python3: 'py', pyi: 'py', ipynb: 'py',
  htm: 'html', xhtml: 'html', vue: 'html', svelte: 'html', astro: 'html', jinja: 'html', twig: 'html', erb: 'html', ejs: 'html', handlebars: 'html', hbs: 'html',
  xml: 'html', svg: 'html', plist: 'html', xsd: 'html', xsl: 'html', xslt: 'html', rss: 'html', atom: 'html', wsdl: 'html',
  scss: 'css', sass: 'css', less: 'css', stylus: 'css', styl: 'css', postcss: 'css',
  jsonc: 'json', json5: 'json', geojson: 'json', webmanifest: 'json', jsonl: 'json', ndjson: 'json',
  sh: 'bash', shell: 'bash', zsh: 'bash', ksh: 'bash', fish: 'bash', console: 'bash', shellsession: 'bash', dotenv: 'bash', env: 'bash',
  mysql: 'sql', postgres: 'sql', postgresql: 'sql', pgsql: 'sql', plsql: 'sql', tsql: 'sql', sqlite: 'sql',
  rs: 'rust', golang: 'go',
  h: 'c', 'c++': 'cpp', cc: 'cpp', cxx: 'cpp', hpp: 'cpp', hxx: 'cpp', hh: 'cpp', ino: 'cpp',
  csharp: 'cs', 'c#': 'cs', dotnet: 'cs',
  kt: 'kotlin', kts: 'kotlin',
  'objective-c': 'objc', objectivec: 'objc', m: 'objc', mm: 'objc',
  gradle: 'groovy', jenkinsfile: 'groovy',
  sol: 'solidity',
  protobuf: 'proto',
  php3: 'php', php4: 'php', php5: 'php', php7: 'php', php8: 'php', phtml: 'php',
  rb: 'ruby', gemfile: 'ruby', rake: 'ruby',
  ex: 'elixir', exs: 'elixir',
  hs: 'haskell', lhs: 'haskell',
  clj: 'clojure', cljs: 'clojure', cljc: 'clojure', edn: 'clojure', lisp: 'clojure', scheme: 'clojure', elisp: 'clojure', el: 'clojure', racket: 'clojure',
  ps1: 'powershell', psm1: 'powershell', pwsh: 'powershell',
  bat: 'batch', cmd: 'batch',
  yml: 'yaml',
  ini: 'toml', cfg: 'toml', conf: 'toml', config: 'toml', properties: 'toml', editorconfig: 'toml', desktop: 'toml',
  docker: 'dockerfile', containerfile: 'dockerfile',
  make: 'makefile', mk: 'makefile', cmake: 'makefile', 'makefile.am': 'makefile',
  tf: 'hcl', tfvars: 'hcl', terraform: 'hcl', nomad: 'hcl',
  gql: 'graphql',
  octave: 'matlab',
  nasm: 'asm', s: 'asm', asm6502: 'asm', wat: 'asm',
  md: 'markdown', mdown: 'markdown', mkd: 'markdown', mdx: 'markdown',
  patch: 'diff', udiff: 'diff',
  plain: 'text', plaintext: 'text', txt: 'text', none: 'text', raw: 'text',
  pl: 'perl', pm: 'perl',
  rscript: 'r',
  dart2: 'dart',
}

// a few names read wrong when simply uppercased in the block header
const LANG_LABEL: Record<string, string> = {
  cpp: 'C++', 'c++': 'C++', cc: 'C++', cxx: 'C++', hpp: 'C++', hxx: 'C++',
  cs: 'C#', csharp: 'C#', 'c#': 'C#',
  objc: 'Objective-C', objectivec: 'Objective-C',
  ps1: 'PowerShell', pwsh: 'PowerShell',
  yml: 'YAML',
}

// generic fallback: comments, quotes and numbers, which most languages share
const GENERIC: Rule[] = [
  [/(?:\/\/|#)[^\n]*/g, SYN.com],
  [/"[^"\n]*"|'[^'\n]*'/g, SYN.str],
  [/\b\d+(?:\.\d+)?\b/g, SYN.num],
]

function rulesFor(lang?: string): Rule[] {
  const l = (lang || '').toLowerCase()
  return RULES[LANG_ALIAS[l] ?? l] ?? GENERIC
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

function headingHtml(level: number, text: string, o: ResolvedOptions, line: number): string {
  const sizes = [34, 26, 21, 18, 16, 15]
  const colorful = o.colorfulHeadings !== false
  const color = colorful && level >= 2 ? (o.accent && level === 2 ? '#e6ebf7' : H_COLORS[level - 1]) : H_COLORS[level - 1]
  // data-h-glyph marks this as decoration, so the outline can drop it without
  // mistaking a literal leading "#" in the heading text for the glyph
  const hash = colorful
    ? `<span data-h-glyph style="color:${o.accent};opacity:0.85;font-weight:500;margin-right:10px;font-family:${MONO};font-size:0.7em;vertical-align:2px">${'#'.repeat(level)}</span>`
    : ''
  const border = level <= 2 ? `border-bottom:1px solid #222839;padding-bottom:${level === 1 ? 12 : 8}px;` : ''
  // the outline reads data-line to jump the editor and to follow the caret
  const lineAttr = o.sourceLines ? ` data-line="${line}"` : ''
  return `<h${level} id="${slugify(text)}"${lineAttr} style="font-size:${sizes[level - 1]}px;font-weight:${level === 1 ? 700 : 600};color:${color};margin:${level === 1 ? '8px' : '34px'} 0 14px;line-height:1.25;letter-spacing:${level === 1 ? '-0.02em' : '-0.01em'};${border}">${hash}${inline(text, o)}</h${level}>`
}

function codeBlockHtml(code: string, lang: string, o: ResolvedOptions): string {
  const isMermaid = (lang || '').toLowerCase() === 'mermaid'
  if (isMermaid) {
    // data-mermaid carries the source; a runtime pass swaps this placeholder for the rendered SVG
    return `<div data-mermaid="${esc(code)}" style="margin:18px 0;border:1px dashed #33405c;border-radius:12px;background:repeating-linear-gradient(-45deg,#12151d,#12151d 12px,#141824 12px,#141824 24px);padding:20px 22px"><div style="font-family:${MONO};font-size:11px;letter-spacing:0.14em;color:${o.accent};margin-bottom:12px">◇ MERMAID DIAGRAM</div><pre style="margin:0;font-family:${MONO};font-size:13px;line-height:1.7;color:#8b93a7;white-space:pre-wrap">${esc(code)}</pre></div>`
  }
  // the button needs room on the right of the header; without it the header keeps
  // its original padding so PDF/HTML exports render exactly as before
  const headPad = o.copyButton ? '7px 14px 7px 18px' : '9px 18px'
  // the click handler lives in the app shell (event delegation on the preview pane)
  const copyBtn = (float: boolean) =>
    o.copyButton
      ? `<button type="button" class="code-copy${float ? ' code-copy-float' : ''}" data-code-copy aria-label="Copy code to clipboard" style="font-family:${MONO};font-size:11px;letter-spacing:0.08em;color:#6b7288;background:transparent;border:1px solid #2a3147;border-radius:6px;padding:2px 8px;cursor:pointer">Copy</button>`
      : ''
  const label = lang
    ? `<div style="display:flex;justify-content:space-between;align-items:center;padding:${headPad};border-bottom:1px solid #1f2536"><span style="font-family:${MONO};font-size:11px;letter-spacing:0.12em;color:#6b7288;text-transform:uppercase">${esc(LANG_LABEL[lang.toLowerCase()] ?? lang)}</span><span style="display:flex;align-items:center;gap:14px">${copyBtn(false)}<span style="display:flex;gap:6px"><span style="width:9px;height:9px;border-radius:50%;background:#2a3147;display:inline-block"></span><span style="width:9px;height:9px;border-radius:50%;background:#2a3147;display:inline-block"></span><span style="width:9px;height:9px;border-radius:50%;background:${o.accent}66;display:inline-block"></span></span></span></div>`
    : copyBtn(true)
  return `<div data-code-block style="position:relative;margin:18px 0;border:1px solid #1f2536;border-radius:12px;background:#0b0e14;overflow:hidden">${label}<pre style="margin:0;padding:16px 18px;overflow-x:auto;font-family:${MONO};font-size:13.5px;line-height:1.75;color:#c7cfe2">${highlight(code, lang)}</pre></div>`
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
  const o: ResolvedOptions = {
    accent: '#7c9eff',
    colorfulHeadings: true,
    copyButton: false,
    taskToggle: false,
    sourceLines: false,
    ...opts,
  }
  slugify = createSlugger()
  refDefs = new Map()
  const footnotes: Record<string, string> = {}
  // definition lines are dropped before parsing, so `nums` carries each surviving
  // line's index in the original document — that's what task checkboxes report
  const lines: string[] = []
  const nums: number[] = []
  src
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .forEach((l, i) => {
      const m = l.match(/^\[\^([^\]]+)\]:\s+(.*)$/)
      if (m) {
        // key is escaped so it matches the ids produced by inline() (which escapes first)
        footnotes[esc(m[1])] = m[2]
        return
      }
      // link definition: keys escaped+lowercased to match inline()'s post-esc lookups
      const ref = l.match(/^\s{0,3}\[([^\]]+)\]:\s*(\S+)(?:\s+(?:"[^"]*"|'[^']*'|\([^)]*\)))?\s*$/)
      if (ref && ref[1][0] !== '^') {
        refDefs.set(esc(ref[1]).toLowerCase(), ref[2])
        return
      }
      lines.push(l)
      nums.push(i)
    })
  let html = blocks(lines, nums, o)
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

// `nums[i]` is the index of `lines[i]` in the original document. It rides along
// through every nesting level so task checkboxes can name their own source line
// instead of relying on a second, independent scan agreeing with this parser.
function blocks(lines: string[], nums: number[], o: ResolvedOptions, depth = 0): string {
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
      out += headingHtml(m[1].length, m[2].replace(/\s#+\s*$/, ''), o, nums[i])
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
      const bufNums: number[] = []
      while (i < lines.length && /^\s*>/.test(lines[i])) {
        buf.push(lines[i].replace(/^\s*>\s?/, ''))
        bufNums.push(nums[i])
        i++
      }
      const cm = buf[0] && buf[0].match(/^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*(.*)/)
      if (cm) {
        const t = CALLOUTS[cm[1]]
        // the marker line's remainder keeps that line's number; blanks drop out of
        // both arrays together so they stay aligned
        const rest: string[] = []
        const restNums: number[] = []
        ;[cm[2], ...buf.slice(1)].forEach((text, k) => {
          if (!text) return
          rest.push(text)
          restNums.push(bufNums[k])
        })
        out += `<div style="margin:18px 0;border:1px solid ${t.c}33;background:${t.c}0f;border-radius:12px;padding:14px 18px"><div style="display:flex;align-items:center;gap:8px;font-weight:600;font-size:13.5px;color:${t.c};margin-bottom:${rest.length ? '6px' : '0'}"><span>${t.icon}</span>${t.label}</div>${rest.length ? `<div style="font-size:14.5px;line-height:1.7;color:#c7cfe2">${blocks(rest, restNums, o, depth + 1)}</div>` : ''}</div>`
      } else {
        out += `<blockquote style="margin:18px 0;padding:4px 22px;border-left:3px solid ${o.accent};background:${o.accent}0d;border-radius:0 10px 10px 0;color:#aab3c9;font-style:italic">${blocks(buf, bufNums, o, depth + 1)}</blockquote>`
      }
      continue
    }
    if (/^\s*(?:[-*+]|\d+[.)])\s/.test(line)) {
      const buf: string[] = []
      const bufNums: number[] = []
      while (i < lines.length && (/^\s*(?:[-*+]|\d+[.)])\s/.test(lines[i]) || /^\s{2,}\S/.test(lines[i]))) {
        buf.push(lines[i])
        bufNums.push(nums[i])
        i++
      }
      out += listHtml(buf, bufNums, o)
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
      out += headingHtml(lines[i + 1].trim().startsWith('=') ? 1 : 2, line.trim(), o, nums[i])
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
  // source line the item's marker sits on — continuation lines fold into the text
  // but never move the marker, so this stays the line a checkbox must edit
  line: number
}

function listHtml(rawLines: string[], nums: number[], o: ResolvedOptions): string {
  const items: ListItem[] = []
  rawLines.forEach((l, k) => {
    const m = l.match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/)
    if (m)
      items.push({
        indent: Math.min(MAX_DEPTH, Math.floor(m[1].length / 2)),
        ordered: /\d/.test(m[2]),
        num: /\d/.test(m[2]) ? parseInt(m[2], 10) : undefined,
        text: m[3],
        line: nums[k],
      })
    else if (items.length) items[items.length - 1].text += ' ' + l.trim()
  })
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
        // one style definition for both the static span and the clickable button
        const box =
          'display:inline-flex;align-items:center;justify-content:center;width:17px;height:17px;border-radius:5px;flex:none;margin-top:4px;font-size:11px;' +
          (done
            ? `background:${o.accent};color:#0b0e14;font-weight:700;border:none;`
            : 'background:transparent;border:1.5px solid #3a445e;color:transparent;')
        // data-task-done lets a restyled export (the formal PDF flattens every
        // color) tell the two states apart instead of printing both as ticked
        const flag = `data-task-done="${done ? 1 : 0}"`
        marker = o.taskToggle
          ? `<button type="button" class="task-check" role="checkbox" aria-checked="${done}" aria-label="${done ? 'Completed' : 'Not completed'}: ${esc(stripInline(task[2]))}" data-task-line="${it.line}" ${flag} style="${box}padding:0;cursor:pointer;font-family:inherit">✓</button>`
          : `<span ${flag} style="${box}">✓</span>`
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
