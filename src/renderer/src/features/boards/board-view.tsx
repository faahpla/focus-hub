import { useEffect, useMemo, useRef, useState } from 'react'
import {
  DndContext,
  DragOverlay,
  MeasuringStrategy,
  PointerSensor,
  closestCenter,
  closestCorners,
  pointerWithin,
  rectIntersection,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent
} from '@dnd-kit/core'
import {
  SortableContext,
  arrayMove,
  horizontalListSortingStrategy,
  useSortable,
  verticalListSortingStrategy
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Ban,
  CalendarDays,
  Check,
  CircleCheckBig,
  Clapperboard,
  ListChecks,
  MoreHorizontal,
  Paperclip,
  Plus,
  X
} from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useAppStore } from '@/stores/app-store'
import type { Board, BoardCard, BoardColumn } from '@shared/types'
import {
  COLUMN_COLORS,
  canOnBoard,
  isCardCancelled,
  isCardDone,
  makeColumn
} from './board-templates'
import { CardDetailDialog } from './card-detail-dialog'
import { CardContextMenu, type ContextTarget } from './card-context-menu'
import { cn, uid } from '@/lib/utils'
import { dayLabel } from '@/lib/dates'
import { toPlainText } from '@/lib/rich-text'
import { useSyncStore } from '@/stores/sync-store'
import { personOf, type Person } from '@/features/sharing/people'
import { PersonChip } from '@/features/sharing/person-badge'

type Lanes = Record<string, string[]>

/** Group card ids by column, ordered. Cards whose column vanished go to the first one. */
function buildLanes(columns: BoardColumn[], cards: BoardCard[]): Lanes {
  const lanes: Lanes = {}
  for (const col of columns) lanes[col.id] = []
  const fallback = columns[0]?.id
  for (const card of [...cards].sort((a, b) => a.order - b.order)) {
    const lane = lanes[card.columnId] ? card.columnId : fallback
    if (lane) lanes[lane].push(card.id)
  }
  return lanes
}

/**
 * Columns are sortable too, by their header. Their ids carry this prefix so a
 * column never collides with the card list it shares an id with.
 */
const COLUMN_PREFIX = 'col:'
const isColumnId = (id: unknown): boolean => String(id).startsWith(COLUMN_PREFIX)

/**
 * Follow the actual pointer instead of the dragged card's rect. With rect-based
 * detection the card's own box decides the target, so you had to overshoot into
 * the lower half of a column for the drop to register. Falls back to rect
 * intersection when the pointer is between droppables.
 *
 * Cards and columns share one drag context, so each only sees its own kind: a
 * column wraps its whole card list, and without the split a card would land
 * "on" the column around it instead of the card under the pointer.
 */
const collisionDetection: CollisionDetection = (args) => {
  if (isColumnId(args.active.id)) {
    return closestCenter({
      ...args,
      droppableContainers: args.droppableContainers.filter((c) => isColumnId(c.id))
    })
  }
  args = {
    ...args,
    droppableContainers: args.droppableContainers.filter((c) => !isColumnId(c.id))
  }
  const byPointer = pointerWithin(args)
  if (byPointer.length > 0) return byPointer
  const byRect = rectIntersection(args)
  if (byRect.length > 0) return byRect
  return closestCorners(args)
}

