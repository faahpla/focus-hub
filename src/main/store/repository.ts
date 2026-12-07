import Store from 'electron-store'
import { randomUUID } from 'node:crypto'
import type {
  AppData,
  Board,
  BoardCard,
  Idea,
  BrainNote,
  BrainTopic,
  Project,
  Session,
  Settings,
  Stats,
  Task
} from '../../shared/types'
import { XP_PER_LEVEL } from '../../shared/types'
import type {
  BudgetPlan,
  FinanceEntity,
  FinanceEntityMap,
  FinanceSettings
} from '../../shared/finance'
import { DEFAULT_FINANCE_SETTINGS, SEED_CATEGORIES, emptyFinanceData } from '../../shared/finance'
import type { PlannerEntity, PlannerEntityMap, PlannerSettings } from '../../shared/planner'
import { DEFAULT_PLANNER_SETTINGS } from '../../shared/planner'
import { emptyFlow } from '../../shared/flow'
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
const today = (): string => new Date().toISOString().slice(0, 10)

const DEFAULT_SETTINGS: Settings = {
  theme: 'dark',
  accentColor: '250 82% 68%',
  fontSans: 'Inter',
  timerFormat: 'mm:ss',
  defaultDurationMinutes: 45,
  defaultSound: 'none',
  masterVolume: 0.6,
  minimizeToTray: true,
  launchOnStartup: false,
  quickCaptureShortcut: 'CommandOrControl+Shift+Space',
  notificationsEnabled: true,
  musicSources: [],
  cardTagPresets: [],
  cardStepPresets: [...DEFAULT_STEP_PRESETS],
  cardTagHidden: [],
  cardStepHidden: [],
  flow: emptyFlow(),
  alwaysElevate: false
}

const DEFAULT_STATS: Stats = {
  xp: 0,
  level: 1,
  streakDays: 0,
  longestStreakDays: 0,
  totalFocusedSeconds: 0,
  totalSessions: 0,
  longestSessionSeconds: 0,
  days: [],
  achievements: [
    {
      id: 'first-session',
      title: 'Primeiro Foco',
      description: 'Complete sua primeira sessão',
      icon: 'Sparkles'
    },
    { id: 'hours-10', title: '10 Horas', description: 'Acumule 10 horas de foco', icon: 'Flame' },
    { id: 'hours-50', title: '50 Horas', description: 'Acumule 50 horas de foco', icon: 'Zap' },
    {
      id: 'hours-100',
      title: '100 Horas',
      description: 'Acumule 100 horas de foco',
      icon: 'Trophy'
    },
    {
      id: 'streak-7',
      title: 'Semana de Ferro',
      description: '7 dias consecutivos',
      icon: 'Calendar'
    },
    {
      id: 'streak-30',
      title: 'Mês Impecável',
      description: '30 dias consecutivos',
      icon: 'CalendarCheck'
    },
    {
      id: 'streak-100',
      title: 'Lenda do Foco',
      description: '100 dias consecutivos',
      icon: 'Crown'
    }
  ]
}

function seedProjects(): { projects: Project[]; tasks: Task[] } {
  const projectId = randomUUID()
  const project: Project = {
    id: projectId,
    name: 'Dopanimes',
    icon: 'Clapperboard',
    color: '270 80% 66%',
    description: 'Edição de episódios do canal.',
    defaultDurationMinutes: 45,
    defaultSound: 'lofi',
    flow: {
      launchApps: [],
      closeApps: [
        { id: randomUUID(), name: 'Discord', path: 'Discord.exe' },
        { id: randomUUID(), name: 'Steam', path: 'steam.exe' }
      ],
      openResources: [],
      blockSites: ['youtube.com', 'reddit.com', 'x.com', 'twitter.com', 'instagram.com'],
      allowSites: ['docs.google.com'],
      doNotDisturb: true,
      ultraFocus: true
    },
    createdAt: now(),
    updatedAt: now(),
    archived: false,
    order: 0
  }
  const task: Task = {
    id: randomUUID(),
    projectId,
    title: 'Editar Episódio 05',
    description: 'Corte, áudio, color e exportação do episódio 05.',
    checklist: [
      { id: randomUUID(), label: 'Cortar vídeo', done: false },
      { id: randomUUID(), label: 'Organizar mídia', done: false },
      { id: randomUUID(), label: 'Ajustar áudio', done: false },
      { id: randomUUID(), label: 'Zoom', done: false },
      { id: randomUUID(), label: 'Legendas', done: false },
      { id: randomUUID(), label: 'Color', done: false },
      { id: randomUUID(), label: 'Exportar', done: false },
      { id: randomUUID(), label: 'Upload', done: false }
    ],
    priority: 'high',
    status: 'todo',
    estimatedMinutes: 180,
    actualMinutes: 0,
    tags: ['edição', 'vídeo'],
    createdAt: now(),
    updatedAt: now(),
    order: 0
  }
  return { projects: [project], tasks: [task] }
}

