import Store from 'electron-store'
import { randomUUID } from 'node:crypto'
import type {
  AppData,
  Board,
  BoardCard,
  BrainNote,
  BrainTopic,
  Settings,
  Task,
  TrashedNote
} from '../../shared/types'
import { TRASH_DAYS } from '../../shared/types'
import type {
  BudgetPlan,
  FinanceEntity,
  FinanceEntityMap,
  FinanceSettings
} from '../../shared/finance'
import { DEFAULT_FINANCE_SETTINGS, SEED_CATEGORIES, emptyFinanceData } from '../../shared/finance'
import type { PlannerEntity, PlannerEntityMap, PlannerSettings } from '../../shared/planner'
import { DEFAULT_PLANNER_SETTINGS } from '../../shared/planner'
import { noteFromText } from '../../shared/brain'

/** The steps a video actually goes through — offered as one-click chips. */
const DEFAULT_STEP_PRESETS = ['Roteiro', 'Gravação', 'Edição', 'Thumb', 'Publicar']

const now = (): string => new Date().toISOString()

/** Every new card starts with the production steps, unless it already brings its own. */
function withDefaultSteps(card: BoardCard): BoardCard {
  if (card.checklist?.length) return card
  return {
    ...card,
    checklist: DEFAULT_STEP_PRESETS.map((label) => ({ id: randomUUID(), label, done: false }))
  }
}

const DEFAULT_SETTINGS: Settings = {
  theme: 'dark',
  accentColor: '250 82% 68%',
  fontSans: 'Inter',
  minimizeToTray: true,
  quickCaptureShortcut: 'CommandOrControl+Shift+Space',
  cardTagPresets: [],
  cardStepPresets: [...DEFAULT_STEP_PRESETS],
  cardTagHidden: [],
  cardStepHidden: []
}

function defaultData(): AppData {
  return {
    projects: [],
    tasks: [],
    ideas: [],
    boards: [],
    cards: [],
    settings: DEFAULT_SETTINGS,
    finance: emptyFinanceData(),
    events: [],
    habits: [],
    plannerGoals: [],
    planner: { ...DEFAULT_PLANNER_SETTINGS },
    brainNotes: [],
    brainTopics: [],
    brainTrash: []
  }
}

/**
 * Repository — the single gateway to persisted app data. Everything is kept in
 * one electron-store JSON document so backup/restore is trivial. All mutations
 * return the full, fresh AppData so the renderer can replace its cache atomically.
 */
export class Repository {
  private store: Store<{ data: AppData }>

  constructor() {
    this.store = new Store<{ data: AppData }>({
      name: 'focus-hub-data',
      defaults: { data: defaultData() }
    })
    this.migrate()
  }

