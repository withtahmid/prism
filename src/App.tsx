import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { renderMarkdown } from './lib/md-engine'
import { downloadMarkdown, exportPdf, type DownloadKind } from './lib/export'
import { DEFAULT_FONT, fontStack, isFontKey } from './lib/fonts'
import { SAMPLE, SAMPLE_TITLE } from './lib/sample'
import { Sidebar } from './components/Sidebar'
import { TopBar } from './components/TopBar'
import type { AppState, Doc, Mode } from './types'

const LS_KEY = 'prism-md.v1'

const DEFAULT_ACCENT = '#FF7369'
const DEFAULT_READING_WIDTH = 760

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

function uid(): string {
  return 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
}

function newBlankDoc(): Doc {
  return { id: uid(), title: '', content: '', updated: Date.now() }
}

function sanitizeDocs(raw: unknown): Doc[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter((d): d is Record<string, unknown> => !!d && typeof d === 'object')
    .filter((d) => typeof d.id === 'string' && typeof d.content === 'string')
    .map((d) => ({
      id: d.id as string,
      title: typeof d.title === 'string' ? d.title : '',
      content: d.content as string,
      updated: typeof d.updated === 'number' ? d.updated : Date.now(),
    }))
}

function loadState(): AppState {
  try {
    const saved = JSON.parse(localStorage.getItem(LS_KEY) ?? 'null') as Partial<AppState> | null
    const docs = sanitizeDocs(saved?.docs)
    if (saved && docs.length) {
      return {
        docs,
        activeId: docs.some((d) => d.id === saved.activeId) ? (saved.activeId as string) : docs[0].id,
        mode: saved.mode === 'write' || saved.mode === 'read' ? saved.mode : 'split',
        sidebarOpen: saved.sidebarOpen ?? true,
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
    // corrupted storage — fall through to the seed document
  }
  return {
    docs: [{ id: 'd1', title: SAMPLE_TITLE, content: SAMPLE, updated: Date.now() }],
    activeId: 'd1',
    mode: 'split',
    sidebarOpen: true,
    splitRatio: 0.5,
    zoom: 1,
    accent: DEFAULT_ACCENT,
    colorfulHeadings: true,
    readingWidth: DEFAULT_READING_WIDTH,
    font: DEFAULT_FONT,
  }
}

function App() {
  const [state, setState] = useState<AppState>(loadState)
  const { docs, activeId, mode, sidebarOpen, splitRatio, zoom, accent, colorfulHeadings, readingWidth, font } =
    state
  const contentRef = useRef<HTMLDivElement>(null)
  const editorRef = useRef<HTMLTextAreaElement>(null)
  const previewRef = useRef<HTMLDivElement>(null)
  const scrollSync = useRef<{ source: 'editor' | 'preview' | null; timer: number }>({ source: null, timer: 0 })
  const [dragging, setDragging] = useState(false)

  useEffect(() => {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(state))
    } catch {
      // storage full or unavailable — keep working in memory
    }
  }, [state])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return
      if (e.key.toLowerCase() === 'b') {
        e.preventDefault()
        setState((s) => ({ ...s, sidebarOpen: !s.sidebarOpen }))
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
  }, [])

  const [dropping, setDropping] = useState(false)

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

  // adopt changes written by another tab, but only while this tab is hidden
  // so we never clobber in-progress typing here
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === LS_KEY && document.hidden) setState(loadState())
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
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
    setState((s) => ({ ...s, docs: [fresh, ...s.docs], activeId: fresh.id, mode: 'split' }))
    requestAnimationFrame(() => editorRef.current?.focus())
  }

  const importFiles = async (files: FileList | File[]) => {
    const mdFiles = Array.from(files).filter(
      (f) => /\.(md|markdown|mdown|txt)$/i.test(f.name) || f.type === 'text/markdown' || f.type === 'text/plain',
    )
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

  const deleteDoc = (id: string) => {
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
    exportPdf(doc, kind === 'pdf-themed' ? 'themed' : 'formal', {
      accent,
      colorfulHeadings,
      readingWidth,
      fontStack: fontStack(font),
    })
  }

  const applySettings = (patch: Partial<Pick<AppState, 'accent' | 'colorfulHeadings' | 'readingWidth' | 'font'>>) =>
    setState((s) => ({ ...s, ...patch }))

  const setMode = (m: Mode) => setState((s) => ({ ...s, mode: m }))
  const selectDoc = (id: string) => setState((s) => ({ ...s, activeId: id }))
  const toggleSidebar = () => setState((s) => ({ ...s, sidebarOpen: !s.sidebarOpen }))
  const zoomBy = (delta: number) => setState((s) => ({ ...s, zoom: clampZoom(s.zoom + delta) }))
  const resetZoom = () => setState((s) => ({ ...s, zoom: 1 }))

  const wordCount = (doc.content.trim().match(/\S+/g) || []).length
  const previewHtml = useMemo(
    () => renderMarkdown(doc.content, { accent, colorfulHeadings }),
    [doc.content, accent, colorfulHeadings],
  )

  const showEditor = mode !== 'read'
  const showPreview = mode !== 'write'

  const appStyle = {
    '--accent': accent,
    '--reading-width': `${readingWidth}px`,
    '--reading-font': fontStack(font),
    '--zoom': zoom,
  } as CSSProperties

  return (
    <div className={'app' + (dragging ? ' resizing' : '')} style={appStyle}>
      {dropping && (
        <div className="drop-overlay">
          <div className="drop-card">
            <span className="drop-icon">↑</span>
            Drop .md files to import
          </div>
        </div>
      )}
      <Sidebar
        docs={docs}
        activeId={activeId}
        open={sidebarOpen}
        onSelect={selectDoc}
        onDelete={deleteDoc}
        onNew={newDoc}
        onImport={(files) => void importFiles(files)}
      />
      <div className="main">
        <TopBar
          title={doc.title}
          wordCount={wordCount}
          mode={mode}
          sidebarOpen={sidebarOpen}
          zoom={zoom}
          settings={{ accent, colorfulHeadings, readingWidth, font }}
          onTitleChange={(title) => updateActive({ title })}
          onModeChange={setMode}
          onToggleSidebar={toggleSidebar}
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
                onKeyDown={(e) => {
                  // keep Tab as indentation (2 spaces, matching the engine's nesting unit)
                  if (e.key === 'Tab' && !e.shiftKey) {
                    e.preventDefault()
                    // execCommand preserves native undo; fall back where unsupported
                    if (!document.execCommand('insertText', false, '  ')) {
                      const el = e.currentTarget
                      el.setRangeText('  ', el.selectionStart, el.selectionEnd, 'end')
                      el.dispatchEvent(new Event('input', { bubbles: true }))
                    }
                  }
                }}
                spellCheck={false}
                placeholder="# Start writing…"
              />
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
            <div className="preview-pane" ref={previewRef} onScroll={() => syncScroll('preview')}>
              <div className="preview-inner">
                {doc.content.trim() ? (
                  /* engine output is trusted local content authored by the user */
                  <div key={doc.id} dangerouslySetInnerHTML={{ __html: previewHtml }} />
                ) : (
                  <div className="preview-empty">Nothing to preview yet — start writing on the left.</div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default App
