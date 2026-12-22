import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, FileText, MonitorPlay, Plus } from 'lucide-react'
import { useAppStore } from '@/stores/app-store'
import { useBoardsUiStore } from '@/stores/boards-ui-store'
import { useChannelsStore } from '@/stores/channels-store'
import { useAutosavedText } from '@/hooks/use-autosave'
import { deliveries, isCardOpen } from '@/features/boards/card-flow'
import { DeliveriesList } from '@/features/planner/components/deliveries-list'
import { NoteIcon } from '@/features/brain/note-icon'
import { useOpenNote } from '@/features/brain/note-actions'
import { relativeDayLabel, toDayKey } from '@/lib/dates'
import { cn } from '@/lib/utils'
import { PLATFORM_LABEL } from '@shared/channels'
import type { Board } from '@shared/types'
import { NewPageMenu } from './new-page-menu'

const compact = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 })

/** A space at a glance: where the work stands, what is due and what is written down. */
export function SpaceOverview({ board }: { board: Board }): JSX.Element {
  const cards = useAppStore((s) => s.cards)
  const setTab = useBoardsUiStore((s) => s.setTab)

  const mine = useMemo(() => cards.filter((c) => c.boardId === board.id), [cards, board.id])
  const due = useMemo(() => deliveries(mine, [board]), [mine, board])
  const open = mine.filter((c) => isCardOpen(c, board)).length
  const late = due.filter((d) => d.daysLeft < 0).length
  const columns = [...board.columns].sort((a, b) => a.order - b.order)
  const counts = new Map(columns.map((c) => [c.id, mine.filter((x) => x.columnId === c.id).length]))
  // Only what is moving sets the scale: hundreds of published cards would
  // flatten every other bar to nothing.
  const moving = columns.filter((c) => !c.done && !c.cancelled)
  const closed = columns.filter((c) => c.done || c.cancelled)
  const most = Math.max(1, ...moving.map((c) => counts.get(c.id) ?? 0))

  return (
    <div className="h-full overflow-y-auto scrollbar-thin">
      <div className="space-y-5 px-8 pb-16 pt-1">
        <Description board={board} />

        <div className="grid grid-cols-3 gap-3">
          <Stat label="Em produção" value={open} />
          <Stat label="Entregas em 7 dias" value={due.length - late} />
          <Stat label="Atrasadas" value={late} bad={late > 0} />
        </div>

        <section className="rounded-2xl border border-border/70 bg-surface/50 p-4">
          <Heading
            title="Etapas"
            action="Abrir quadro"
            onAction={() => setTab(board.id, 'quadro')}
          />
          <div className="space-y-1.5">
            {moving.map((col) => {
              const count = counts.get(col.id) ?? 0
              return (
                <div key={col.id} className="flex items-center gap-3 text-xs">
                  <span className="w-40 shrink-0 truncate text-muted-foreground">{col.name}</span>
                  <span className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-muted/50">
                    <span
                      className="block h-full rounded-full"
                      style={{ width: `${(count / most) * 100}%`, background: `hsl(${col.color})` }}
                    />
                  </span>
                  <span className="w-8 shrink-0 text-right tabular">{count}</span>
                </div>
              )
            })}
          </div>
          {closed.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t border-border/60 pt-3 text-xs text-muted-foreground">
              {closed.map((col) => (
                <span key={col.id} className="flex items-center gap-1.5">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ background: `hsl(${col.color})` }}
                  />
                  {col.name} <span className="tabular text-foreground">{counts.get(col.id)}</span>
                </span>
              ))}
            </div>
          )}
        </section>

        <div className="grid items-start gap-5 lg:grid-cols-2">
          <DeliveriesList boardId={board.id} />
          <Pages board={board} />
          <Channel board={board} />
        </div>
      </div>
    </div>
  )
}

function Description({ board }: { board: Board }): JSX.Element | null {
  const saveBoard = useAppStore((s) => s.saveBoard)
  const locked = board.shared?.role === 'member'
  const [text, setText] = useAutosavedText(board.description ?? '', (description) => {
    // The freshest board, so this never undoes a column edited meanwhile.
    const fresh = useAppStore.getState().boards.find((b) => b.id === board.id)
    if (fresh) void saveBoard({ ...fresh, description })
  })
  if (locked && !text) return null
  return (
    <input
      value={text}
      readOnly={locked}
      onChange={(e) => setText(e.target.value)}
      placeholder="Do que é esse espaço? Uma linha basta."
      className="no-drag w-full bg-transparent text-sm text-muted-foreground placeholder:text-muted-foreground/50 focus:text-foreground focus:outline-none"
    />
  )
}