  /** Fill in any newly-added fields on older saved documents. */
  private migrate(): void {
    const data = this.store.get('data')
    let changed = false
    if (!data.settings) {
      data.settings = DEFAULT_SETTINGS
      changed = true
    }
    if (data.settings && !Array.isArray(data.settings.cardTagPresets)) {
      data.settings.cardTagPresets = []
      changed = true
    }
    if (data.settings && !Array.isArray(data.settings.cardStepPresets)) {
      data.settings.cardStepPresets = [...DEFAULT_STEP_PRESETS]
      changed = true
    }
    if (data.settings && !Array.isArray(data.settings.cardTagHidden)) {
      data.settings.cardTagHidden = []
      changed = true
    }
    if (data.settings && !Array.isArray(data.settings.cardStepHidden)) {
      data.settings.cardStepHidden = []
      changed = true
    }
    for (const key of ['projects', 'tasks', 'ideas', 'boards', 'cards'] as const) {
      if (!Array.isArray(data[key])) {
        ;(data[key] as unknown[]) = []
        changed = true
      }
    }
    // Cards gained `assets` after the first Kanban release.
    for (const card of data.cards) {
      if (!Array.isArray(card.assets)) {
        card.assets = []
        changed = true
      }
      if (!Array.isArray(card.tags)) {
        card.tags = []
        changed = true
      }
    }
    // Finance arrived after the first releases — backfill the whole branch.
    if (!data.finance) {
      data.finance = emptyFinanceData()
      changed = true
    } else {
      const fin = data.finance
      for (const key of [
        'accounts',
        'cards',
        'categories',
        'transactions',
        'recurring',
        'goals',
        'budgets'
      ] as const) {
        if (!Array.isArray(fin[key])) {
          ;(fin[key] as unknown[]) = []
          changed = true
        }
      }
      if (fin.categories.length === 0) {
        fin.categories = SEED_CATEGORIES.map((c) => ({ ...c, archived: false }))
        changed = true
      }
      const settings = { ...DEFAULT_FINANCE_SETTINGS, ...(fin.settings ?? {}) }
      if (JSON.stringify(settings) !== JSON.stringify(fin.settings)) {
        fin.settings = settings
        changed = true
      }
      for (const tx of fin.transactions) {
        if (!Array.isArray(tx.tags)) {
          tx.tags = []
          changed = true
        }
      }
    }
    // Planner.
    for (const key of [
      'events',
      'habits',
      'plannerGoals',
      'brainNotes',
      'brainTopics',
      'brainTrash'
    ] as const) {
      if (!Array.isArray(data[key])) {
        ;(data[key] as unknown[]) = []
        changed = true
      }
    }
    // Notes took over from the old ideas list: each idea comes into the
    // inbox once. The ideas themselves are left where they were.
    const brought = new Set(
      [...data.brainNotes, ...data.brainTrash].map((n) => n.fromIdeaId).filter(Boolean)
    )
    for (const idea of data.ideas) {
      if (idea.archived || brought.has(idea.id) || !idea.content.trim()) continue
      data.brainNotes.push(noteFromText(idea.content, idea.createdAt, { fromIdeaId: idea.id }))
      changed = true
    }
    // A note that became a card has done its job. New ones go to the trash as
    // they turn; these did before that existed.
    const cardIds = new Set(data.cards.map((c) => c.id))
    const became = data.brainNotes.filter((n) => n.cardId && cardIds.has(n.cardId))
    if (became.length > 0) {
      const gone = new Set(became.map((n) => n.id))
      data.brainTrash.push(...became.map((n) => ({ ...n, trashedAt: now() })))
      data.brainNotes = data.brainNotes
        .filter((n) => !gone.has(n.id))
        .map((n) => (n.parentId && gone.has(n.parentId) ? { ...n, parentId: undefined } : n))
      changed = true
    }
    // The trash empties itself.
    const limit = Date.now() - TRASH_DAYS * 24 * 60 * 60 * 1000
    const kept = data.brainTrash.filter((n) => new Date(n.trashedAt).getTime() > limit)
    if (kept.length !== data.brainTrash.length) {
      data.brainTrash = kept
      changed = true
    }
    /*
      Money used to point at a project. Projects gave way to spaces, one per
      board, so the link moves to the board the project was tied to.
      With no such board it stays as it was: nothing shows it, nothing is lost.
    */
    const spaceOf = new Map(
      data.boards.flatMap((b) => (b.projectId ? [[b.projectId, b.id] as const] : []))
    )
    for (const row of [...data.finance.transactions, ...data.finance.goals] as {
      projectId?: string
      boardId?: string
    }[]) {
      const space = row.projectId && spaceOf.get(row.projectId)
      if (!space) continue
      row.boardId ??= space
      delete row.projectId
      changed = true
    }
    const planner = { ...DEFAULT_PLANNER_SETTINGS, ...(data.planner ?? {}) }
    // The deliveries-first home leaves the finance summary out; once, so the
    // switch in Ajustes can bring it back for good.
    if (!planner.homeV2) {
      planner.showFinanceOnToday = false
      planner.homeV2 = true
    }
    if (JSON.stringify(planner) !== JSON.stringify(data.planner)) {
      data.planner = planner
      changed = true
    }
    // Hours of focus were counted by the timer, which is gone. Those goals
    // go on, counted by hand.
    for (const goal of data.plannerGoals) {
      if ((goal.metric as string) !== 'hours') continue
      goal.metric = 'manual'
      changed = true
    }
    for (const habit of data.habits) {
      if (!habit.checkins || typeof habit.checkins !== 'object') {
        habit.checkins = {}
        changed = true
      }
    }
    // A card used to point at a single task. Invert the link so a card can be
    // a deliverable made of many tasks, and drop the old one-to-one field.
    for (const card of data.cards) {
      if (!card.taskId) continue
      const task = data.tasks.find((t) => t.id === card.taskId)
      if (task && !task.cardId) task.cardId = card.id
      delete card.taskId
      changed = true
    }

    /*
      A card's steps used to be real Tasks pointing at it — schedulable, with
      dependencies, each one an item to manage. One video became six things to
      track. The card is the task; its steps are a checklist you tick while
      focusing on it.

      Fold every card-owned task into its card's checklist and drop the task.
      Titles and done state survive, so nothing the user typed is lost.
    */
    const owned = data.tasks.filter((t) => t.cardId)
    if (owned.length > 0) {
      for (const card of data.cards) {
        const steps = owned.filter((t) => t.cardId === card.id).sort((a, b) => a.order - b.order)
        if (steps.length === 0) continue
        const items = card.checklist ?? []
        for (const step of steps) {
          items.push({
            id: step.id,
            label: step.title,
            done: step.status === 'done'
          })
          // A step could carry its own checklist; keep those lines too.
          for (const sub of step.checklist ?? []) items.push({ ...sub, id: randomUUID() })
        }
        card.checklist = items
      }
      // Orphans (card already deleted) go too — they were invisible anyway.
      data.tasks = data.tasks.filter((t) => !t.cardId)
      changed = true
    }
    if (changed) this.store.set('data', data)
  }

