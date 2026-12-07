import { useMemo, useState } from 'react'
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent
} from '@dnd-kit/core'
import { CheckCircle2, MapPin, Plus, SquareCheck, XCircle } from 'lucide-react'
import type { CalendarEvent } from '@shared/planner'
import type { Board, BoardCard, Task } from '@shared/types'
import { DynamicIcon } from '@/components/dynamic-icon'
import { isCardCancelled, isCardDone } from '@/features/boards/board-templates'
import { nextStep } from '@/features/boards/card-flow'
import { type DayKey, parseLocal, today, weekdayLabel } from '@/lib/dates'
import { useAppStore } from '@/stores/app-store'
import type { AgendaLayers } from '@/stores/planner-ui-store'
import { cn } from '@/lib/utils'
import { taskDuration } from '../services/scheduler'
import { fromMinutes, toMinutes } from '../utils/time'

/**
 * The week as seven columns of what is due, in time order.
 *
 * The hour grid squeezed everything at the same time into slivers side by
 * side and spent most of the screen on empty hours. Here each item gets the
 * full width of its day, and the time is a label, not a position: what the
 * week is about reads at a glance. The hour grid stays for the single day.
 */

type Item =
  | { kind: 'card'; id: string; day: DayKey; time?: string; card: BoardCard; board?: Board }
  | { kind: 'task'; id: string; day: DayKey; time?: string; task: Task }
  | { kind: 'event'; id: string; day: DayKey; time?: string; event: CalendarEvent }

const NO_TIME = 'sem'

export function WeekBoard({
  days,
  layers,
  onOpenTask,
  onOpenEvent,
  onOpenCard,
  onCreate
}: {
  days: DayKey[]
  layers: AgendaLayers
  onOpenTask: (task: Task) => void
  onOpenEvent: (event: CalendarEvent) => void
  onOpenCard: (card: BoardCard) => void
  onCreate: (day: DayKey) => void
}): JSX.Element {
  const tasks = useAppStore((s) => s.tasks)
  const events = useAppStore((s) => s.events)
  const cards = useAppStore((s) => s.cards)
  const boards = useAppStore((s) => s.boards)
  const saveCard = useAppStore((s) => s.saveCard)
  const saveTask = useAppStore((s) => s.saveTask)
  const savePlanner = useAppStore((s) => s.savePlanner)
  const [dragging, setDragging] = useState<Item | null>(null)
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }))

  const items = useMemo(() => {
    const shown = new Set(days)
    const out: Item[] = []
    if (layers.cards) {
      const byId = new Map(boards.map((b) => [b.id, b]))
      for (const card of cards) {
        if (!card.dueDate || !shown.has(card.dueDate)) continue
        const board = byId.get(card.boardId)
        out.push({ kind: 'card', id: card.id, day: card.dueDate, time: card.dueTime, card, board })
      }
    }
    if (layers.tasks) {
      for (const task of tasks) {
        // A card's internal steps never show on their own.
        if (task.cardId || !task.scheduledDate || !shown.has(task.scheduledDate)) continue
        out.push({
          kind: 'task',
          id: task.id,
          day: task.scheduledDate,
          time: task.startTime,
          task
        })
      }
    }
    if (layers.events) {
      for (const event of events) {
        if (!shown.has(event.date)) continue
        out.push({
          kind: 'event',
          id: event.id,
          day: event.date,
          time: event.allDay ? undefined : event.startTime,
          event
        })
      }
    }
    return out
  }, [cards, tasks, events, boards, days, layers])

  const onDragEnd = (e: DragEndEvent): void => {
    setDragging(null)
    const item = items.find((i) => i.id === e.active.id)
    const target = (e.over?.id as string | undefined)?.replace('week-', '')
    if (!item || !target || target === item.day) return
    const stamp = new Date().toISOString()
    // Moving to another day keeps the hour: that is a separate decision.
    if (item.kind === 'card') void saveCard({ ...item.card, dueDate: target, updatedAt: stamp })
    else if (item.kind === 'task') {
      void saveTask({ ...item.task, scheduledDate: target, pinned: true, updatedAt: stamp })
    } else void savePlanner('events', { ...item.event, date: target, updatedAt: stamp })
  }

  const open = (item: Item): void => {
    if (item.kind === 'card') onOpenCard(item.card)
    else if (item.kind === 'task') onOpenTask(item.task)
    else onOpenEvent(item.event)
  }

  return (
    <DndContext
      sensors={sensors}
      onDragStart={(e) => setDragging(items.find((i) => i.id === e.active.id) ?? null)}
      onDragEnd={onDragEnd}
      onDragCancel={() => setDragging(null)}
    >
      <div className="grid grid-cols-7 gap-2.5">
        {days.map((day) => (
          <DayColumn
            key={day}
            day={day}
            items={items.filter((i) => i.day === day)}
            settingsDuration={(t) => taskDuration(t, useAppStore.getState().planner)}
            onOpen={open}
            onCreate={() => onCreate(day)}
          />
        ))}
      </div>
      <DragOverlay dropAnimation={null}>
        {dragging && (
          <div className="w-56 rotate-1 opacity-95 shadow-elevated">
            <ItemView item={dragging} />
          </div>
        )}
      </DragOverlay>
    </DndContext>
  )
}

