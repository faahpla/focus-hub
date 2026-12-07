/**
 * Focus HUB — Domain types shared between the Electron main process and the
 * React renderer. This is the single source of truth for the data contract.
 */

import type { FinanceData } from './finance'
import type { CalendarEvent, Habit, PlannerGoal, PlannerSettings } from './planner'
import type { BoardShare } from './sync'

export type ID = string

export type ThemeName = 'dark' | 'oled' | 'graphite' | 'midnight'

export type AmbientSound =
  | 'none'
  | 'rain'
  | 'cafe'
  | 'forest'
  | 'white-noise'
  | 'lofi'
  | 'brown-noise'

export type Priority = 'low' | 'medium' | 'high' | 'urgent'

export type TaskStatus = 'todo' | 'in-progress' | 'done'

export interface ChecklistItem {
  id: ID
  label: string
  done: boolean
}

/** How much gas a task needs — the scheduler puts heavy work early. */
export type TaskEnergy = 'low' | 'medium' | 'high'

export interface Task {
  id: ID
  /** Optional: a task can live in the inbox, or belong to a card instead. */
  projectId?: ID
  title: string
  description?: string
  checklist: ChecklistItem[]
  priority: Priority
  status: TaskStatus
  estimatedMinutes?: number
  actualMinutes: number
  tags: string[]
  dueDate?: string // ISO

  // --- Scheduling ---------------------------------------------------------
  // Deliberately separate from `status`: *what state the work is in* and
  // *when you plan to do it* are different questions. Dragging a task to
  // another day must never silently mark it as started.
  /** YYYY-MM-DD — the day you intend to do it. */
  scheduledDate?: string
  /** HH:mm — set only when it occupies a real block on the calendar. */
  startTime?: string
  /** Length of the block. Falls back to `estimatedMinutes`, then the default. */
  durationMinutes?: number
  /** True once the user placed it by hand, so auto-planning leaves it alone. */
  pinned?: boolean
  energy?: TaskEnergy

  // --- Relationships ------------------------------------------------------
  /** Tasks that must be done first. Cycles are rejected on save. */
  blockedBy?: ID[]
  /** The board card this task helps deliver (a video, an article…). */
  cardId?: ID
  /** Production goal this task feeds when completed. */
  goalId?: ID
  /** Expected cost in cents — shows as *committed* against a project budget. */
  expectedCost?: number
  /** When it was marked done, for stats and goal progress. */
  completedAt?: string

  createdAt: string
  updatedAt: string
  order: number
}

/** A program that Flow mode can launch or close (by executable name / path). */
export interface FlowApp {
  id: ID
  name: string
  /** Full path OR executable name (e.g. "Discord.exe"). */
  path: string
}

/** A file or folder Flow mode opens when a session starts. */
export interface FlowResource {
  id: ID
  label: string
  path: string
  kind: 'file' | 'folder' | 'url'
}

export interface FlowConfig {
  /** Apps launched when the session starts. */
  launchApps: FlowApp[]
  /** Apps closed when the session starts. */
  closeApps: FlowApp[]
  /** Files / folders / urls opened when the session starts. */
  openResources: FlowResource[]
  /** Hostnames blocked during the session (e.g. "youtube.com"). */
  blockSites: string[]
  /** Only these urls are "allowed" — informational, opened on start. */
  allowSites: string[]
  /** Enable Windows Do-Not-Disturb / Focus Assist. */
  doNotDisturb: boolean
  /** Enter the minimal Ultra Focus screen automatically. */
  ultraFocus: boolean
}

export interface Project {
  id: ID
  name: string
  icon: string // lucide icon name or emoji
  color: string // hsl string or hex
  description?: string
  defaultDurationMinutes: number
  defaultSound: AmbientSound
  /** Optional spending budget for this project, in cents (Finance HUB). */
  budget?: number
  flow: FlowConfig
  createdAt: string
  updatedAt: string
  archived: boolean
  order: number
}

export interface Idea {
  id: ID
  content: string
  projectId?: ID
  createdAt: string
  archived: boolean
}

/**
 * A note in the Brain — an insight, a theory, a half-formed video idea.
 *
 * Notes link to each other by title, written `[[Título]]` anywhere in the
 * body, and the links are read from the text itself: nothing to keep in
 * step when a note is edited, and the body stays readable as plain text.
 * Only on this PC; never synced to the shared boards.
 */
export interface BrainNote {
  id: ID
  title: string
  /** The editor's HTML, or plain text for notes that never went through it. */
  body: string
  /** Ids of the topics it belongs to — a note can sit under several. */
  topics: ID[]
  /** Captured on the fly and not looked at yet: shown in the inbox. */
  inbox?: boolean
  pinned?: boolean
  /** The card this note turned into, once it became a video. */
  cardId?: ID
  /** Where it was imported from, so an import never runs twice. */
  fromCardId?: ID
  fromIdeaId?: ID
  createdAt: string
  updatedAt: string
}