  // ---- Planner ----

  savePlanner<K extends PlannerEntity>(entity: K, items: PlannerEntityMap[K][]): AppData {
    const data = this.getAll()
    const list = data[entity] as { id: string }[]
    const byId = new Map(list.map((item) => [item.id, item]))
    for (const item of items) byId.set(item.id, item)
    ;(data[entity] as unknown) = Array.from(byId.values())
    return this.setAll(data)
  }

  /** Removes a planner entity, leaving the work that referenced it intact. */
  deletePlanner(entity: PlannerEntity, id: string): AppData {
    const data = this.getAll()
    ;(data[entity] as unknown) = (data[entity] as { id: string }[]).filter((i) => i.id !== id)

    if (entity === 'plannerGoals') {
      data.tasks = data.tasks.map((t) => (t.goalId === id ? { ...t, goalId: undefined } : t))
    }
    if (entity === 'habits') {
      data.plannerGoals = data.plannerGoals.map((g) =>
        g.habitId === id ? { ...g, habitId: undefined } : g
      )
    }
    return this.setAll(data)
  }

  savePlannerSettings(settings: PlannerSettings): AppData {
    const data = this.getAll()
    data.planner = settings
    return this.setAll(data)
  }

  // ---- Finance ----

  /**
   * Upsert into any finance collection. One generic path keeps the IPC surface
   * small: a new collection is a new key in FinanceEntityMap, nothing else.
   */
  saveFinance<K extends FinanceEntity>(entity: K, items: FinanceEntityMap[K][]): AppData {
    const data = this.getAll()
    const list = data.finance[entity] as { id: string }[]
    const byId = new Map(list.map((item) => [item.id, item]))
    for (const item of items) byId.set(item.id, item)
    ;(data.finance[entity] as unknown) = Array.from(byId.values())
    return this.setAll(data)
  }