function defaultData(): AppData {
  const seed = seedProjects()
  return {
    projects: seed.projects,
    tasks: seed.tasks,
    ideas: [],
    boards: [],
    cards: [],
    sessions: [],
    stats: DEFAULT_STATS,
    settings: DEFAULT_SETTINGS,
    finance: emptyFinanceData(),
    events: [],
    habits: [],
    plannerGoals: [],
    planner: { ...DEFAULT_PLANNER_SETTINGS },
    brainNotes: [],
    brainTopics: []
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
    } else if (!Array.isArray(data.settings.musicSources)) {
      data.settings.musicSources = DEFAULT_SETTINGS.musicSources
      changed = true
    } else if (data.settings.musicSources.some((s) => s.id === 'seed-lofi-girl')) {
      // The old seed pointed at a live stream that has since ended.
      data.settings.musicSources = data.settings.musicSources.filter(
        (s) => s.id !== 'seed-lofi-girl'
      )
      changed = true
    }
    if (data.settings && !Array.isArray(data.settings.cardTagPresets)) {
      data.settings.cardTagPresets = []
      changed = true
    }
    /*
      Free anyone stuck in the auto-elevation loop.

      With this on, launching quit the app instantly and relaunched it through
      UAC. Declining the prompt meant the app never opened at all. The startup
      auto-elevation is gone, and so is the flag that drove it.
    */
    if (data.settings && data.settings.alwaysElevate) {
      data.settings.alwaysElevate = false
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
    // Flow used to exist only inside projects, so a session without one did
    // nothing. Backfill the global config every launch until it's there.
    if (data.settings && !data.settings.flow) {
      data.settings.flow = emptyFlow()
      changed = true
    }
    if (!data.stats) {
      data.stats = DEFAULT_STATS
      changed = true
    } else if (!data.stats.achievements?.length) {
      data.stats.achievements = DEFAULT_STATS.achievements
      changed = true
    }
    for (const key of ['projects', 'tasks', 'ideas', 'boards', 'cards', 'sessions'] as const) {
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
    // Finance HUB arrived after the first releases — backfill the whole branch.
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
    // Focus Planner.
    for (const key of ['events', 'habits', 'plannerGoals', 'brainNotes', 'brainTopics'] as const) {
      if (!Array.isArray(data[key])) {
        ;(data[key] as unknown[]) = []
        changed = true
      }
    }
    // The Brain took over from the old ideas list: each idea comes into its
    // inbox once. The ideas themselves are left where they were.
    const brought = new Set(data.brainNotes.map((n) => n.fromIdeaId).filter(Boolean))
    for (const idea of data.ideas) {
      if (idea.archived || brought.has(idea.id) || !idea.content.trim()) continue
      data.brainNotes.push(noteFromText(idea.content, idea.createdAt, { fromIdeaId: idea.id }))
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

  // ---- Focus Planner ----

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

  // ---- Finance HUB ----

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

  replaceAll(data: AppData): AppData {
    return this.setAll(data)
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

  saveProject(project: Project): AppData {
    const data = this.getAll()
    const idx = data.projects.findIndex((p) => p.id === project.id)
    project.updatedAt = now()
    if (idx >= 0) data.projects[idx] = project
    else data.projects.push({ ...project, order: data.projects.length })
    return this.setAll(data)
  }

  deleteProject(id: string): AppData {
    const data = this.getAll()
    data.projects = data.projects.filter((p) => p.id !== id)
    const orphanTasks = new Set(data.tasks.filter((t) => t.projectId === id).map((t) => t.id))
    data.tasks = data.tasks.filter((t) => t.projectId !== id)
    // Boards survive a deleted project — they just lose the link, and any card
    // that pointed at one of the removed tasks becomes a plain card again.
    data.boards = data.boards.map((b) =>
      b.projectId === id ? { ...b, projectId: undefined, updatedAt: now() } : b
    )
    data.cards = data.cards.map((c) =>
      c.taskId && orphanTasks.has(c.taskId) ? { ...c, taskId: undefined, updatedAt: now() } : c
    )
    // Money already spent stays on the books — it just stops being attributed.
    data.finance.transactions = data.finance.transactions.map((t) =>
      t.projectId === id ? { ...t, projectId: undefined } : t
    )
    data.finance.goals = data.finance.goals.map((g) =>
      g.projectId === id ? { ...g, projectId: undefined } : g
    )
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

  saveIdea(idea: Idea): AppData {
    const data = this.getAll()
    const idx = data.ideas.findIndex((i) => i.id === idea.id)
    if (idx >= 0) data.ideas[idx] = idea
    else data.ideas.unshift(idea)
    return this.setAll(data)
  }

  deleteIdea(id: string): AppData {
    const data = this.getAll()
    data.ideas = data.ideas.filter((i) => i.id !== id)
    return this.setAll(data)
  }

  /**
   * Upsert notes as given. The screen stamps updatedAt on a real edit; an
   * import keeps the dates of what it brought in, so the list order holds.
   */
  saveBrainNotes(notes: BrainNote[]): AppData {
    const data = this.getAll()
    const byId = new Map(data.brainNotes.map((n) => [n.id, n]))
    for (const note of notes) byId.set(note.id, note)
    data.brainNotes = Array.from(byId.values())
    return this.setAll(data)
  }

  deleteBrainNote(id: string): AppData {
    const data = this.getAll()
    data.brainNotes = data.brainNotes.filter((n) => n.id !== id)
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

  saveStats(stats: Stats): AppData {
    const data = this.getAll()
    data.stats = stats
    return this.setAll(data)
  }

  saveSettings(settings: Settings): AppData {
    const data = this.getAll()
    data.settings = settings
    return this.setAll(data)
  }

  /**
   * Record a finished session and update aggregate stats, XP, level, streak,
   * daily heatmap buckets and achievement unlocks in one pass.
   */
  recordSession(session: Session): AppData {
    const data = this.getAll()
    data.sessions.unshift(session)

    const stats = data.stats
    stats.totalSessions += 1
    stats.totalFocusedSeconds += session.focusedSeconds
    stats.longestSessionSeconds = Math.max(stats.longestSessionSeconds, session.focusedSeconds)

    // XP: 1 xp per focused minute, +50 bonus if the full session completed.
    const gainedXp = Math.round(session.focusedSeconds / 60) + (session.completed ? 50 : 0)
    stats.xp += gainedXp
    stats.level = Math.max(1, Math.floor(stats.xp / XP_PER_LEVEL) + 1)

    // Daily heatmap bucket.
    const day = session.startedAt.slice(0, 10)
    const bucket = stats.days.find((d) => d.date === day)
    if (bucket) {
      bucket.focusedSeconds += session.focusedSeconds
      bucket.sessions += 1
    } else {
      stats.days.push({ date: day, focusedSeconds: session.focusedSeconds, sessions: 1 })
    }

    // Streak.
    const t = today()
    if (stats.lastActiveDate !== t) {
      const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10)
      stats.streakDays = stats.lastActiveDate === yesterday ? stats.streakDays + 1 : 1
      stats.lastActiveDate = t
      stats.longestStreakDays = Math.max(stats.longestStreakDays, stats.streakDays)
    }

    this.unlockAchievements(stats)
    return this.setAll(data)
  }

  private unlockAchievements(stats: Stats): void {
    const hours = stats.totalFocusedSeconds / 3600
    const unlock = (id: string, cond: boolean): void => {
      const a = stats.achievements.find((x) => x.id === id)
      if (a && !a.unlockedAt && cond) a.unlockedAt = now()
    }
    unlock('first-session', stats.totalSessions >= 1)
    unlock('hours-10', hours >= 10)
    unlock('hours-50', hours >= 50)
    unlock('hours-100', hours >= 100)
    unlock('streak-7', stats.streakDays >= 7)
    unlock('streak-30', stats.streakDays >= 30)
    unlock('streak-100', stats.streakDays >= 100)
  }
}