/** A subject notes gather under — in practice, an anime. */
export interface BrainTopic {
  id: ID
  name: string
  color: string
  order: number
}

/** A single lane of a Kanban board (e.g. "Roteiro", "Gravação"). */
export interface BoardColumn {
  id: ID
  name: string
  color: string // hsl string
  order: number
  /** Landing here means the work is finished — cards get a "done" look. */
  done?: boolean
  /**
   * Landing here means the work was dropped — cards get a struck-through red
   * look. Kept apart from "done" because a dropped card is not finished work
   * and must not read as an achievement.
   */
  cancelled?: boolean
}

/**
 * A Kanban board. Columns live inline (there are only a handful and they always
 * move with the board); cards are kept in a flat list so drag-and-drop between
 * columns is a single field update.
 */
export interface Board {
  id: ID
  name: string
  icon: string // lucide icon name
  color: string // hsl string
  description?: string
  /** Optional link to a project — gives cards a project to inherit. */
  projectId?: ID
  columns: BoardColumn[]
  createdAt: string
  updatedAt: string
  archived: boolean
  order: number
  /**
   * Set when the board also lives in the cloud. Only the main process writes
   * it: the screen can read it to show or hide actions, never change it.
   */
  shared?: BoardShare
  /**
   * The colour each person wears on this board, by account id, chosen by the
   * owner. Synced with the board, so every PC paints a person the same way.
   * Anyone missing here gets an automatic colour.
   */
  personColors?: Record<string, string>
}

/** Something attached to a card: a link, a local path, or a plain text note. */
export interface CardAsset {
  id: ID
  label: string
  /** A URL, a local file/folder path, or free text. */
  value: string
  /** 'text' entries are copy-only; links and paths can also be opened. */
  kind?: 'link' | 'path' | 'text'
}

/**
 * A file attached to a card.
 *
 * On a shared board the file itself goes to the cloud (`storagePath`) so the
 * other person can download it, and it is deleted `expiresAt` — two days on —
 * to keep the free storage from filling. On a board only on this PC it stays
 * where it is and only its path is kept (`localPath`), with no expiry.
 */
export interface CardAttachment {
  id: ID
  /** The original file name, shown and used when downloading. */
  name: string
  /** Bytes. */
  size: number
  storagePath?: string
  localPath?: string
  uploadedAt: string // ISO
  expiresAt?: string // ISO, cloud files only
}

/** A card on a board. Lightweight by default; may be linked to a real Task. */
export interface BoardCard {
  id: ID
  boardId: ID
  columnId: ID
  title: string
  /** The long-form body — the script itself. Read in "Modo leitura". */
  notes?: string
  /**
   * The idea of the video in a few lines. Shares the pane with the script
   * behind a tab: they're read at different moments and stacking them would
   * halve the room for both.
   */
  summary?: string
  /** The B-roll shot list: the cutaways to film or find. Third tab of that pane. */
  bRoll?: string
  /**
   * What goes on TikTok: the title on a short, the caption on a compilation.
   * Kept apart from the card's own name, which is written to find it on the
   * board.
   */
  publishTitle?: string
  /** Publish-ready description, kept apart from the script for easy copying. */
  description?: string
  /** The Reels caption. No longer shown, but kept so nothing written is lost. */
  reels?: string
  /** The Facebook text. No longer shown, but kept so nothing written is lost. */
  facebook?: string
  /**
   * A TikTok made by joining 2–3 short cards of the same board. Unset on an
   * ordinary card, which is one short video.
   */
  kind?: 'compilation'
  /** A compilation's shorts, in the order they play. Ids of cards on its board. */
  parts?: ID[]
  /** A compilation's opening hook, before the first part. */
  hook?: string
  /** A compilation's closing — the call to action after the last part. */
  outro?: string
  /** Publish-ready hashtags, stored verbatim so copy/paste round-trips. */
  hashtags?: string
  /**
   * The comment to pin under the published video. Kept apart from the
   * description because it is written later, in a different voice, and gets
   * pasted somewhere else entirely.
   */
  pinnedComment?: string
  /**
   * The steps inside the deliverable, as a plain checklist.
   *
   * These used to be real Tasks pointing at the card, which turned one video
   * into six schedulable items with dependencies and lock icons. A card *is*
   * the task; its steps are just things to tick off while focusing on it.
   */
  checklist?: ChecklistItem[]
  /** Free-text lines: hook variants, title ideas. Kept apart from files. */
  assets: CardAsset[]
  /**
   * Files — audio, thumbnail, notes — as opposed to the text lines above.
   * Separate because the Assets box rewrites `assets` from its text: a file
   * kept in there would be dropped by the next keystroke.
   */
  attachments?: CardAttachment[]
  tags: string[]
  /** Marked finished — either by hand or by landing in a "done" column. */
  done?: boolean
  /**
   * Who is on the hook for this card — a person on the shared board, by
   * account id. Set by hand and never inferred from the column.
   */
  assigneeId?: string
  /**
   * @deprecated A card is a deliverable and needs many tasks, not one. Tasks
   * now point at their card through `Task.cardId`; this is kept so older
   * documents migrate cleanly and is no longer written to.
   */
  taskId?: ID
  /**
   * Delivery date. Doubles as the day the card itself shows up on the planner
   * — one date instead of a separate "due" and "scheduled" pair, which for a
   * deliverable are the same thing.
   */
  dueDate?: string // YYYY-MM-DD
  /** HH:mm it is due. Places the card as a block on the agenda timeline. */
  dueTime?: string
  /** Length of that block, in minutes. Defaults to an hour. */
  durationMinutes?: number
  createdAt: string
  updatedAt: string
  order: number
}

