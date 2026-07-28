import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { renderMarkdown } from './lib/md-engine'
import { downloadMarkdown, exportHtml, exportPdf, type DownloadKind } from './lib/export'
import { downloadBackup, parseBackup, type BackupSettings } from './lib/backup'
import { uid, sanitizeDocs } from './lib/docs'
import { DEFAULT_FONT, fontStack, isFontKey } from './lib/fonts'
import { GUIDE_ID, SAMPLE, SAMPLE_TITLE } from './lib/sample'
import { Sidebar } from './components/Sidebar'
import { TopBar } from './components/TopBar'
import { ConfirmDialog } from './components/ConfirmDialog'
import { SearchPalette } from './components/SearchPalette'
import { FindBar } from './components/FindBar'
import { Outline } from './components/Outline'
import { handleEditorKeyDown } from './lib/editor-keys'
import { renderMermaidIn } from './lib/mermaid'
import { parseOutline, type OutlineItem } from './lib/outline'
import { toggleTaskAt } from './lib/tasks'
import { scrollOffsetIntoView } from './lib/textarea-caret'
import type { AppState, Doc, Mode } from './types'

const LS_KEY = 'prism-md.v1'

const DEFAULT_ACCENT = '#FF7369'
const DEFAULT_READING_WIDTH = 760

// the width at which the side panels stop being docked columns and become
// drawers floating over the content — must match the CSS breakpoint
const DRAWER_WIDTH = 780
function isDrawerLayout(): boolean {
  return typeof window !== 'undefined' && window.matchMedia(`(max-width: ${DRAWER_WIDTH}px)`).matches
}

function clampReadingWidth(w: number): number {
  return Math.min(1040, Math.max(560, Math.round(w / 20) * 20))
}

const MIN_SPLIT = 0.2
const MAX_SPLIT = 0.8

function clampSplit(r: number): number {
  return Math.min(MAX_SPLIT, Math.max(MIN_SPLIT, r))
}

const MIN_ZOOM = 0.5
const MAX_ZOOM = 2
const ZOOM_STEP = 0.1

function clampZoom(z: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(z * 10) / 10))
}

function newBlankDoc(): Doc {
  return { id: uid(), title: '', content: '', updated: Date.now() }
}

// backup settings arrive untrusted — validate each field before applying
function settingsPatch(s: BackupSettings): Partial<AppState> {
  const patch: Partial<AppState> = {}
  if (typeof s.accent === 'string' && /^#[0-9a-fA-F]{6}$/.test(s.accent)) patch.accent = s.accent
  if (typeof s.colorfulHeadings === 'boolean') patch.colorfulHeadings = s.colorfulHeadings
  if (typeof s.readingWidth === 'number') patch.readingWidth = clampReadingWidth(s.readingWidth)
  if (isFontKey(s.font)) patch.font = s.font
  return patch
}

// character offset where a given line starts
function lineStartOffset(text: string, line: number): number {
  let at = 0
  for (let n = 0; n < line; n++) {
    const nl = text.indexOf('\n', at)
    if (nl === -1) return at
    at = nl + 1
  }
  return at
}

// zero-based line number containing `offset`
function countLines(text: string, offset: number): number {
  let n = 0
  for (let at = text.indexOf('\n'); at !== -1 && at < offset; at = text.indexOf('\n', at + 1)) n++
  return n
}

// clipboard API needs a secure context (https/localhost); fall back to the legacy command elsewhere
async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0'
    document.body.appendChild(ta)
    ta.select()
    let ok = false
    try {
      ok = document.execCommand('copy')
    } catch {
      /* copy unavailable */
    }
    ta.remove()
    return ok
  }
}

function guideDoc(): Doc {
  return { id: GUIDE_ID, title: SAMPLE_TITLE, content: SAMPLE, updated: Date.now() }
}

// the handbook is permanent: adopt a legacy copy or append a fresh one if missing
function ensureGuide(docs: Doc[], activeId: unknown): { docs: Doc[]; activeId: unknown } {
  if (docs.some((d) => d.id === GUIDE_ID)) return { docs, activeId }
  const legacy = docs.find((d) => d.content.startsWith('# Welcome to Prism'))
  if (legacy) {
    return {
      docs: docs.map((d) => (d === legacy ? { ...d, id: GUIDE_ID, title: SAMPLE_TITLE } : d)),
      activeId: activeId === legacy.id ? GUIDE_ID : activeId,
    }
  }
  return { docs: [...docs, guideDoc()], activeId }
}

// the handbook is pinned to the bottom of the list
function pinGuideLast(docs: Doc[]): Doc[] {
  const guide = docs.find((d) => d.id === GUIDE_ID)
  return guide ? [...docs.filter((d) => d.id !== GUIDE_ID), guide] : docs
}