export function BoardView({ board }: { board: Board }): JSX.Element {
  const [contextTarget, setContextTarget] = useState<ContextTarget | null>(null)
  const allCards = useAppStore((s) => s.cards)
  const saveCard = useAppStore((s) => s.saveCard)
  const saveCards = useAppStore((s) => s.saveCards)
  const saveBoard = useAppStore((s) => s.saveBoard)
  // On a shared board a member only gets the controls their role allows.
  const mayManageColumns = canOnBoard(board, 'manageColumns')
  const mayCreateCards = canOnBoard(board, 'createCards')
  // Who a card belongs to, said from this account's side ("você" or a name).
  const me = useSyncStore((s) => s.status.userId)
  const assigneeOf = (card: BoardCard): Person | undefined => personOf(board, card.assigneeId, me)

  const cards = useMemo(() => allCards.filter((c) => c.boardId === board.id), [allCards, board.id])
  // A dropped column holds its new place until the saved board comes back;
  // without this it snaps home for a frame and then jumps again.
  const [columnOverride, setColumnOverride] = useState<BoardColumn[] | null>(null)
  useEffect(() => setColumnOverride(null), [board.columns])
  const columns = useMemo(
    () => columnOverride ?? [...board.columns].sort((a, b) => a.order - b.order),
    [board.columns, columnOverride]
  )

  const [lanes, setLanes] = useState<Lanes>(() => buildLanes(columns, cards))
  const [activeId, setActiveId] = useState<string | null>(null)
  const [openCardId, setOpenCardId] = useState<string | null>(null)
  const dragging = useRef(false)

  // Re-sync from the store, but never while a drag is in flight (that would
  // yank the card out from under the pointer).
  useEffect(() => {
    if (dragging.current) return
    const next = buildLanes(columns, cards)
    setLanes((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next))
  }, [columns, cards])

  const cardsById = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards])

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))

  const laneOf = (id: string, source: Lanes): string | undefined =>
    source[id] ? id : Object.keys(source).find((k) => source[k].includes(id))

  /** Write back every card whose column or position actually changed. */
  const persist = (next: Lanes): void => {
    const changed: BoardCard[] = []
    for (const [columnId, ids] of Object.entries(next)) {
      ids.forEach((id, order) => {
        const card = cardsById.get(id)
        if (card && (card.columnId !== columnId || card.order !== order)) {
          /*
            Only hand the "done" state back to the column when the card lands
            in a column that decides it. Clearing the flag on *every* move
            threw away a tick the user had just made by hand: marking a card
            done and then dragging it to Publicados un-marked it.

            A card whose done-ness came from its old column has no flag to
            begin with, so dragging it back out still un-finishes it.
          */
          const moved = card.columnId !== columnId
          const target = columns.find((c) => c.id === columnId)
          // Dropping decides doneness too: a card dragged to the graveyard is
          // not finished, so a tick made by hand goes with it.
          const columnDecides = target?.done === true || target?.cancelled === true
          changed.push({
            ...card,
            columnId,
            order,
            ...(moved && columnDecides ? { done: undefined } : {})
          })
        }
      })
    }
    if (changed.length) void saveCards(changed)
  }

  const onDragStart = (e: DragStartEvent): void => {
    dragging.current = true
    setActiveId(e.active.id as string)
  }

  const moveColumn = (activeId: string, overId: string): void => {
    const from = columns.findIndex((c) => COLUMN_PREFIX + c.id === activeId)
    const to = columns.findIndex((c) => COLUMN_PREFIX + c.id === overId)
    if (from < 0 || to < 0 || from === to) return
    const next = arrayMove(columns, from, to).map((c, order) => ({ ...c, order }))
    setColumnOverride(next)
    void saveBoard({ ...board, columns: next })
  }

  const onDragOver = (e: DragOverEvent): void => {
    const { active, over } = e
    if (!over || isColumnId(active.id)) return
    const activeCardId = active.id as string
    const overId = over.id as string

    // Drop above or below the hovered card depending on which half we're on.
    const activeTop = active.rect.current.translated?.top
    const dropsBelow = activeTop !== undefined && activeTop > over.rect.top + over.rect.height / 2

    setLanes((prev) => {
      const from = laneOf(activeCardId, prev)
      const to = laneOf(overId, prev)
      if (!from || !to || from === to) return prev
      const src = prev[from].filter((id) => id !== activeCardId)
      const dst = [...prev[to]]
      const overIdx = dst.indexOf(overId)
      const insertAt = overIdx >= 0 ? overIdx + (dropsBelow ? 1 : 0) : dst.length
      dst.splice(insertAt, 0, activeCardId)
      return { ...prev, [from]: src, [to]: dst }
    })
  }

  const onDragEnd = (e: DragEndEvent): void => {
    dragging.current = false
    setActiveId(null)
    const { active, over } = e
    const activeCardId = active.id as string
    if (isColumnId(activeCardId)) {
      if (over) moveColumn(activeCardId, over.id as string)
      return
    }

    let final = lanes
    if (over) {
      const from = laneOf(activeCardId, lanes)
      const to = laneOf(over.id as string, lanes)
      if (from && to && from === to) {
        const oldIndex = lanes[from].indexOf(activeCardId)
        const newIndex = lanes[to].indexOf(over.id as string)
        if (oldIndex !== -1 && newIndex !== -1 && oldIndex !== newIndex) {
          final = { ...lanes, [from]: arrayMove(lanes[from], oldIndex, newIndex) }
          setLanes(final)
        }
      }
    }
    persist(final)
  }

  const onDragCancel = (): void => {
    dragging.current = false
    setActiveId(null)
    setLanes(buildLanes(columns, cards))
  }

  const addCard = (columnId: string, title: string): void => {
    const stamp = new Date().toISOString()
    void saveCard({
      id: uid(),
      boardId: board.id,
      columnId,
      title,
      tags: [],
      assets: [],
      createdAt: stamp,
      updatedAt: stamp,
      order: lanes[columnId]?.length ?? 0
    })
  }

  const patchColumn = (columnId: string, patch: Partial<BoardColumn>): void => {
    void saveBoard({
      ...board,
      columns: board.columns.map((c) => (c.id === columnId ? { ...c, ...patch } : c))
    })
  }

  const toggleCardDone = (cardId: string): void => {
    const card = cardsById.get(cardId)
    if (!card) return
    void saveCard({ ...card, done: !isCardDone(card, columns) })
  }

  const addColumn = (): void => {
    void saveBoard({
      ...board,
      columns: [...board.columns, makeColumn('Nova coluna', board.columns.length)]
    })
  }

  const removeColumn = (columnId: string): void => {
    const remaining = columns.filter((c) => c.id !== columnId)
    if (!remaining.length) return
    // Never destroy cards — relocate them to the first remaining column.
    const orphans = cards.filter((c) => c.columnId === columnId)
    if (orphans.length) {
      const target = remaining[0].id
      const base = lanes[target]?.length ?? 0
      void saveCards(orphans.map((c, i) => ({ ...c, columnId: target, order: base + i })))
    }
    void saveBoard({
      ...board,
      columns: remaining.map((c, i) => ({ ...c, order: i }))
    })
  }

  const activeCard = activeId ? cardsById.get(activeId) : undefined

  return (
    <>
      <DndContext
        sensors={sensors}
        collisionDetection={collisionDetection}
        measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDragEnd={onDragEnd}
        onDragCancel={onDragCancel}
      >
        <div className="flex h-full gap-4 overflow-x-auto px-8 pb-6 scrollbar-thin">
          <SortableContext
            items={columns.map((c) => COLUMN_PREFIX + c.id)}
            strategy={horizontalListSortingStrategy}
          >
            {columns.map((column) => (
              <Column
                key={column.id}
                column={column}
                cardIds={lanes[column.id] ?? []}
                cardsById={cardsById}
                canDelete={columns.length > 1}
                canManage={mayManageColumns}
                canCreate={mayCreateCards}
                onAddCard={(title) => addCard(column.id, title)}
                onRename={(name) => patchColumn(column.id, { name })}
                onRecolor={(color) => patchColumn(column.id, { color })}
                onToggleDone={() =>
                  patchColumn(column.id, { done: !column.done, cancelled: false })
                }
                onToggleCancelled={() =>
                  patchColumn(column.id, { cancelled: !column.cancelled, done: false })
                }
                onDelete={() => removeColumn(column.id)}
                onOpenCard={setOpenCardId}
                onToggleCardDone={toggleCardDone}
                onCardContextMenu={setContextTarget}
                columns={columns}
                assigneeOf={assigneeOf}
              />
            ))}
          </SortableContext>

          {mayManageColumns && (
            <button
              onClick={addColumn}
              className="no-drag flex h-11 w-[280px] shrink-0 items-center justify-center gap-2 rounded-2xl border border-dashed border-border/70 text-sm text-muted-foreground transition-colors hover:border-border hover:bg-surface-hover hover:text-foreground"
            >
              <Plus className="h-4 w-4" /> Nova coluna
            </button>
          )}
        </div>

        <DragOverlay dropAnimation={{ duration: 180, easing: 'cubic-bezier(0.2,0,0,1)' }}>
          {activeCard && (
            <div className="w-[264px] rotate-2">
              <CardBody
                card={activeCard}
                done={isCardDone(activeCard, columns)}
                cancelled={isCardCancelled(activeCard, columns)}
                assignee={assigneeOf(activeCard)}
                dragging
              />
            </div>
          )}
        </DragOverlay>
      </DndContext>

      {contextTarget && (
        <CardContextMenu
          target={contextTarget}
          board={board}
          onClose={() => setContextTarget(null)}
          onOpenCard={setOpenCardId}
        />
      )}

      {openCardId && (
        <CardDetailDialog
          // Remount per card so the autosaved fields reseed from the new card.
          key={openCardId}
          cardId={openCardId}
          board={board}
          onClose={() => setOpenCardId(null)}
        />
      )}
    </>
  )
}