export type SessionState = 'idle' | 'running' | 'paused' | 'finished'

export interface Session {
  id: ID
  projectId?: ID
  taskId?: ID
  /** Set when the session is focused on a board card instead of a task. */
  cardId?: ID
  taskTitle: string
  plannedMinutes: number
  focusedSeconds: number
  startedAt: string
  endedAt?: string
  completed: boolean
}

export interface DayStat {
  date: string // YYYY-MM-DD
  focusedSeconds: number
  sessions: number
}

export interface Achievement {
  id: string
  title: string
  description: string
  icon: string
  unlockedAt?: string
}

export interface Stats {
  xp: number
  level: number
  streakDays: number
  longestStreakDays: number
  lastActiveDate?: string
  totalFocusedSeconds: number
  totalSessions: number
  longestSessionSeconds: number
  days: DayStat[]
  achievements: Achievement[]
}

/** A saved YouTube playlist / video / live stream used as music source. */
export interface MusicSource {
  id: ID
  name: string
  url: string
}

export interface Settings {
  theme: ThemeName
  accentColor: string
  fontSans: string
  timerFormat: 'mm:ss' | 'hh:mm:ss'
  defaultDurationMinutes: number
  defaultSound: AmbientSound
  masterVolume: number
  minimizeToTray: boolean
  launchOnStartup: boolean
  quickCaptureShortcut: string
  notificationsEnabled: boolean
  musicSources: MusicSource[]
  /** One-click tags offered on every card, so recurring ones aren't retyped. */
  cardTagPresets: string[]
  /** One-click steps offered on every card, for a repeating production flow. */
  cardStepPresets: string[]
  /**
   * Suggestions the user dismissed. Suggestions come from what other cards
   * use, so a typo or a one-off would otherwise keep coming back forever.
   */
  cardTagHidden: string[]
  cardStepHidden: string[]
  /**
   * The order the user put the boards in. Kept here, on this PC, rather than
   * in each board's own order: a shared board's order would move for everyone.
   */
  boardOrder?: string[]
  /**
   * Flow settings that apply to every session, with or without a project.
   * A project's own Flow is layered on top of this one (see shared/flow.ts).
   */
  flow: FlowConfig
  alwaysElevate: boolean
}

export interface AppData {
  projects: Project[]
  tasks: Task[]
  ideas: Idea[]
  boards: Board[]
  cards: BoardCard[]
  sessions: Session[]
  stats: Stats
  settings: Settings
  finance: FinanceData
  events: CalendarEvent[]
  habits: Habit[]
  plannerGoals: PlannerGoal[]
  planner: PlannerSettings
  brainNotes: BrainNote[]
  brainTopics: BrainTopic[]
}

/** One automatic snapshot of the whole app document. */
export interface BackupInfo {
  file: string
  savedAt: string // ISO
  reason: string
  boards: number
  cards: number
  tasks: number
  ideas: number
  transactions: number
}

export type UpdateState =
  | 'idle'
  | 'checking'
  | 'available'
  | 'not-available'
  | 'downloading'
  | 'downloaded'
  | 'error'
  /** Dev build — electron-updater only works on an installed app. */
  | 'unsupported'

export interface UpdateStatus {
  state: UpdateState
  /** Version being offered, when one is. */
  version?: string
  /** Download progress, 0-100. */
  percent?: number
  message?: string
}

/** Result returned by the main process after applying a Flow config. */
export interface FlowApplyResult {
  launched: string[]
  closed: string[]
  opened: string[]
  blockedSites: string[]
  doNotDisturb: boolean
  warnings: string[]
}

export const DURATION_PRESETS = [25, 45, 60, 90] as const
export const XP_PER_LEVEL = 1000
