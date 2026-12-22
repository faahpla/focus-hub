import { create } from 'zustand'
import type {
  AppData,
  Board,
  BoardCard,
  BrainNote,
  BrainTopic,
  Settings,
  Task
} from '@shared/types'
import type { BudgetPlan, FinanceEntity, FinanceEntityMap, FinanceSettings } from '@shared/finance'
import { emptyFinanceData } from '@shared/finance'
import type { PlannerEntity, PlannerEntityMap, PlannerSettings } from '@shared/planner'
import { DEFAULT_PLANNER_SETTINGS } from '@shared/planner'

interface AppState extends AppData {
  loaded: boolean
  init: () => Promise<void>
  hydrate: (data: AppData) => void

  saveTask: (task: Task) => Promise<void>
  saveTasks: (tasks: Task[]) => Promise<void>
  deleteTask: (id: string) => Promise<void>
  saveBrainNotes: (notes: BrainNote[]) => Promise<void>
  trashBrainNote: (id: string) => Promise<void>
  restoreBrainNote: (id: string) => Promise<void>
  purgeBrainTrash: (id?: string) => Promise<void>
  /** Resolves to whether the card was created; only then is the note gone. */
  noteToCard: (noteId: string, card: BoardCard) => Promise<boolean>
  saveBrainTopics: (topics: BrainTopic[]) => Promise<void>
  saveBoard: (board: Board) => Promise<void>
  deleteBoard: (id: string) => Promise<void>
  saveCard: (card: BoardCard) => Promise<void>
  saveCards: (cards: BoardCard[]) => Promise<void>
  deleteCard: (id: string) => Promise<void>
  saveSettings: (patch: Partial<Settings>) => Promise<void>

  saveFinance: <K extends FinanceEntity>(
    entity: K,
    items: FinanceEntityMap[K] | FinanceEntityMap[K][]
  ) => Promise<void>
  deleteFinance: (entity: FinanceEntity, id: string) => Promise<void>
  deleteTransactions: (ids: string[]) => Promise<void>
  saveBudget: (plan: BudgetPlan) => Promise<void>
  saveFinanceSettings: (patch: Partial<FinanceSettings>) => Promise<void>

  savePlanner: <K extends PlannerEntity>(
    entity: K,
    items: PlannerEntityMap[K] | PlannerEntityMap[K][]
  ) => Promise<void>
  deletePlanner: (entity: PlannerEntity, id: string) => Promise<void>
  savePlannerSettings: (patch: Partial<PlannerSettings>) => Promise<void>
}

const EMPTY: AppData = {
  projects: [],
  tasks: [],
  ideas: [],
  boards: [],
  cards: [],
  settings: {
    theme: 'dark',
    accentColor: '250 82% 68%',
    fontSans: 'Inter',
    minimizeToTray: true,
    quickCaptureShortcut: 'CommandOrControl+Shift+Space',
    cardTagPresets: [],
    cardStepPresets: [],
    cardTagHidden: [],
    cardStepHidden: []
  },
  finance: emptyFinanceData(),
  events: [],
  habits: [],
  plannerGoals: [],
  planner: { ...DEFAULT_PLANNER_SETTINGS },
  brainNotes: [],
  brainTopics: [],
  brainTrash: []
}

export const useAppStore = create<AppState>((set, get) => ({
  ...EMPTY,
  loaded: false,

  init: async () => {
    const data = await window.focusHub.getAllData()
    set({ ...data, loaded: true })
    window.focusHub.onDataChanged((fresh) => set({ ...fresh }))
  },

  hydrate: (data) => set({ ...data }),

  saveTask: async (task) => set({ ...(await window.focusHub.saveTask(task)) }),
  saveTasks: async (tasks) => set({ ...(await window.focusHub.saveTasks(tasks)) }),
  deleteTask: async (id) => set({ ...(await window.focusHub.deleteTask(id)) }),
  saveBrainNotes: async (notes) => {
    /*
      On screen at once, before the disk answers. Edits build on the copy in
      this store, so two made back to back — a title and the text under it —
      would otherwise both start from the old note, and the second would undo
      the first.
    */
    set((s) => {
      const byId = new Map(s.brainNotes.map((n) => [n.id, n]))
      for (const note of notes) byId.set(note.id, note)
      return { brainNotes: [...byId.values()] }
    })
    set({ ...(await window.focusHub.saveBrainNotes(notes)) })
  },
  trashBrainNote: async (id) => set({ ...(await window.focusHub.trashBrainNote(id)) }),
  restoreBrainNote: async (id) => set({ ...(await window.focusHub.restoreBrainNote(id)) }),
  purgeBrainTrash: async (id) => set({ ...(await window.focusHub.purgeBrainTrash(id)) }),
  noteToCard: async (noteId, card) => {
    const res = await window.focusHub.noteToCard(noteId, card)
    set({ ...res.data })
    return res.ok
  },
  saveBrainTopics: async (topics) => set({ ...(await window.focusHub.saveBrainTopics(topics)) }),
  saveBoard: async (board) => set({ ...(await window.focusHub.saveBoard(board)) }),
  deleteBoard: async (id) => set({ ...(await window.focusHub.deleteBoard(id)) }),
  saveCard: async (card) => set({ ...(await window.focusHub.saveCard(card)) }),
  saveCards: async (cards) => set({ ...(await window.focusHub.saveCards(cards)) }),
  deleteCard: async (id) => set({ ...(await window.focusHub.deleteCard(id)) }),
  saveSettings: async (patch) => {
    const next = { ...get().settings, ...patch }
    set({ ...(await window.focusHub.saveSettings(next)) })
  },

  saveFinance: async (entity, items) =>
    set({ ...(await window.focusHub.saveFinance(entity, items)) }),
  deleteFinance: async (entity, id) =>
    set({ ...(await window.focusHub.deleteFinance(entity, id)) }),
  deleteTransactions: async (ids) => set({ ...(await window.focusHub.deleteTransactions(ids)) }),
  saveBudget: async (plan) => set({ ...(await window.focusHub.saveBudget(plan)) }),
  saveFinanceSettings: async (patch) => {
    const next = { ...get().finance.settings, ...patch }
    set({ ...(await window.focusHub.saveFinanceSettings(next)) })
  },

  savePlanner: async (entity, items) =>
    set({ ...(await window.focusHub.savePlanner(entity, items)) }),
  deletePlanner: async (entity, id) =>
    set({ ...(await window.focusHub.deletePlanner(entity, id)) }),
  savePlannerSettings: async (patch) => {
    const next = { ...get().planner, ...patch }
    set({ ...(await window.focusHub.savePlannerSettings(next)) })
  }
}))