  /**
   * Delete from a finance collection, keeping references honest. Nothing here
   * cascades into deleting a user's transactions — history survives, it just
   * loses the link, the same rule boards follow for projects.
   */
  deleteFinance(entity: FinanceEntity, id: string): AppData {
    const data = this.getAll()
    const fin = data.finance
    ;(fin[entity] as unknown) = (fin[entity] as { id: string }[]).filter((i) => i.id !== id)

    switch (entity) {
      case 'accounts':
        fin.transactions = fin.transactions.map((t) =>
          t.accountId === id || t.toAccountId === id
            ? {
                ...t,
                accountId: t.accountId === id ? undefined : t.accountId,
                toAccountId: t.toAccountId === id ? undefined : t.toAccountId
              }
            : t
        )
        fin.cards = fin.cards.map((c) => (c.accountId === id ? { ...c, accountId: undefined } : c))
        fin.recurring = fin.recurring.map((r) =>
          r.accountId === id ? { ...r, accountId: undefined } : r
        )
        fin.goals = fin.goals.map((g) => (g.accountId === id ? { ...g, accountId: undefined } : g))
        break
      case 'cards':
        fin.transactions = fin.transactions.map((t) =>
          t.cardId === id ? { ...t, cardId: undefined } : t
        )
        fin.recurring = fin.recurring.map((r) =>
          r.cardId === id ? { ...r, cardId: undefined } : r
        )
        break
      case 'categories': {
        // Subcategories of a removed parent are promoted, not destroyed.
        fin.categories = fin.categories.map((c) =>
          c.parentId === id ? { ...c, parentId: undefined } : c
        )
        fin.transactions = fin.transactions.map((t) =>
          t.categoryId === id || t.subcategoryId === id
            ? {
                ...t,
                categoryId: t.categoryId === id ? undefined : t.categoryId,
                subcategoryId: t.subcategoryId === id ? undefined : t.subcategoryId
              }
            : t
        )
        fin.recurring = fin.recurring.map((r) =>
          r.categoryId === id ? { ...r, categoryId: undefined } : r
        )
        fin.budgets = fin.budgets.map((b) => ({
          ...b,
          categories: b.categories.filter((c) => c.categoryId !== id)
        }))
        break
      }
      case 'recurring':
        // Rows already generated stay — they are real, past money movements.
        fin.transactions = fin.transactions.map((t) =>
          t.recurringId === id ? { ...t, recurringId: undefined } : t
        )
        break
      case 'goals':
        fin.transactions = fin.transactions.map((t) =>
          t.goalId === id ? { ...t, goalId: undefined } : t
        )
        break
      case 'transactions':
        break
    }
    return this.setAll(data)
  }

  /** Delete several transactions at once (a whole installment group). */
  deleteTransactions(ids: string[]): AppData {
    const data = this.getAll()
    const drop = new Set(ids)
    data.finance.transactions = data.finance.transactions.filter((t) => !drop.has(t.id))
    return this.setAll(data)
  }

  saveBudget(plan: BudgetPlan): AppData {
    const data = this.getAll()
    const idx = data.finance.budgets.findIndex((b) => b.month === plan.month)
    if (idx >= 0) data.finance.budgets[idx] = plan
    else data.finance.budgets.push(plan)
    return this.setAll(data)
  }

  saveFinanceSettings(settings: FinanceSettings): AppData {
    const data = this.getAll()
    data.finance.settings = settings
    return this.setAll(data)
  }

  getAll(): AppData {
    return this.store.get('data')
  }

  private setAll(data: AppData): AppData {
    this.store.set('data', data)
    return data
  }

  /**
   * Swap the whole document — an import, or a backup brought back. It may
   * come from an older version, so it goes through the same upgrade a file
   * gets at startup; without it, lists that version lacked broke the screen.
   */
  replaceAll(data: AppData): AppData {
    this.setAll(data)
    this.migrate()
    return this.getAll()
  }