// set when saved data existed but couldn't be parsed — App shows a one-time notice
let corruptRecovery = false

function loadState(): AppState {
  try {
    const saved = JSON.parse(localStorage.getItem(LS_KEY) ?? 'null') as Partial<AppState> | null
    const sanitized = sanitizeDocs(saved?.docs)
    if (saved && sanitized.length) {
      const ensured = ensureGuide(sanitized, saved.activeId)
      const docs = pinGuideLast(ensured.docs)
      const activeId = ensured.activeId
      return {
        docs,
        activeId: docs.some((d) => d.id === activeId) ? (activeId as string) : docs[0].id,
        mode: saved.mode === 'write' || saved.mode === 'read' ? saved.mode : 'split',
        // on a phone an open drawer would cover the document on arrival
        sidebarOpen: saved.sidebarOpen ?? !isDrawerLayout(),
        outlineOpen: saved.outlineOpen ?? false,
        splitRatio: clampSplit(typeof saved.splitRatio === 'number' ? saved.splitRatio : 0.5),
        zoom: clampZoom(typeof saved.zoom === 'number' ? saved.zoom : 1),
        accent:
          typeof saved.accent === 'string' && /^#[0-9a-fA-F]{6}$/.test(saved.accent) ? saved.accent : DEFAULT_ACCENT,
        colorfulHeadings: saved.colorfulHeadings ?? true,
        readingWidth: clampReadingWidth(
          typeof saved.readingWidth === 'number' ? saved.readingWidth : DEFAULT_READING_WIDTH,
        ),
        font: isFontKey(saved.font) ? saved.font : DEFAULT_FONT,
      }
    }
  } catch {
    // corrupted storage — keep a copy for manual recovery before the seed
    // document's first save overwrites it, then fall through
    try {
      const raw = localStorage.getItem(LS_KEY)
      if (raw) {
        localStorage.setItem(LS_KEY + '.corrupt', raw)
        corruptRecovery = true
      }
    } catch {
      // storage unavailable — nothing to preserve
    }
  }
  return {
    docs: [guideDoc()],
    activeId: GUIDE_ID,
    mode: 'split',
    sidebarOpen: !isDrawerLayout(),
    outlineOpen: false,
    splitRatio: 0.5,
    zoom: 1,
    accent: DEFAULT_ACCENT,
    colorfulHeadings: true,
    readingWidth: DEFAULT_READING_WIDTH,
    font: DEFAULT_FONT,
  }
}

// timestamp stamped onto each persisted snapshot so merges can tell "created
// here after that snapshot" apart from "deleted in the other tab"
function readSavedAt(raw: string | null): number {
  try {
    const v = (JSON.parse(raw ?? 'null') as { savedAt?: unknown } | null)?.savedAt
    return typeof v === 'number' ? v : 0
  } catch {
    return 0
  }
}

// reconcile another tab's snapshot with ours: per-document newest-wins, so
// neither tab's edits are lost even with both windows visible. Docs we have
// that the snapshot lacks survive only if touched after the snapshot was
// written. Settings/mode follow the other tab only while this tab is hidden.
function mergeWorkspace(local: AppState, incoming: AppState, incomingSavedAt: number): AppState {
  // No timestamp means the snapshot isn't a real save — the key was cleared or is
  // unreadable, so `incoming` is loadState()'s freshly seeded default. Merging it
  // would let that pristine handbook (stamped "now") overwrite an edited one.
  if (!incomingSavedAt) return local
  const localById = new Map(local.docs.map((d) => [d.id, d]))
  const docs = incoming.docs.map((d) => {
    const mine = localById.get(d.id)
    return mine && mine.updated > d.updated ? mine : d
  })
  const incomingIds = new Set(incoming.docs.map((d) => d.id))
  for (const d of local.docs) {
    if (!incomingIds.has(d.id) && d.updated > incomingSavedAt) docs.push(d)
  }
  const base = document.hidden ? incoming : local
  const next: AppState = { ...base, docs: pinGuideLast(docs) }
  if (!next.docs.some((d) => d.id === next.activeId)) next.activeId = next.docs[0].id
  return next
}