function DayColumn({
  day,
  items,
  settingsDuration,
  onOpen,
  onCreate
}: {
  day: DayKey
  items: Item[]
  settingsDuration: (task: Task) => number
  onOpen: (item: Item) => void
  onCreate: () => void
}): JSX.Element {
  const { setNodeRef, isOver } = useDroppable({ id: `week-${day}` })
  const isToday = day === today()
  const past = day < today()
  const weekend = [0, 6].includes(parseLocal(day).getDay())

  // Grouped by time; things without one go first, as "the day's" work.
  const groups = useMemo(() => {
    const map = new Map<string, Item[]>()
    for (const item of items) {
      const key = item.time ?? NO_TIME
      map.set(key, [...(map.get(key) ?? []), item])
    }
    return [...map.entries()]
      .sort(([a], [b]) => (a === NO_TIME ? -1 : b === NO_TIME ? 1 : a.localeCompare(b)))
      .map(([time, list]) => ({ time, list: list.sort((a, b) => rank(a) - rank(b)) }))
  }, [items])

  const open = items.filter((i) => !settled(i)).length

  return (
    <div
      ref={setNodeRef}
      onDoubleClick={(e) => e.target === e.currentTarget && onCreate()}
      className={cn(
        'group/day flex min-h-[calc(100vh-18rem)] min-w-0 flex-col rounded-2xl border transition-colors',
        isToday
          ? 'border-primary/40 bg-primary/[0.04]'
          : weekend
            ? 'border-border/50 bg-muted/[0.08]'
            : 'border-border/50 bg-surface/30',
        isOver && 'border-primary/60 bg-primary/[0.08]'
      )}
    >
      <div className="flex items-center justify-between gap-2 px-3 pb-2 pt-3">
        <div className="flex items-baseline gap-2">
          <span
            className={cn(
              'text-2xl font-semibold leading-none tabular tracking-tight',
              isToday ? 'text-primary' : past ? 'text-muted-foreground' : 'text-foreground'
            )}
          >
            {Number(day.slice(8))}
          </span>
          <span
            className={cn(
              'text-[11px] font-medium uppercase tracking-wider',
              isToday ? 'text-primary' : 'text-muted-foreground'
            )}
          >
            {isToday ? 'Hoje' : weekdayLabel(day)}
          </span>
        </div>
        {open > 0 && (
          <span
            className={cn(
              'rounded-full px-2 py-0.5 text-[10px] font-semibold tabular',
              isToday ? 'bg-primary/20 text-primary' : 'bg-surface-elevated text-muted-foreground'
            )}
            title={`${open} em aberto`}
          >
            {open}
          </span>
        )}
      </div>

      <div
        className="flex flex-1 flex-col gap-3 px-2 pb-2"
        onDoubleClick={(e) => e.target === e.currentTarget && onCreate()}
      >
        {groups.map(({ time, list }) => (
          <div key={time} className="space-y-1.5">
            <div className="flex items-center gap-2 px-1">
              <span className="text-[10px] font-semibold tabular uppercase tracking-wider text-muted-foreground">
                {time === NO_TIME ? 'Sem horário' : time}
              </span>
              <span className="h-px flex-1 bg-border/50" />
            </div>
            {list.map((item) => (
              <DraggableItem
                key={item.id}
                item={item}
                duration={item.kind === 'task' ? settingsDuration(item.task) : undefined}
                onOpen={() => onOpen(item)}
              />
            ))}
          </div>
        ))}

        {items.length === 0 && (
          <p
            className="pointer-events-none flex flex-1 items-center justify-center text-[11px] text-muted-foreground/50"
            aria-hidden
          >
            Livre
          </p>
        )}

        <button
          onClick={onCreate}
          className="no-drag mt-auto flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] text-muted-foreground opacity-0 transition-opacity hover:bg-surface-hover hover:text-foreground group-hover/day:opacity-100"
        >
          <Plus className="h-3 w-3" /> Compromisso
        </button>
      </div>
    </div>
  )
}

function DraggableItem({
  item,
  duration,
  onOpen
}: {
  item: Item
  duration?: number
  onOpen: () => void
}): JSX.Element {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: item.id })
  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      onClick={onOpen}
      className={cn('cursor-pointer active:cursor-grabbing', isDragging && 'opacity-30')}
    >
      <ItemView item={item} duration={duration} />
    </div>
  )
}