  /**
   * Apply a change that came from somewhere other than the screen — the
   * cloud, for shared boards. Returning false from `change` means nothing
   * changed: the file is left alone and null comes back, so callers skip
   * telling the windows about a write that did not happen.
   */
  apply(change: (data: AppData) => boolean | void): AppData | null {
    const data = this.getAll()
    if (change(data) === false) return null
    return this.setAll(data)
  }

  saveTask(task: Task): AppData {
    const data = this.getAll()
    const idx = data.tasks.findIndex((t) => t.id === task.id)
    task.updatedAt = now()
    if (idx >= 0) data.tasks[idx] = task
    else data.tasks.push({ ...task, order: data.tasks.length })
    return this.setAll(data)
  }

  /** Upsert several tasks at once (used for drag-and-drop reordering). */
  saveTasks(tasks: Task[]): AppData {
    const data = this.getAll()
    const byId = new Map(data.tasks.map((t) => [t.id, t]))
    for (const task of tasks) byId.set(task.id, { ...task, updatedAt: now() })
    data.tasks = Array.from(byId.values())
    return this.setAll(data)
  }

  deleteTask(id: string): AppData {
    const data = this.getAll()
    data.tasks = data.tasks
      .filter((t) => t.id !== id)
      // A dependency on a task that no longer exists would block its
      // dependants forever, so the link goes with it.
      .map((t) =>
        t.blockedBy?.includes(id)
          ? { ...t, blockedBy: t.blockedBy.filter((b) => b !== id), updatedAt: now() }
          : t
      )
    return this.setAll(data)
  }

  saveBoard(board: Board): AppData {
    const data = this.getAll()
    const idx = data.boards.findIndex((b) => b.id === board.id)
    board.updatedAt = now()
    if (idx >= 0) data.boards[idx] = board
    else data.boards.push({ ...board, order: data.boards.length })
    return this.setAll(data)
  }

  deleteBoard(id: string): AppData {
    const data = this.getAll()
    data.boards = data.boards.filter((b) => b.id !== id)
    // Cards belong to their board; the tasks they produced are kept — they are
    // real work, often already timed and counted towards goals.
    const dropped = new Set(data.cards.filter((c) => c.boardId === id).map((c) => c.id))
    data.cards = data.cards.filter((c) => c.boardId !== id)
    // Pages were written by hand: they outlive the space, as loose notes.
    data.brainNotes = data.brainNotes.map((n) =>
      n.boardId === id ? { ...n, boardId: undefined, parentId: undefined } : n
    )
    data.tasks = data.tasks.map((t) =>
      t.cardId && dropped.has(t.cardId) ? { ...t, cardId: undefined, updatedAt: now() } : t
    )
    return this.setAll(data)
  }

  saveCard(card: BoardCard): AppData {
    const data = this.getAll()
    const idx = data.cards.findIndex((c) => c.id === card.id)
    card.updatedAt = now()
    if (idx >= 0) data.cards[idx] = card
    else data.cards.push(withDefaultSteps(card))
    return this.setAll(data)
  }

  /** Upsert several cards at once (used when dragging between columns). */
  saveCards(cards: BoardCard[]): AppData {
    const data = this.getAll()
    const byId = new Map(data.cards.map((c) => [c.id, c]))
    for (const card of cards) {
      const fresh = byId.has(card.id) ? card : withDefaultSteps(card)
      byId.set(card.id, { ...fresh, updatedAt: now() })
    }
    data.cards = Array.from(byId.values())
    return this.setAll(data)
  }

  deleteCard(id: string): AppData {
    const data = this.getAll()
    data.cards = data.cards.filter((c) => c.id !== id)
    data.tasks = data.tasks.map((t) =>
      t.cardId === id ? { ...t, cardId: undefined, updatedAt: now() } : t
    )
    return this.setAll(data)
  }