function Column({
  column,
  cardIds,
  cardsById,
  canDelete,
  canManage,
  canCreate,
  onAddCard,
  onRename,
  onRecolor,
  onToggleDone,
  onToggleCancelled,
  onDelete,
  onOpenCard,
  onToggleCardDone,
  onCardContextMenu,
  columns,
  assigneeOf
}: {
  column: BoardColumn
  cardIds: string[]
  cardsById: Map<string, BoardCard>
  canDelete: boolean
  /** Rename, recolour, mark and delete this column. Off for members without the flag. */
  canManage: boolean
  /** Add cards here. Off for members without the flag. */
  canCreate: boolean
  onAddCard: (title: string) => void
  onRename: (name: string) => void
  onRecolor: (color: string) => void
  onToggleDone: () => void
  onToggleCancelled: () => void
  onDelete: () => void
  onOpenCard: (id: string) => void
  onToggleCardDone: (id: string) => void
  onCardContextMenu: (target: ContextTarget) => void
  columns: BoardColumn[]
  assigneeOf: (card: BoardCard) => Person | undefined
}): JSX.Element {
  const { setNodeRef, isOver } = useDroppable({ id: column.id })
  // The header drags the whole column; the card list keeps dragging cards.
  const sortable = useSortable({ id: COLUMN_PREFIX + column.id, disabled: !canManage })
  const [renaming, setRenaming] = useState(false)
  const [draft, setDraft] = useState(column.name)
  const [adding, setAdding] = useState(false)
  const [newTitle, setNewTitle] = useState('')

  const commitRename = (): void => {
    const name = draft.trim()
    if (name && name !== column.name) onRename(name)
    else setDraft(column.name)
    setRenaming(false)
  }

  const commitAdd = (): void => {
    const title = newTitle.trim()
    if (title) onAddCard(title)
    setNewTitle('')
    // Stay open so several cards can be dumped in a row — the ADHD-friendly path.
  }

  return (
    <div
      ref={sortable.setNodeRef}
      style={{
        transform: CSS.Translate.toString(sortable.transform),
        transition: sortable.transition
      }}
      className={cn(
        'flex h-full w-[280px] shrink-0 flex-col rounded-2xl',
        sortable.isDragging && 'relative z-10 bg-surface/90 opacity-80 shadow-elevated'
      )}
    >
      {/* Header — also the handle for dragging the column sideways. */}
      <div
        ref={sortable.setActivatorNodeRef}
        {...(canManage && !renaming ? { ...sortable.attributes, ...sortable.listeners } : {})}
        title={canManage ? 'Arraste para mudar a coluna de lugar' : undefined}
        className={cn(
          'mb-2 flex touch-none items-center gap-2 rounded-lg px-1 py-0.5',
          canManage && 'cursor-grab active:cursor-grabbing'
        )}
      >
        {column.cancelled ? (
          <Ban className="h-3.5 w-3.5 shrink-0 text-destructive" />
        ) : column.done ? (
          <CircleCheckBig className="h-3.5 w-3.5 shrink-0 text-success" />
        ) : (
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-full"
            style={{ backgroundColor: `hsl(${column.color})` }}
          />
        )}
        {renaming ? (
          <input
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commitRename}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
              if (e.key === 'Escape') {
                setDraft(column.name)
                setRenaming(false)
              }
            }}
            className="no-drag min-w-0 flex-1 rounded-md bg-surface-elevated px-1.5 py-0.5 text-sm font-semibold focus:outline-none focus:ring-1 focus:ring-primary/60"
          />
        ) : (
          <button
            onDoubleClick={() => {
              if (!canManage) return
              setDraft(column.name)
              setRenaming(true)
            }}
            className={cn(
              'no-drag min-w-0 flex-1 truncate text-left text-sm font-semibold',
              column.done && 'text-success',
              column.cancelled && 'text-destructive'
            )}
            title={canManage ? 'Duplo clique para renomear' : undefined}
          >
            {column.name}
          </button>
        )}
        <span className="shrink-0 rounded-md bg-surface-elevated px-1.5 py-0.5 text-[11px] tabular text-muted-foreground">
          {cardIds.length}
        </span>
        {canManage && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="no-drag flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground">
                <MoreHorizontal className="h-4 w-4" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                onSelect={() => {
                  setDraft(column.name)
                  setRenaming(true)
                }}
              >
                Renomear
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={onToggleDone} active={column.done === true}>
                <span className="flex items-center gap-2">
                  <CircleCheckBig className="h-4 w-4" />
                  Coluna de conclusão
                </span>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={onToggleCancelled} active={column.cancelled === true}>
                <span className="flex items-center gap-2">
                  <Ban className="h-4 w-4" />
                  Coluna de cancelados
                </span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <div className="grid grid-cols-7 gap-1.5 px-2.5 py-2">
                {COLUMN_COLORS.map((color) => (
                  <button
                    key={color}
                    onClick={() => onRecolor(color)}
                    className={cn(
                      'h-5 w-5 rounded-full transition-transform hover:scale-110',
                      column.color === color &&
                        'ring-2 ring-foreground/70 ring-offset-2 ring-offset-surface-elevated'
                    )}
                    style={{ backgroundColor: `hsl(${color})` }}
                    aria-label={`Cor ${color}`}
                  />
                ))}
              </div>
              {canDelete && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onSelect={onDelete}
                    className="text-destructive data-[highlighted]:bg-destructive/10"
                  >
                    Excluir coluna
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      {/* Cards */}
      <div
        ref={setNodeRef}
        className={cn(
          'flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto rounded-2xl border border-transparent p-1.5 transition-colors scrollbar-thin',
          column.done && 'border-success/20 bg-success/[0.04]',
          column.cancelled && 'border-destructive/20 bg-destructive/[0.04]',
          isOver && 'border-primary/40 bg-primary/5'
        )}
      >
        <SortableContext items={cardIds} strategy={verticalListSortingStrategy}>
          <AnimatePresence initial={false}>
            {cardIds.map((id) => {
              const card = cardsById.get(id)
              if (!card) return null
              return (
                <SortableCard
                  key={id}
                  card={card}
                  done={isCardDone(card, columns)}
                  cancelled={isCardCancelled(card, columns)}
                  assignee={assigneeOf(card)}
                  onOpen={() => onOpenCard(id)}
                  onToggleDone={() => onToggleCardDone(id)}
                  onContextMenu={(e) => {
                    e.preventDefault()
                    onCardContextMenu({ cardId: id, x: e.clientX, y: e.clientY })
                  }}
                />
              )
            })}
          </AnimatePresence>
        </SortableContext>

        {cardIds.length === 0 && !adding && (
          <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-border/50 py-8 text-center text-xs text-muted-foreground">
            Solte um card aqui
          </div>
        )}

        {/* Add card */}
        {adding ? (
          <div className="rounded-xl border border-primary/40 bg-surface/80 p-2">
            <textarea
              autoFocus
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  commitAdd()
                }
                if (e.key === 'Escape') {
                  setNewTitle('')
                  setAdding(false)
                }
              }}
              placeholder="Título do card…"
              rows={2}
              className="no-drag w-full resize-none bg-transparent text-sm placeholder:text-muted-foreground/60 focus:outline-none"
            />
            <div className="mt-1 flex items-center gap-1.5">
              <button
                onClick={commitAdd}
                className="no-drag flex h-7 items-center gap-1 rounded-lg bg-primary px-2.5 text-xs font-medium text-primary-foreground"
              >
                <Check className="h-3.5 w-3.5" /> Adicionar
              </button>
              <button
                onClick={() => {
                  setNewTitle('')
                  setAdding(false)
                }}
                className="no-drag flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-surface-hover hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ) : (
          canCreate && (
            <button
              onClick={() => setAdding(true)}
              className="no-drag flex h-8 shrink-0 items-center gap-1.5 rounded-xl px-2 text-xs text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground"
            >
              <Plus className="h-3.5 w-3.5" /> Adicionar card
            </button>
          )
        )}
      </div>
    </div>
  )
}

