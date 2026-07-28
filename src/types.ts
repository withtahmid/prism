export interface Doc {
  id: string
  title: string
  content: string
  updated: number
}

export type Mode = 'write' | 'split' | 'read'

export interface AppState {
  docs: Doc[]
  activeId: string
  mode: Mode
  sidebarOpen: boolean
  outlineOpen: boolean
  splitRatio: number
  zoom: number
  accent: string
  colorfulHeadings: boolean
  readingWidth: number
  font: string
}