  /**
   * Upsert notes as given. The screen stamps updatedAt on a real edit; an
   * import keeps the dates of what it brought in, so the list order holds.
   */
  saveBrainNotes(notes: BrainNote[]): AppData {
    const data = this.getAll()
    const byId = new Map(data.brainNotes.map((n) => [n.id, n]))
    // An autosave can arrive just after its note went to the trash; writing it
    // would bring the note back beside its own trashed copy.
    const trashed = new Set(data.brainTrash.map((n) => n.id))
    for (const note of notes) if (!trashed.has(note.id)) byId.set(note.id, note)
    data.brainNotes = Array.from(byId.values())
    return this.setAll(data)
  }

  /**
   * Move a note to the trash. The pages under it go along — unless it is
   * leaving because it became a card: then they move up to where it was.
   */
  trashBrainNote(id: string, becameCard?: string): AppData {
    const data = this.getAll()
    const root = data.brainNotes.find((n) => n.id === id)
    if (!root) return data

    const gone = new Set([id])
    if (!becameCard) {
      // Pages can nest: keep going until a pass finds nothing new.
      for (let before = 0; before !== gone.size;) {
        before = gone.size
        for (const n of data.brainNotes) if (n.parentId && gone.has(n.parentId)) gone.add(n.id)
      }
    }
    const trashedAt = now()
    const trashed: TrashedNote[] = data.brainNotes
      .filter((n) => gone.has(n.id))
      .map((n) => ({
        ...n,
        trashedAt,
        ...(n.id === id ? { cardId: becameCard } : { trashedWith: id })
      }))
    data.brainTrash = [...trashed, ...data.brainTrash]
    data.brainNotes = data.brainNotes
      .filter((n) => !gone.has(n.id))
      .map((n) => (n.parentId === id ? { ...n, parentId: root.parentId } : n))
    return this.setAll(data)
  }

  /** Bring a note back, with the pages that went to the trash along with it. */
  restoreBrainNote(id: string): AppData {
    const data = this.getAll()
    const back = data.brainTrash.filter((n) => n.id === id || n.trashedWith === id)
    if (back.length === 0) return data
    const ids = new Set(back.map((n) => n.id))
    const boards = new Set(data.boards.map((b) => b.id))
    const alive = new Set([...data.brainNotes.map((n) => n.id), ...ids])
    data.brainTrash = data.brainTrash.filter((n) => !ids.has(n.id))
    data.brainNotes = [
      ...data.brainNotes,
      ...back.map(({ trashedAt: _at, trashedWith: _with, cardId: _card, ...note }) => ({
        ...note,
        // Its space or its parent page may be gone by now.
        boardId: note.boardId && boards.has(note.boardId) ? note.boardId : undefined,
        parentId: note.parentId && alive.has(note.parentId) ? note.parentId : undefined
      }))
    ]
    return this.setAll(data)
  }

  /** Delete one trashed note for good (and what went with it), or all of them. */
  purgeBrainTrash(id?: string): AppData {
    const data = this.getAll()
    data.brainTrash = id ? data.brainTrash.filter((n) => n.id !== id && n.trashedWith !== id) : []
    return this.setAll(data)
  }

  /** The whole topic list at once: it is short and edited as a list. */
  saveBrainTopics(topics: BrainTopic[]): AppData {
    const data = this.getAll()
    data.brainTopics = topics
    // A note keeps only topics that still exist.
    const ids = new Set(topics.map((t) => t.id))
    for (const note of data.brainNotes) {
      if (note.topics.some((t) => !ids.has(t))) note.topics = note.topics.filter((t) => ids.has(t))
    }
    return this.setAll(data)
  }

  saveSettings(settings: Settings): AppData {
    const data = this.getAll()
    data.settings = settings
    return this.setAll(data)
  }
}
