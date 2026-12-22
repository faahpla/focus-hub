import { useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import {
  CalendarDays,
  ChevronRight,
  Flame,
  Home,
  MonitorPlay,
  PanelLeftClose,
  PanelLeftOpen,
  PenLine,
  Plus,
  Search,
  Settings,
  StickyNote,
  Ticket,
  Trash2,
  Users,
  Wallet,
  type LucideIcon
} from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import { Tooltip } from '@/components/ui/tooltip'
import { DragHandle, SortableItem, SortableList } from '@/components/ui/sortable'
import { DynamicIcon } from '@/components/dynamic-icon'
import { useAppStore } from '@/stores/app-store'
import { useBoardsUiStore } from '@/stores/boards-ui-store'
import { useNavigatorStore } from '@/stores/navigator-store'
import { BoardDialog } from '@/features/boards/board-dialog'
import { orderBoards } from '@/features/boards/board-order'
import { NoteIcon } from '@/features/brain/note-icon'
import { pagesUnder, useOpenNote, useOpenSpace } from '@/features/brain/note-actions'
import { JoinDialog } from '@/features/sharing/join-dialog'
import type { Board } from '@shared/types'

const COLLAPSED_KEY = 'focus-hub:sidebar-collapsed'
const OPEN_KEY = 'focus-hub:sidebar-spaces'

function read<T>(key: string, fallback: T): T {
  try {
    return (JSON.parse(localStorage.getItem(key) ?? 'null') as T | null) ?? fallback
  } catch {
    return fallback
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* only a convenience */
  }
}

/** Everything one click away: capture and search, the screens, every space. */
export function Sidebar(): JSX.Element {
  const [collapsed, setCollapsed] = useState(() => read<number>(COLLAPSED_KEY, 0) === 1)
  const inbox = useAppStore((s) => s.brainNotes).filter((n) => n.inbox).length
  const trashed = useAppStore((s) => s.brainTrash).length
  const habits = useAppStore(
    (s) => !!s.settings.showHabits || s.habits.length > 0 || s.plannerGoals.length > 0
  )
  const setSearchOpen = useNavigatorStore((s) => s.setSearchOpen)
  const setCaptureOpen = useNavigatorStore((s) => s.setCaptureOpen)

  const toggle = (): void => {
    write(COLLAPSED_KEY, collapsed ? 0 : 1)
    setCollapsed(!collapsed)
  }

  return (
    <aside
      className={cn(
        'flex shrink-0 flex-col border-r border-border/60 pb-2 transition-[width] duration-200',
        collapsed ? 'w-14 items-center px-1.5' : 'w-60 px-2.5'
      )}
    >
      <div className="flex w-full flex-col gap-0.5 pb-3 pt-1">
        <Action
          icon={Search}
          label="Buscar"
          keys="Ctrl K"
          collapsed={collapsed}
          onClick={() => setSearchOpen(true)}
        />
        <Action
          icon={PenLine}
          label="Anotar"
          collapsed={collapsed}
          onClick={() => setCaptureOpen(true)}
        />
      </div>

      <nav className="flex min-h-0 w-full flex-1 flex-col gap-0.5 overflow-y-auto overflow-x-hidden scrollbar-thin">
        <NavItem to="/" icon={Home} label="Início" collapsed={collapsed} />
        <NavItem to="/agenda" icon={CalendarDays} label="Agenda" collapsed={collapsed} />
        <NavItem to="/notas" icon={StickyNote} label="Notas" badge={inbox} collapsed={collapsed} />
        <NavItem to="/canais" icon={MonitorPlay} label="Canais" collapsed={collapsed} />
        <NavItem to="/finance" icon={Wallet} label="Finanças" collapsed={collapsed} />
        {habits && (
          <NavItem to="/habitos" icon={Flame} label="Hábitos e metas" collapsed={collapsed} />
        )}
        <Spaces collapsed={collapsed} />
      </nav>

      <div className="flex w-full flex-col gap-0.5 border-t border-border/60 pt-2">
        <NavItem
          to="/lixeira"
          icon={Trash2}
          label="Lixeira"
          count={trashed}
          collapsed={collapsed}
        />
        <NavItem to="/settings" icon={Settings} label="Ajustes" collapsed={collapsed} />
        <Action
          icon={collapsed ? PanelLeftOpen : PanelLeftClose}
          label={collapsed ? 'Mostrar barra' : 'Recolher barra'}
          collapsed={collapsed}
          onClick={toggle}
        />
      </div>
    </aside>
  )
}

const rowClass = (collapsed: boolean, active: boolean): string =>
  cn(
    'no-drag flex h-8 w-full items-center rounded-lg text-sm font-medium transition-colors',
    collapsed ? 'justify-center' : 'gap-2.5 px-2.5',
    active
      ? 'bg-surface-elevated text-foreground'
      : 'text-muted-foreground hover:bg-surface-hover hover:text-foreground'
  )

function WithTip({
  label,
  on,
  children
}: {
  label: string
  on: boolean
  children: React.ReactElement
}): JSX.Element {
  return on ? (
    <Tooltip label={label} side="right">
      {children}
    </Tooltip>
  ) : (
    children
  )
}

function Action({
  icon: Icon,
  label,
  keys,
  collapsed,
  onClick
}: {
  icon: LucideIcon
  label: string
  keys?: string
  collapsed: boolean
  onClick: () => void
}): JSX.Element {
  return (
    <WithTip label={label} on={collapsed}>
      <button onClick={onClick} aria-label={label} className={rowClass(collapsed, false)}>
        <Icon className="h-4 w-4 shrink-0" />
        {!collapsed && <span className="flex-1 truncate text-left">{label}</span>}
        {!collapsed && keys && (
          <kbd className="rounded border border-border px-1 text-[10px] font-normal">{keys}</kbd>
        )}
      </button>
    </WithTip>
  )
}

function NavItem({
  to,
  icon: Icon,
  label,
  badge = 0,
  count = 0,
  collapsed
}: {
  to: string
  icon: LucideIcon
  label: string
  /** Something waiting: shown highlighted. */
  badge?: number
  /** Just how many there are. */
  count?: number
  collapsed: boolean
}): JSX.Element {
  return (
    <WithTip label={label} on={collapsed}>
      <NavLink
        to={to}
        end={to === '/'}
        aria-label={label}
        className={({ isActive }) => cn(rowClass(collapsed, isActive), 'group relative shrink-0')}
      >
        <Icon className="h-4 w-4 shrink-0 group-aria-[current=page]:text-primary" />
        {!collapsed && <span className="flex-1 truncate">{label}</span>}
        {badge > 0 &&
          (collapsed ? (
            <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-warning" />
          ) : (
            <span
              title="Na caixa de entrada"
              className="rounded-md bg-warning/15 px-1.5 text-[11px] font-semibold tabular text-warning"
            >
              {badge}
            </span>
          ))}
        {count > 0 && !collapsed && (
          <span className="text-[11px] font-normal tabular text-muted-foreground">{count}</span>
        )}
      </NavLink>
    </WithTip>
  )
}

/** The spaces, in the order they are dragged into, each opening to its pages. */
function Spaces({ collapsed }: { collapsed: boolean }): JSX.Element {
  const boards = useAppStore((s) => s.boards)
  const boardOrder = useAppStore((s) => s.settings.boardOrder)
  const saveSettings = useAppStore((s) => s.saveSettings)
  const openSpace = useOpenSpace()
  const [dialog, setDialog] = useState<'new' | 'join' | null>(null)
  const ordered = orderBoards(boards, boardOrder)

  return (
    <div className="mt-4">
      {collapsed ? (
        <div className="mx-auto mb-2 h-px w-6 bg-border" />
      ) : (
        <div className="flex items-center justify-between pb-1 pl-2.5 pr-1">
          <span className="text-xs font-medium text-muted-foreground/80">Espaços</span>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                title="Novo espaço"
                className="no-drag flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground"
              >
                <Plus className="h-4 w-4" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              <DropdownMenuItem onSelect={() => setDialog('new')}>
                <span className="flex items-center gap-2">
                  <Plus className="h-4 w-4" /> Novo espaço
                </span>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setDialog('join')}>
                <span className="flex items-center gap-2">
                  <Ticket className="h-4 w-4" /> Entrar com código
                </span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}

      <SortableList
        ids={ordered.map((b) => b.id)}
        onReorder={(ids) => void saveSettings({ boardOrder: ids })}
      >
        {ordered.map((board) => (
          <SortableItem key={board.id} id={board.id}>
            <SpaceRow board={board} collapsed={collapsed} />
          </SortableItem>
        ))}
      </SortableList>

      {dialog === 'new' && (
        <BoardDialog onClose={() => setDialog(null)} onCreated={(id) => openSpace(id, 'quadro')} />
      )}
      {dialog === 'join' && (
        <JoinDialog onClose={() => setDialog(null)} onJoined={(id) => openSpace(id, 'quadro')} />
      )}
    </div>
  )
}

function SpaceRow({ board, collapsed }: { board: Board; collapsed: boolean }): JSX.Element {
  const inSpaces = useLocation().pathname.startsWith('/espaco')
  const selected = useBoardsUiStore((s) => s.selectedId === board.id)
  const openPageId = useBoardsUiStore((s) =>
    s.tabs[board.id] === 'paginas' ? s.pages[board.id] : undefined
  )
  const notes = useAppStore((s) => s.brainNotes)
  const pages = pagesUnder(notes, board.id)
  const openSpace = useOpenSpace()
  const openNote = useOpenNote()
  const [open, setOpen] = useState(() => read<string[]>(OPEN_KEY, []).includes(board.id))
  const active = inSpaces && selected

  const toggle = (): void => {
    const others = read<string[]>(OPEN_KEY, []).filter((id) => id !== board.id)
    write(OPEN_KEY, open ? others : [...others, board.id])
    setOpen(!open)
  }

  const icon = (
    <DynamicIcon
      name={board.icon}
      className="h-4 w-4 shrink-0"
      style={{ color: `hsl(${board.color})` }}
    />
  )

  if (collapsed) {
    return (
      <Tooltip label={board.name} side="right">
        <button
          onClick={() => openSpace(board.id)}
          aria-label={board.name}
          className={rowClass(true, active)}
        >
          {icon}
        </button>
      </Tooltip>
    )
  }

  return (
    <div className="pb-0.5">
      <div className="group relative">
        <button
          data-space={board.id}
          onClick={() => openSpace(board.id)}
          className={cn(
            rowClass(false, active),
            pages.length > 0 ? 'pr-7 group-hover:pr-12' : 'group-hover:pr-7'
          )}
        >
          {icon}
          <span className="min-w-0 truncate">{board.name}</span>
          {board.shared && (
            <Users className="h-3 w-3 shrink-0 opacity-60" aria-label="Compartilhado" />
          )}
        </button>
        <span className="absolute inset-y-0 right-1 flex items-center">
          <DragHandle className="opacity-0 group-hover:opacity-100 [&>svg]:h-3.5 [&>svg]:w-3.5" />
          {pages.length > 0 && (
            <button
              onClick={toggle}
              aria-label={open ? 'Esconder páginas' : 'Mostrar páginas'}
              className="no-drag flex h-6 w-5 items-center justify-center rounded text-muted-foreground transition-colors hover:text-foreground"
            >
              <ChevronRight
                className={cn('h-3.5 w-3.5 transition-transform', open && 'rotate-90')}
              />
            </button>
          )}
        </span>
      </div>
      {open && pages.length > 0 && (
        <div className="ml-[1.1rem] mt-0.5 border-l border-border/70 pl-2">
          {pages.map((page) => (
            <button
              key={page.id}
              onClick={() => openNote(page)}
              className={cn(
                'no-drag flex h-7 w-full items-center gap-2 rounded-md px-2 text-left text-xs transition-colors',
                active && openPageId === page.id
                  ? 'bg-surface-elevated text-foreground'
                  : 'text-muted-foreground hover:bg-surface-hover hover:text-foreground'
              )}
            >
              <NoteIcon note={page} className="h-3.5 w-3.5 text-xs" />
              <span className="truncate">{page.title || 'Sem título'}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