function Stat({ label, value, bad }: { label: string; value: number; bad?: boolean }): JSX.Element {
  return (
    <div className="rounded-2xl border border-border/70 bg-surface/50 px-4 py-3">
      <p className={cn('text-2xl font-semibold tabular tracking-tight', bad && 'text-destructive')}>
        {value}
      </p>
      <p className="text-xs text-muted-foreground">{label}</p>
    </div>
  )
}

function Heading({
  title,
  action,
  onAction
}: {
  title: string
  action?: string
  onAction?: () => void
}): JSX.Element {
  return (
    <div className="mb-3 flex items-center justify-between">
      <h3 className="text-xs font-semibold text-muted-foreground">{title}</h3>
      {action && (
        <button
          onClick={onAction}
          className="no-drag flex items-center gap-1 text-[11px] text-muted-foreground transition-colors hover:text-foreground"
        >
          {action} <ArrowRight className="h-3 w-3" />
        </button>
      )}
    </div>
  )
}

function Pages({ board }: { board: Board }): JSX.Element {
  const notes = useAppStore((s) => s.brainNotes)
  const setTab = useBoardsUiStore((s) => s.setTab)
  const openNote = useOpenNote()
  const pages = notes
    .filter((n) => n.boardId === board.id)
    .sort(
      (a, b) => Number(!!b.pinned) - Number(!!a.pinned) || b.updatedAt.localeCompare(a.updatedAt)
    )

  return (
    <section className="rounded-2xl border border-border/70 bg-surface/50 p-4">
      <Heading
        title="Páginas"
        action={pages.length > 0 ? 'Ver todas' : undefined}
        onAction={() => setTab(board.id, 'paginas')}
      />
      {pages.slice(0, 6).map((n) => (
        <button
          key={n.id}
          onClick={() => openNote(n)}
          className="no-drag flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm transition-colors hover:bg-surface-hover"
        >
          <NoteIcon note={n} />
          <span className="min-w-0 flex-1 truncate">{n.title || 'Sem título'}</span>
          <span className="shrink-0 text-[11px] text-muted-foreground">
            {relativeDayLabel(toDayKey(new Date(n.updatedAt)))}
          </span>
        </button>
      ))}
      {pages.length === 0 && (
        <p className="flex items-center gap-2 px-2 pb-2 text-xs text-muted-foreground">
          <FileText className="h-3.5 w-3.5" /> O fluxo de postagem, os checklists, as pesquisas.
        </p>
      )}
      <NewPageMenu board={board}>
        <button className="no-drag mt-1 flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground">
          <Plus className="h-3.5 w-3.5" /> Nova página
        </button>
      </NewPageMenu>
    </section>
  )
}

/** The numbers of the accounts this space publishes to, when some are connected. */
function Channel({ board }: { board: Board }): JSX.Element | null {
  const navigate = useNavigate()
  const accounts = useChannelsStore((s) => s.state?.accounts)
  const mine = (accounts ?? []).filter((a) => a.boardId === board.id)
  if (mine.length === 0) return null
  return (
    <section className="rounded-2xl border border-border/70 bg-surface/50 p-4">
      <Heading title="Canal" action="Ver números" onAction={() => navigate('/canais')} />
      {mine.map((a) => (
        <div key={a.id} className="flex items-center gap-2.5 px-2 py-1.5 text-sm">
          <MonitorPlay
            className="h-4 w-4 shrink-0"
            style={{ color: `hsl(var(--platform-${a.platform}))` }}
          />
          <span className="min-w-0 flex-1 truncate">
            {a.name}{' '}
            <span className="text-xs text-muted-foreground">{PLATFORM_LABEL[a.platform]}</span>
          </span>
          {a.followers !== undefined && (
            <span className="shrink-0 text-xs tabular text-muted-foreground">
              {compact.format(a.followers)} seguidores
            </span>
          )}
          {a.period && (
            <span className="shrink-0 text-xs tabular">
              {compact.format(a.period.views)} views / {a.period.days}d
            </span>
          )}
        </div>
      ))}
    </section>
  )
}