function ItemView({ item, duration }: { item: Item; duration?: number }): JSX.Element {
  if (item.kind === 'card') return <CardItem card={item.card} board={item.board} />
  if (item.kind === 'event') {
    const e = item.event
    return (
      <div
        className="rounded-xl border px-2.5 py-2 transition-[filter] hover:brightness-125"
        style={{ borderColor: `hsl(${e.color} / 0.3)`, background: `hsl(${e.color} / 0.1)` }}
      >
        <p className="flex items-center gap-1.5 text-[12px] font-medium leading-snug">
          {e.icon ? (
            <DynamicIcon
              name={e.icon}
              className="h-3.5 w-3.5 shrink-0"
              style={{ color: `hsl(${e.color})` }}
            />
          ) : (
            <span
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ background: `hsl(${e.color})` }}
            />
          )}
          <span className="line-clamp-2">{e.title}</span>
        </p>
        <p className="mt-0.5 truncate text-[10px] tabular text-muted-foreground">
          {e.allDay ? 'O dia todo' : `${e.startTime}–${e.endTime}`}
          {e.location && (
            <>
              {' · '}
              <MapPin className="inline h-2.5 w-2.5" /> {e.location}
            </>
          )}
        </p>
      </div>
    )
  }
  const t = item.task
  const done = t.status === 'done'
  return (
    <div className="rounded-xl border border-border/60 bg-surface-elevated/50 px-2.5 py-2 transition-colors hover:bg-surface-hover">
      <p className="flex items-start gap-1.5 text-[12px] font-medium leading-snug">
        {done ? (
          <CheckCircle2 className="mt-px h-3.5 w-3.5 shrink-0 text-success" />
        ) : (
          <SquareCheck className="mt-px h-3.5 w-3.5 shrink-0 text-primary" />
        )}
        <span className={cn('line-clamp-2', done && 'text-muted-foreground line-through')}>
          {t.title}
        </span>
      </p>
      {t.startTime && duration !== undefined && (
        <p className="mt-0.5 pl-5 text-[10px] tabular text-muted-foreground">
          {t.startTime}–{fromMinutes(toMinutes(t.startTime) + duration)}
        </p>
      )}
    </div>
  )
}

/** A delivery: whose board, what, and how far along. */
function CardItem({ card, board }: { card: BoardCard; board?: Board }): JSX.Element {
  const color = board?.color ?? '270 80% 66%'
  const done = isCardDone(card, board?.columns ?? [])
  const dropped = isCardCancelled(card, board?.columns ?? [])
  const steps = card.checklist ?? []
  const ticked = steps.filter((s) => s.done).length
  const next = nextStep(card)
  const finished = done || dropped

  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-xl border px-2.5 py-2 transition-[filter,opacity] hover:brightness-125',
        finished && 'opacity-55 hover:opacity-90'
      )}
      style={{
        borderColor: `hsl(${color} / ${finished ? 0.15 : 0.3})`,
        background: finished
          ? `hsl(${color} / 0.04)`
          : `linear-gradient(160deg, hsl(${color} / 0.16), hsl(${color} / 0.05) 70%)`,
        boxShadow: `inset 3px 0 0 hsl(${color})`
      }}
    >
      <div className="flex items-center gap-1.5">
        {board && (
          <DynamicIcon
            name={board.icon}
            className="h-3 w-3 shrink-0"
            style={{ color: `hsl(${color})` }}
          />
        )}
        <span
          className="min-w-0 flex-1 truncate text-[10px] font-semibold uppercase tracking-wider"
          style={{ color: `hsl(${color})` }}
        >
          {board?.name ?? 'Quadro'}
        </span>
        {dropped ? (
          <XCircle className="h-3.5 w-3.5 shrink-0 text-destructive" />
        ) : done ? (
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-success" />
        ) : null}
      </div>

      <p
        className={cn(
          'mt-1 line-clamp-3 text-[12.5px] font-medium leading-snug',
          finished && 'text-muted-foreground line-through decoration-1'
        )}
      >
        {card.title}
      </p>

      {/* How far along: the steps ticked, and the one that comes next. */}
      {!finished && steps.length > 0 && (
        <div className="mt-2 flex items-center gap-2">
          <div className="h-1 flex-1 overflow-hidden rounded-full bg-background/60">
            <div
              className="h-full rounded-full"
              style={{ width: `${(ticked / steps.length) * 100}%`, background: `hsl(${color})` }}
            />
          </div>
          <span className="max-w-[60%] shrink-0 truncate text-[10px] text-muted-foreground">
            {next ? next.label : 'Pronto'}
          </span>
        </div>
      )}
    </div>
  )
}

function settled(item: Item): boolean {
  if (item.kind === 'card') {
    const columns = item.board?.columns ?? []
    return isCardDone(item.card, columns) || isCardCancelled(item.card, columns)
  }
  if (item.kind === 'task') return item.task.status === 'done'
  return false
}

/** Within the same time: open work first, finished after. */
function rank(item: Item): number {
  return settled(item) ? 1 : 0
}