function App() {
  const [state, setState] = useState<AppState>(loadState)
  const {
    docs,
    activeId,
    mode,
    sidebarOpen,
    outlineOpen,
    splitRatio,
    zoom,
    accent,
    colorfulHeadings,
    readingWidth,
    font,
  } = state
  const contentRef = useRef<HTMLDivElement>(null)
  const editorRef = useRef<HTMLTextAreaElement>(null)
  const previewRef = useRef<HTMLDivElement>(null)
  // 'jump' suppresses both directions while an outline jump positions the panes
  const scrollSync = useRef<{ source: 'editor' | 'preview' | 'jump' | null; timer: number }>({
    source: null,
    timer: 0,
  })
  const [dragging, setDragging] = useState(false)

  const [saveFailed, setSaveFailed] = useState(false)
  const [corruptNotice, setCorruptNotice] = useState(corruptRecovery)

  useEffect(() => {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify({ ...state, savedAt: Date.now() }))
      setSaveFailed(false)
    } catch {
      // storage full or unavailable — keep working in memory, but say so
      setSaveFailed(true)
    }
  }, [state])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return
      const key = e.key.toLowerCase()
      if (key === 'o' && e.shiftKey) {
        e.preventDefault()
        setState((s) => ({ ...s, outlineOpen: !s.outlineOpen }))
      } else if (key === 'f' && !e.shiftKey && !e.altKey) {
        // Read mode has no editor to search — leave the browser's own find alone,
        // it works well against the fully rendered page
        if (mode === 'read') return
        e.preventDefault()
        openFind()
      } else if (key === 'b') {
        e.preventDefault()
        setState((s) => ({ ...s, sidebarOpen: !s.sidebarOpen }))
      } else if (key === 'k') {
        e.preventDefault()
        setSearchOpen(true)
      } else if (e.key === '=' || e.key === '+') {
        e.preventDefault()
        setState((s) => ({ ...s, zoom: clampZoom(s.zoom + ZOOM_STEP) }))
      } else if (e.key === '-') {
        e.preventDefault()
        setState((s) => ({ ...s, zoom: clampZoom(s.zoom - ZOOM_STEP) }))
      } else if (e.key === '0') {
        e.preventDefault()
        setState((s) => ({ ...s, zoom: 1 }))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // openFind only touches refs and state setters, so a per-mode closure is enough
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode])

  const [dropping, setDropping] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [findOpen, setFindOpen] = useState(false)
  const [findSeed, setFindSeed] = useState('')
  // bumped on every Ctrl+F so an already-open bar remounts: the query is re-seeded
  // from the current selection and focus returns to the input
  const [findRun, setFindRun] = useState(0)

  // seed the query with the editor's selection, the way native find does
  const openFind = () => {
    const el = editorRef.current
    const sel = el ? el.value.slice(el.selectionStart, el.selectionEnd) : ''
    setFindSeed(sel.includes('\n') ? '' : sel)
    setFindRun((n) => n + 1)
    setFindOpen(true)
  }

  const closeFind = () => {
    setFindOpen(false)
    editorRef.current?.focus()
  }

  // Escape closes the bar from anywhere, not just while its input has focus
  useEffect(() => {
    if (!findOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeFind()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [findOpen])

  useEffect(() => {
    const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes('Files')
    const onDragOver = (e: DragEvent) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      setDropping(true)
    }
    const onDragLeave = (e: DragEvent) => {
      if (e.relatedTarget === null) setDropping(false)
    }
    const onDrop = (e: DragEvent) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      setDropping(false)
      if (e.dataTransfer?.files.length) void importFiles(e.dataTransfer.files)
    }
    window.addEventListener('dragover', onDragOver)
    window.addEventListener('dragleave', onDragLeave)
    window.addEventListener('drop', onDrop)
    return () => {
      window.removeEventListener('dragover', onDragOver)
      window.removeEventListener('dragleave', onDragLeave)
      window.removeEventListener('drop', onDrop)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // reconcile writes from other tabs into ours (per-doc newest-wins) instead
  // of letting either side clobber the other; identical merges return the same
  // state reference so tabs settle without echoing writes back and forth
  useEffect(() => {
    const merge = (raw: string | null) => {
      const incoming = loadState()
      const savedAt = readSavedAt(raw)
      setState((s) => {
        const next = mergeWorkspace(s, incoming, savedAt)
        return JSON.stringify(next) === JSON.stringify(s) ? s : next
      })
    }
    const onStorage = (e: StorageEvent) => {
      if (e.key === LS_KEY) merge(e.newValue)
    }
    // belt-and-braces: re-sync whenever the tab comes back into view
    const onVisible = () => {
      if (!document.hidden) merge(localStorage.getItem(LS_KEY))
    }
    window.addEventListener('storage', onStorage)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.removeEventListener('storage', onStorage)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])

  // a fresh document starts reading from the top
  useEffect(() => {
    if (editorRef.current) editorRef.current.scrollTop = 0
    if (previewRef.current) previewRef.current.scrollTop = 0
    scrollSync.current.source = null
  }, [activeId])

  useEffect(() => {
    const content = contentRef.current
    if (!content) return
    // needs a non-passive listener so preventDefault can stop browser page zoom
    const onWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return
      e.preventDefault()
      const dir = e.deltaY < 0 ? 1 : -1
      setState((s) => ({ ...s, zoom: clampZoom(s.zoom + dir * ZOOM_STEP) }))
    }
    content.addEventListener('wheel', onWheel, { passive: false })
    return () => content.removeEventListener('wheel', onWheel)
  }, [])

  const doc = docs.find((d) => d.id === activeId) ?? docs[0]

  const updateActive = (patch: Partial<Doc>) => {
    setState((s) => ({
      ...s,
      docs: s.docs.map((d) => (d.id === s.activeId ? { ...d, ...patch, updated: Date.now() } : d)),
    }))
  }

  const newDoc = () => {
    const fresh = newBlankDoc()
    setState((s) => ({
      ...s,
      docs: [fresh, ...s.docs],
      activeId: fresh.id,
      mode: 'split',
      sidebarOpen: isDrawerLayout() ? false : s.sidebarOpen,
    }))
    requestAnimationFrame(() => editorRef.current?.focus())
  }

  const [pendingRestore, setPendingRestore] = useState<{
    docs: Doc[]
    settings: BackupSettings
    filename: string
  } | null>(null)
  const [restoreError, setRestoreError] = useState<string | null>(null)

  const importFiles = async (files: FileList | File[]) => {
    const list = Array.from(files)
    const backupFile = list.find((f) => /\.json$/i.test(f.name) || f.type === 'application/json')
    const mdFiles = list.filter(
      (f) => /\.(md|markdown|mdown|txt)$/i.test(f.name) || f.type === 'text/markdown' || f.type === 'text/plain',
    )
    if (backupFile) {
      const parsed = parseBackup(await backupFile.text())
      const incoming = parsed?.docs.filter((d) => d.id !== GUIDE_ID) ?? []
      if (!parsed) setRestoreError(`"${backupFile.name}" is not a valid Prism backup file.`)
      else if (!incoming.length) setRestoreError(`"${backupFile.name}" contains no documents to restore.`)
      else setPendingRestore({ docs: incoming, settings: parsed.settings, filename: backupFile.name })
    }
    if (!mdFiles.length) return
    const docs: Doc[] = await Promise.all(
      mdFiles.map(async (f) => ({
        id: uid(),
        title: f.name.replace(/\.(md|markdown|mdown|txt)$/i, ''),
        content: await f.text(),
        updated: Date.now(),
      })),
    )
    setState((s) => ({ ...s, docs: [...docs, ...s.docs], activeId: docs[0].id, mode: 'split' }))
  }

  const confirmRestore = () => {
    if (!pendingRestore) return
    const { docs: incoming, settings } = pendingRestore
    setPendingRestore(null)
    setState((s) => {
      // never overwrite: any id already taken (or repeated in the batch) gets a fresh one
      const seen = new Set(s.docs.map((d) => d.id))
      const merged = incoming.map((d) => {
        const id = seen.has(d.id) ? uid() : d.id
        seen.add(id)
        return { ...d, id }
      })
      return {
        ...s,
        ...settingsPatch(settings),
        docs: [...merged, ...s.docs],
        activeId: merged[0].id,
        mode: 'split',
      }
    })
  }

  // a copy lands directly beneath its original and becomes the active document
  const duplicateDoc = (id: string) => {
    setState((s) => {
      const src = s.docs.find((d) => d.id === id)
      if (!src) return s
      const copy: Doc = {
        id: uid(),
        title: (src.title || 'Untitled') + ' (copy)',
        content: src.content,
        updated: Date.now(),
      }
      const at = s.docs.findIndex((d) => d.id === id)
      const docs = [...s.docs]
      docs.splice(at + 1, 0, copy)
      return { ...s, docs: pinGuideLast(docs), activeId: copy.id }
    })
  }

  const [pendingDelete, setPendingDelete] = useState<Doc | null>(null)

  const requestDelete = (id: string) => {
    if (id === GUIDE_ID) return // the handbook is permanent
    const target = docs.find((d) => d.id === id)
    if (target) setPendingDelete(target)
  }

  const confirmDelete = () => {
    if (!pendingDelete) return
    const id = pendingDelete.id
    setPendingDelete(null)
    setState((s) => {
      let rest = s.docs.filter((d) => d.id !== id)
      if (!rest.length) rest = [newBlankDoc()]
      return { ...s, docs: rest, activeId: s.activeId === id ? rest[0].id : s.activeId }
    })
  }

  // proportional scroll sync between editor and preview in split view;
  // `source` guards against the echo scroll event fired by the programmatic scrollTop write
  const syncScroll = (from: 'editor' | 'preview') => {
    if (mode !== 'split') return
    const sync = scrollSync.current
    if (sync.source && sync.source !== from) return
    sync.source = from
    window.clearTimeout(sync.timer)
    sync.timer = window.setTimeout(() => {
      sync.source = null
    }, 120)
    const src = from === 'editor' ? editorRef.current : previewRef.current
    const dst = from === 'editor' ? previewRef.current : editorRef.current
    if (!src || !dst) return
    const srcMax = src.scrollHeight - src.clientHeight
    const dstMax = dst.scrollHeight - dst.clientHeight
    if (srcMax <= 0 || dstMax <= 0) return
    dst.scrollTop = (src.scrollTop / srcMax) * dstMax
  }

  const onSplitterPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    setDragging(true)
  }

  const onSplitterPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return
    const content = contentRef.current
    if (!content) return
    const rect = content.getBoundingClientRect()
    const ratio = clampSplit((e.clientX - rect.left) / rect.width)
    // update the CSS var directly while dragging; committed to state on pointer up
    content.style.setProperty('--split', (ratio * 100).toFixed(2) + '%')
  }

  const onSplitterPointerUp = () => {
    if (!dragging) return
    setDragging(false)
    const v = contentRef.current?.style.getPropertyValue('--split')
    if (v) setState((s) => ({ ...s, splitRatio: clampSplit(parseFloat(v) / 100) }))
  }

  const resetSplit = () => {
    contentRef.current?.style.removeProperty('--split')
    setState((s) => ({ ...s, splitRatio: 0.5 }))
  }

  const onSplitterKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    const delta = e.key === 'ArrowLeft' ? -0.05 : 0.05
    contentRef.current?.style.removeProperty('--split')
    setState((s) => ({ ...s, splitRatio: clampSplit(s.splitRatio + delta) }))
  }

  const handleDownload = (kind: DownloadKind) => {
    if (kind === 'md') {
      downloadMarkdown(doc)
      return
    }
    if (kind === 'backup') {
      downloadBackup({ docs, accent, colorfulHeadings, readingWidth, font })
      return
    }
    if (kind === 'html') {
      void exportHtml(doc, {
        accent,
        colorfulHeadings,
        readingWidth,
        fontStack: fontStack(font),
        prepare: (exportDoc) => renderMermaidIn(exportDoc, 'dark', mermaidCache.current),
      })
      return
    }
    const style = kind === 'pdf-themed' ? 'themed' : 'formal'
    exportPdf(doc, style, {
      accent,
      colorfulHeadings,
      readingWidth,
      fontStack: fontStack(font),
      // diagrams render into the print frame before the snapshot; formal gets the neutral theme
      prepare: (printDoc) => renderMermaidIn(printDoc, style === 'themed' ? 'dark' : 'neutral', mermaidCache.current),
    })
  }

  const applySettings = (patch: Partial<Pick<AppState, 'accent' | 'colorfulHeadings' | 'readingWidth' | 'font'>>) =>
    setState((s) => ({ ...s, ...patch }))

  // a drawer has done its job once you pick something, so it steps out of the way
  const closeDrawers = () => setState((s) => ({ ...s, sidebarOpen: false, outlineOpen: false }))
  const dismissDrawerAfterPick = () => {
    if (isDrawerLayout()) setState((s) => ({ ...s, sidebarOpen: false }))
  }

  const setMode = (m: Mode) => {
    // Read mode has no editor, so the find bar goes with it rather than lingering
    // invisibly and reappearing with a stale query
    if (m === 'read') setFindOpen(false)
    setState((s) => ({ ...s, mode: m }))
  }
  const selectDoc = (id: string) =>
    setState((s) => ({ ...s, activeId: id, sidebarOpen: isDrawerLayout() ? false : s.sidebarOpen }))

  const renameDoc = (id: string, title: string) =>
    setState((s) => ({
      ...s,
      docs: s.docs.map((d) => (d.id === id ? { ...d, title, updated: Date.now() } : d)),
    }))

  // reorder within user docs only; the handbook stays pinned last
  const reorderDoc = (id: string, toIndex: number) =>
    setState((s) => {
      const user = s.docs.filter((d) => d.id !== GUIDE_ID)
      const from = user.findIndex((d) => d.id === id)
      if (from < 0) return s
      const to = Math.max(0, Math.min(user.length - 1, toIndex))
      if (to === from) return s
      const next = [...user]
      const [moved] = next.splice(from, 1)
      next.splice(to, 0, moved)
      return { ...s, docs: pinGuideLast([...next, ...s.docs.filter((d) => d.id === GUIDE_ID)]) }
    })
  const toggleSidebar = () => setState((s) => ({ ...s, sidebarOpen: !s.sidebarOpen }))
  const toggleOutline = () => setState((s) => ({ ...s, outlineOpen: !s.outlineOpen }))
  const zoomBy = (delta: number) => setState((s) => ({ ...s, zoom: clampZoom(s.zoom + delta) }))
  const resetZoom = () => setState((s) => ({ ...s, zoom: 1 }))

  const wordCount = (doc.content.trim().match(/\S+/g) || []).length
  const previewHtml = useMemo(() => {
    try {
      return renderMarkdown(doc.content, {
        accent,
        colorfulHeadings,
        copyButton: true,
        taskToggle: true,
        sourceLines: true,
      })
    } catch {
      // a renderer bug must never take down the app: the document is already
      // persisted, so a crash here would also crash every reload
      return null
    }
  }, [doc.content, accent, colorfulHeadings])

  const showEditor = mode !== 'read'
  const showPreview = mode !== 'write'

  // the engine outputs plain HTML strings, so interactive bits in the preview are
  // handled here by delegation
  const onPreviewClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement

    // checkbox → flip the source line the renderer stamped on it. The toggle is
    // computed inside the updater so two clicks in one tick can't lose an edit.
    const task = target.closest('[data-task-line]')
    if (task instanceof HTMLElement) {
      const line = Number(task.getAttribute('data-task-line'))
      setState((s) => {
        const active = s.docs.find((d) => d.id === s.activeId)
        const next = active ? toggleTaskAt(active.content, line) : null
        if (next === null) return s
        return {
          ...s,
          docs: s.docs.map((d) => (d.id === s.activeId ? { ...d, content: next, updated: Date.now() } : d)),
        }
      })
      return
    }

    // copy button → clipboard; feedback mutates the button directly (any preview
    // re-render just swaps it back to a fresh "Copy" button)
    const btn = target.closest('[data-code-copy]')
    if (!(btn instanceof HTMLElement)) return
    const pre = btn.closest('[data-code-block]')?.querySelector('pre')
    if (!pre) return
    void copyText(pre.textContent ?? '').then((ok) => {
      btn.textContent = ok ? 'Copied ✓' : 'Copy failed'
      btn.toggleAttribute('data-copied', ok)
      window.setTimeout(() => {
        btn.textContent = 'Copy'
        btn.removeAttribute('data-copied')
      }, 1600)
    })
  }

  // outline entries come from the rendered HTML, so their ids are exactly the
  // ones in the DOM even when duplicate headings get numbered slugs
  const outlineItems = useMemo(() => (outlineOpen && previewHtml ? parseOutline(previewHtml) : []), [
    outlineOpen,
    previewHtml,
  ])
  const [activeHeading, setActiveHeading] = useState<string | null>(null)
  const headingScan = useRef(0)

  // highlights the last heading scrolled past the top of the preview. While a
  // jump is settling the clicked heading stays highlighted, even when the browser
  // can't scroll it all the way to the top (end of a document).
  const trackActiveHeading = () => {
    if (!outlineOpen || !showPreview || headingScan.current || scrollSync.current.source === 'jump') return
    headingScan.current = requestAnimationFrame(() => {
      headingScan.current = 0
      const pane = previewRef.current
      if (!pane) return
      const top = pane.getBoundingClientRect().top
      let id: string | null = null
      for (const el of Array.from(pane.querySelectorAll<HTMLElement>('h1[id],h2[id],h3[id],h4[id],h5[id],h6[id]'))) {
        if (el.getBoundingClientRect().top - top > 88) break
        id = el.id
      }
      setActiveHeading(id)
    })
  }

  useEffect(() => {
    if (showPreview) trackActiveHeading()
    else trackCaretHeading()
    return () => {
      if (headingScan.current) cancelAnimationFrame(headingScan.current)
      headingScan.current = 0
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [outlineOpen, previewHtml, mode, activeId])

  // scrolls the preview to a heading and parks the editor caret on its source
  // line; the sync guard keeps the two from fighting over the scroll position
  const jumpToHeading = (item: OutlineItem) => {
    const sync = scrollSync.current
    sync.source = 'jump'
    window.clearTimeout(sync.timer)
    sync.timer = window.setTimeout(() => {
      sync.source = null
    }, 200)

    const pane = previewRef.current
    if (pane && item.id) {
      const el = pane.querySelector<HTMLElement>(`#${CSS.escape(item.id)}`)
      if (el) pane.scrollTop += el.getBoundingClientRect().top - pane.getBoundingClientRect().top - 16
    }
    const editor = editorRef.current
    if (editor && item.line >= 0) {
      const offset = lineStartOffset(doc.content, item.line)
      editor.setSelectionRange(offset, offset)
      scrollOffsetIntoView(editor, offset)
    }
    setActiveHeading(item.id || null)
  }

  // in Write mode there's no preview to watch, so the outline follows the caret:
  // the highlighted entry is the section the cursor currently sits in
  const trackCaretHeading = () => {
    if (!outlineOpen || showPreview) return
    const el = editorRef.current
    if (!el) return
    const line = countLines(el.value, el.selectionStart)
    let id: string | null = null
    for (const item of outlineItems) {
      if (item.line < 0 || item.line > line) break
      id = item.id
    }
    setActiveHeading(id)
  }

  // find bar navigation: select the match and bring it into view without taking
  // focus away from the search input
  const revealMatch = (start: number, end: number) => {
    const el = editorRef.current
    if (!el) return
    // never move the caret out from under someone typing in the editor — the
    // match list is recomputed on every keystroke, and hijacking the selection
    // there would make the next character overwrite the match
    if (document.activeElement === el) return
    el.setSelectionRange(start, end)
    scrollOffsetIntoView(el, start)
  }

  // Replacements are applied through execCommand so the textarea's own undo
  // history survives — Ctrl+Z reverses a replace like any other edit. The input
  // event it fires drives the normal onChange path, so state follows along.
  const editEditorRange = (start: number, end: number, text: string, fallback: string) => {
    const el = editorRef.current
    const focused = document.activeElement as HTMLElement | null
    if (el) {
      el.focus()
      el.setSelectionRange(start, end)
      const ok = text === '' ? document.execCommand('delete') : document.execCommand('insertText', false, text)
      if (focused && focused !== el) focused.focus()
      if (ok) return
    }
    updateActive({ content: fallback })
  }

  const replaceSpan = (start: number, end: number, text: string) =>
    editEditorRange(start, end, text, doc.content.slice(0, start) + text + doc.content.slice(end))

  const replaceAllText = (next: string) =>
    editEditorRange(0, editorRef.current?.value.length ?? doc.content.length, next, next)

  // swap mermaid placeholders for rendered SVGs. A MutationObserver re-applies them
  // whenever React refreshes the injected preview HTML (any re-render source):
  // cached sources apply instantly, new ones render after a short debounce.
  const mermaidCache = useRef(new Map<string, string>())
  useEffect(() => {
    const pane = previewRef.current
    if (!pane) return
    let timer = 0
    const scan = () => {
      const nodes = Array.from(pane.querySelectorAll<HTMLElement>('[data-mermaid]:not([data-mermaid-done])'))
      if (!nodes.length) return
      const allCached = nodes.every((n) => mermaidCache.current.has('dark:' + (n.getAttribute('data-mermaid') ?? '')))
      window.clearTimeout(timer)
      timer = window.setTimeout(() => void renderMermaidIn(pane, 'dark', mermaidCache.current), allCached ? 0 : 300)
    }
    scan()
    // rendering marks nodes data-mermaid-done, so observer callbacks settle without looping
    const observer = new MutationObserver(scan)
    observer.observe(pane, { childList: true, subtree: true })
    return () => {
      observer.disconnect()
      window.clearTimeout(timer)
    }
  }, [mode])

  const appStyle = {
    '--accent': accent,
    '--reading-width': `${readingWidth}px`,
    '--reading-font': fontStack(font),
    '--zoom': zoom,
  } as CSSProperties

  return (
    <div className={'app' + (dragging ? ' resizing' : '')} style={appStyle}>
      {pendingDelete && (
        <ConfirmDialog
          title="Delete document"
          message={`"${pendingDelete.title || 'Untitled'}" will be permanently deleted. This cannot be undone.`}
          onConfirm={confirmDelete}
          onCancel={() => setPendingDelete(null)}
        />
      )}
      {pendingRestore && (
        <ConfirmDialog
          title="Restore backup"
          message={`Restore ${pendingRestore.docs.length} document${pendingRestore.docs.length === 1 ? '' : 's'} and settings from "${pendingRestore.filename}"? Your existing documents will be kept.`}
          confirmLabel="Restore"
          variant="accent"
          onConfirm={confirmRestore}
          onCancel={() => setPendingRestore(null)}
        />
      )}
      {searchOpen && (
        <SearchPalette
          docs={docs}
          onSelect={(id) => {
            selectDoc(id)
            setSearchOpen(false)
          }}
          onClose={() => setSearchOpen(false)}
        />
      )}
      {corruptNotice && (
        <ConfirmDialog
          title="Saved data couldn't be read"
          message={`Your previously saved workspace couldn't be loaded, so Prism started fresh. The unreadable data was kept under the "${LS_KEY}.corrupt" key in this browser's local storage in case you want to recover it manually.`}
          confirmLabel="OK"
          variant="accent"
          hideCancel
          onConfirm={() => setCorruptNotice(false)}
          onCancel={() => setCorruptNotice(false)}
        />
      )}
      {restoreError && (
        <ConfirmDialog
          title="Restore failed"
          message={restoreError}
          confirmLabel="OK"
          variant="accent"
          hideCancel
          onConfirm={() => setRestoreError(null)}
          onCancel={() => setRestoreError(null)}
        />
      )}
      {dropping && (
        <div className="drop-overlay">
          <div className="drop-card">
            <span className="drop-icon">↑</span>
            Drop .md files to import
          </div>
        </div>
      )}
      {(sidebarOpen || outlineOpen) && (
        <button
          type="button"
          className="drawer-scrim"
          aria-label="Close panels"
          tabIndex={-1}
          onClick={closeDrawers}
        />
      )}
      <Sidebar
        docs={docs}
        activeId={activeId}
        open={sidebarOpen}
        onSelect={selectDoc}
        onDelete={requestDelete}
        onDuplicate={duplicateDoc}
        onNew={newDoc}
        onImport={(files) => {
          dismissDrawerAfterPick()
          void importFiles(files)
        }}
        onSearch={() => setSearchOpen(true)}
        onRename={renameDoc}
        onReorder={reorderDoc}
        saveFailed={saveFailed}
      />
      <div className="main">
        <TopBar
          title={doc.title}
          wordCount={wordCount}
          mode={mode}
          sidebarOpen={sidebarOpen}
          outlineOpen={outlineOpen}
          zoom={zoom}
          settings={{ accent, colorfulHeadings, readingWidth, font }}
          onTitleChange={(title) => updateActive({ title })}
          onModeChange={setMode}
          onToggleSidebar={toggleSidebar}
          onToggleOutline={toggleOutline}
          onDownload={handleDownload}
          onZoomBy={zoomBy}
          onZoomReset={resetZoom}
          onSettingsChange={applySettings}
        />
        <div
          className="content"
          ref={contentRef}
          style={mode === 'split' ? ({ '--split': `${splitRatio * 100}%` } as CSSProperties) : undefined}
        >
          {showEditor && (
            <div className={'editor-pane' + (mode === 'split' ? ' split' : '')}>
              <textarea
                ref={editorRef}
                className="editor"
                value={doc.content}
                onChange={(e) => updateActive({ content: e.target.value })}
                onScroll={() => syncScroll('editor')}
                onSelect={trackCaretHeading}
                onClick={trackCaretHeading}
                onKeyUp={trackCaretHeading}
                // consumed keys must not also reach the window shortcuts (Ctrl+B)
                onKeyDown={(e) => {
                  if (handleEditorKeyDown(e)) e.stopPropagation()
                }}
                spellCheck={false}
                placeholder="# Start writing…"
              />
              {findOpen && (
                <FindBar
                  key={findRun}
                  content={doc.content}
                  initialQuery={findSeed}
                  onNavigate={revealMatch}
                  onReplaceSpan={replaceSpan}
                  onReplaceAll={replaceAllText}
                  onClose={closeFind}
                />
              )}
            </div>
          )}
          {mode === 'split' && (
            <div
              className={'splitter' + (dragging ? ' dragging' : '')}
              role="separator"
              aria-orientation="vertical"
              aria-valuenow={Math.round(splitRatio * 100)}
              aria-valuemin={20}
              aria-valuemax={80}
              tabIndex={0}
              title="Drag to resize · double-click to reset"
              onKeyDown={onSplitterKeyDown}
              onPointerDown={onSplitterPointerDown}
              onPointerMove={onSplitterPointerMove}
              onPointerUp={onSplitterPointerUp}
              onPointerCancel={onSplitterPointerUp}
              onDoubleClick={resetSplit}
            />
          )}
          {showPreview && (
            <div
              className="preview-pane"
              ref={previewRef}
              onScroll={() => {
                syncScroll('preview')
                trackActiveHeading()
              }}
              onClick={onPreviewClick}
            >
              <div className="preview-inner">
                {doc.content.trim() ? (
                  previewHtml !== null ? (
                    /* engine output escapes all document content before markup passes */
                    <div key={doc.id} dangerouslySetInnerHTML={{ __html: previewHtml }} />
                  ) : (
                    <div className="preview-empty">
                      This document couldn't be rendered. Your text is safe — the editor still works, so try
                      undoing the last change.
                    </div>
                  )
                ) : (
                  <div className="preview-empty">Nothing to preview yet — start writing on the left.</div>
                )}
              </div>
            </div>
          )}
          {outlineOpen && (
            <Outline
              items={outlineItems}
              activeId={activeHeading}
              onJump={jumpToHeading}
              onClose={toggleOutline}
            />
          )}
        </div>
      </div>
    </div>
  )
}

export default App