function SortableCard({
  card,
  done,
  cancelled,
  assignee,
  onOpen,
  onToggleDone,
  onContextMenu
}: {
  card: BoardCard
  done: boolean
  cancelled: boolean
  assignee?: Person
  onOpen: () => void
  onToggleDone: () => void
  onContextMenu: (e: React.MouseEvent) => void
}): JSX.Element {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: card.id
  })
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      {...attributes}
      {...listeners}
      onClick={onOpen}
      onContextMenu={onContextMenu}
      className={cn('no-drag touch-none', isDragging && 'opacity-30')}
    >
      <CardBody
        card={card}
        done={done}
        cancelled={cancelled}
        assignee={assignee}
        onToggleDone={onToggleDone}
      />
    </div>
  )
}

/** The visual card. Shared by the list and the drag overlay. */
function CardBody({
  card,
  done,
  cancelled,
  assignee,
  dragging,
  onToggleDone
}: {
  card: BoardCard
  done?: boolean
  cancelled?: boolean
  /** Whose card it is, on a shared board. Absent when nobody is assigned. */
  assignee?: Person
  dragging?: boolean
  onToggleDone?: () => void
}): JSX.Element {
  const steps = card.checklist ?? []
  const doneSteps = steps.filter((c) => c.done).length
  // Text lines and files alike: the clip says "something is attached here".
  const assetCount = (card.assets?.length ?? 0) + (card.attachments?.length ?? 0)
  // A card is finished by its column or by hand — never by its tasks, since a
  // deliverable can have every step done and still be waiting to publish.
  const finished = done ?? false
  const dropped = cancelled ?? false
  // Both states strike the text out; only the colour says which one it is.
  const struck = finished || dropped
  // A TikTok made of shorts, or a short already used in one.
  const isTikTok = card.kind === 'compilation'
  const inTikTok = useAppStore(
    (s) =>
      !isTikTok &&
      s.cards.some(
        (c) => c.kind === 'compilation' && c.boardId === card.boardId && c.parts?.includes(card.id)
      )
  )

  return (
    <motion.div
      layout={!dragging}
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95 }}
      // The person's colour as a variable, so the tint below keeps a hover state.
      style={assignee ? ({ '--tint': assignee.color } as React.CSSProperties) : undefined}
      className={cn(
        'group/card relative cursor-grab select-none rounded-xl border border-border/70 bg-surface/70 p-3 transition-colors hover:border-border hover:bg-surface-hover active:cursor-grabbing',
        // Lightly tinted in the person's colour — unless done or dropped,
        // whose own tint says more about the card than whose it is.
        assignee &&
          !struck &&
          'border-[hsl(var(--tint)/0.3)] bg-[hsl(var(--tint)/0.08)] hover:border-[hsl(var(--tint)/0.45)] hover:bg-[hsl(var(--tint)/0.14)]',
        finished && !dropped && 'border-success/25 bg-success/[0.06] opacity-70 hover:opacity-100',
        dropped && 'border-destructive/25 bg-destructive/[0.06] opacity-60 hover:opacity-100',
        dragging && 'border-primary/50 bg-surface-elevated shadow-elevated'
      )}
    >
      {/*
        Whose card it is, readable from across the board: a bar in the
        person's colour down the left edge. Its own element rather than an
        inset shadow, which the dragging state's shadow would replace.
      */}
      {assignee && (
        <span
          aria-hidden
          className="absolute inset-y-2 left-0 w-1 rounded-r-full"
          style={{ backgroundColor: `hsl(${assignee.color})` }}
        />
      )}
      <div className="flex items-start gap-2">
        {dropped ? (
          <span
            className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-md border border-destructive bg-destructive text-white"
            title="Card dropado — arraste para fora da coluna para retomar"
          >
            <X className="h-3 w-3" strokeWidth={3} />
          </span>
        ) : (
          onToggleDone && (
            <button
              onClick={(e) => {
                // The whole card is a drag handle and opens the dialog on click.
                e.stopPropagation()
                onToggleDone()
              }}
              onPointerDown={(e) => e.stopPropagation()}
              className={cn(
                'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-md border transition-colors',
                finished
                  ? 'border-success bg-success text-white'
                  : 'border-border hover:border-success/70 group-hover/card:border-muted-foreground/60'
              )}
              title={finished ? 'Marcar como não concluído' : 'Marcar como concluído'}
            >
              {finished && <Check className="h-3 w-3" strokeWidth={3} />}
            </button>
          )
        )}
        <p
          className={cn(
            'min-w-0 flex-1 text-sm leading-snug',
            struck && 'text-muted-foreground line-through',
            dropped && 'decoration-destructive/60'
          )}
        >
          {card.title}
        </p>
      </div>

      {card.notes && (
        <p
          className={cn(
            'mt-1.5 line-clamp-2 text-xs text-muted-foreground',
            struck && 'line-through decoration-muted-foreground/40',
            dropped && 'decoration-destructive/40'
          )}
        >
          {toPlainText(card.notes)}
        </p>
      )}

      {(assignee ||
        steps.length > 0 ||
        card.tags.length > 0 ||
        card.dueDate ||
        assetCount > 0 ||
        isTikTok ||
        inTikTok) && (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {isTikTok && (
            <span className="flex items-center gap-1 rounded-md bg-primary/15 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
              <Clapperboard className="h-3 w-3" />
              TikTok · {card.parts?.length ?? 0} partes
            </span>
          )}
          {inTikTok && (
            <span
              title="Já está num TikTok"
              className="flex items-center rounded-md bg-primary/10 px-1 py-0.5 text-primary"
            >
              <Clapperboard className="h-3 w-3" />
            </span>
          )}
          {assignee && <PersonChip person={assignee} />}
          {assetCount > 0 && (
            <span className="flex items-center gap-1 rounded-md bg-surface-elevated px-1.5 py-0.5 text-[10px] text-muted-foreground">
              <Paperclip className="h-3 w-3" />
              {assetCount}
            </span>
          )}
          {steps.length > 0 && (
            <span
              className={cn(
                'flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium',
                doneSteps === steps.length
                  ? 'bg-success/15 text-success'
                  : 'bg-primary/15 text-primary'
              )}
            >
              <ListChecks className="h-3 w-3" />
              {doneSteps}/{steps.length}
            </span>
          )}
          {card.dueDate && (
            <span className="flex items-center gap-1 rounded-md bg-surface-elevated px-1.5 py-0.5 text-[10px] text-muted-foreground">
              <CalendarDays className="h-3 w-3" />
              {/*
                dayLabel builds the date in local time. `new Date('2026-09-07')`
                parses as midnight *UTC*, which west of Greenwich renders as the
                day before — the board showed 06 set for a card the dialog
                called 7 Set, and changing the date looked like it did nothing.
              */}
              {dayLabel(card.dueDate)}
              {card.dueTime && ` · ${card.dueTime}`}
            </span>
          )}
          {card.tags.map((tag) => (
            <span
              key={tag}
              className="rounded-md bg-surface-elevated px-1.5 py-0.5 text-[10px] text-muted-foreground"
            >
              #{tag}
            </span>
          ))}
        </div>
      )}
    </motion.div>
  )
}
