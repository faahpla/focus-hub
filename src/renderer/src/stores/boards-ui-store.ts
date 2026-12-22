import { create } from 'zustand'

const LAST_BOARD_KEY = 'focus-hub:last-board'
const TABS_KEY = 'focus-hub:space-tabs'

/** What a space is showing: the summary, its board, or its pages. */
export type SpaceTab = 'geral' | 'quadro' | 'paginas'

function read<T>(key: string, parse: (raw: string) => T, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw === null ? fallback : parse(raw)
  } catch {
    return fallback
  }
}

function write(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch {
    /* the choice just won't survive a restart */
  }
}

interface BoardsUiState {
  /** The space on screen. Survives restarts. */
  selectedId: string | null
  /** The tab each space was left on. */
  tabs: Record<string, SpaceTab>
  /** The page each space has open. */
  pages: Record<string, string | null>
  select: (id: string | null) => void
  setTab: (boardId: string, tab: SpaceTab) => void
  /** Show a page in its space, or the space's page list with null. */
  openPage: (boardId: string, noteId: string | null) => void
}

/**
 * Which space is open and what it shows, kept outside the page so something
 * that is not the page — the sidebar, the search, a notice saying a card went
 * to another board — can switch to it.
 */
export const useBoardsUiStore = create<BoardsUiState>((set, get) => ({
  selectedId: read(LAST_BOARD_KEY, (raw) => raw, null as string | null),
  tabs: read(TABS_KEY, (raw) => JSON.parse(raw) as Record<string, SpaceTab>, {}),
  pages: {},
  select: (id) => {
    write(LAST_BOARD_KEY, id)
    set({ selectedId: id })
  },
  setTab: (boardId, tab) => {
    const tabs = { ...get().tabs, [boardId]: tab }
    write(TABS_KEY, JSON.stringify(tabs))
    set({ tabs })
  },
  openPage: (boardId, noteId) => {
    set((s) => ({ pages: { ...s.pages, [boardId]: noteId } }))
    get().setTab(boardId, 'paginas')
  }
}))
