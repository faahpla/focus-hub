import { useMemo } from 'react'
import { useAppStore } from '@/stores/app-store'
import { DynamicIcon } from '@/components/dynamic-icon'
import { isCardOpen, isLate } from '@/features/boards/card-flow'
import { orderBoards } from '@/features/boards/board-order'
import { useOpenSpace } from '@/features/brain/note-actions'

/**
 * Every space with how much is moving in it, stage by stage. Finished and
 * dropped columns are left out — this is about what is still being made.
 */
export function SpacesGrid(): JSX.Element | null {
  const cards = useAppStore((s) => s.cards)
  const boards = useAppStore((s) => s.boards)
  const boardOrder = useAppStore((s) => s.settings.boardOrder)
  const openSpace = useOpenSpace()

  const rows = useMemo(
    () =>
      orderBoards(boards, boardOrder).map((board) => {
        const open = cards.filter((c) => c.boardId === board.id && isCardOpen(c, board))
        return {
          board,
          total: open.length,
          late: open.filter(isLate).length,
          stages: [...board.columns]
            .sort((a, b) => a.order - b.order)
            .map((col) => ({ col, count: open.filter((c) => c.columnId === col.id).length }))
            .filter((s) => s.count > 0)
        }
      }),
    [cards, boards, boardOrder]
  )
  if (rows.length === 0) return null

  return (
    <section>
      <h2 className="mb-2.5 text-xs font-semibold text-muted-foreground">Espaços</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {rows.map(({ board, total, late, stages }) => (
          <button
            key={board.id}
            onClick={() => openSpace(board.id)}
            className="no-drag rounded-2xl border border-border/70 bg-surface/50 p-4 text-left transition-colors hover:border-border hover:bg-surface-hover"
          >
            <div className="flex items-center gap-2.5">
              <DynamicIcon
                name={board.icon}
                className="h-4 w-4 shrink-0"
                style={{ color: `hsl(${board.color})` }}
              />
              <span className="min-w-0 flex-1 truncate text-sm font-medium">{board.name}</span>
              <span className="text-xs tabular text-muted-foreground">{total}</span>
            </div>
            <div className="mt-3 flex h-1.5 gap-0.5 overflow-hidden rounded-full bg-muted/50">
              {stages.map((s) => (
                <span
                  key={s.col.id}
                  title={`${s.col.name}: ${s.count}`}
                  style={{ flexGrow: s.count, background: `hsl(${s.col.color})` }}
                />
              ))}
            </div>
            <p className="mt-2 truncate text-[11px] text-muted-foreground">
              {late > 0 && (
                <span className="text-destructive">
                  {late} {late === 1 ? 'atrasada' : 'atrasadas'} ·{' '}
                </span>
              )}
              {stages.map((s) => `${s.col.name} ${s.count}`).join(' · ') || 'Nada em produção'}
            </p>
          </button>
        ))}
      </div>
    </section>
  )
}
