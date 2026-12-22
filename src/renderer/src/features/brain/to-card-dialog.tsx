import { useMemo, useState } from 'react'
import { KanbanSquare } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { useAppStore } from '@/stores/app-store'
import { useBoardsUiStore } from '@/stores/boards-ui-store'
import { useNavigatorStore } from '@/stores/navigator-store'
import { useToastStore } from '@/stores/toast-store'
import { canOnBoard } from '@/features/boards/board-templates'
import { cn, uid } from '@/lib/utils'
import type { BrainNote } from '@shared/types'

/**
 * Turn a note into a card: pick the board and the column, and the note's
 * text becomes the card's script. The note itself goes away — to the trash,
 * once the card is on the board — so an idea never exists twice.
 */
export function ToCardDialog({
  note,
  onClose
}: {
  note: BrainNote
  onClose: () => void
}): JSX.Element {
  const boards = useAppStore((s) => s.boards)
  const cards = useAppStore((s) => s.cards)
  const noteToCard = useAppStore((s) => s.noteToCard)
  const [busy, setBusy] = useState(false)
  const lastBoardId = useBoardsUiStore((s) => s.selectedId)
  const openCard = useNavigatorStore((s) => s.openCard)
  const push = useToastStore((s) => s.push)

  // Boards this PC may add cards to; the note's own space first, then the one
  // last opened.
  const preferred = note.boardId ?? lastBoardId
  const options = useMemo(
    () =>
      boards
        .filter((b) => canOnBoard(b, 'createCards') && b.columns.length > 0)
        .sort((a, b) => Number(b.id === preferred) - Number(a.id === preferred)),
    [boards, preferred]
  )
  const [boardId, setBoardId] = useState(options[0]?.id)
  const board = options.find((b) => b.id === boardId)
  const columns = useMemo(
    () => (board ? [...board.columns].sort((a, b) => a.order - b.order) : []),
    [board]
  )
  // A new idea belongs in the first column still in progress.
  const [columnId, setColumnId] = useState<string | undefined>()
  const column =
    columns.find((c) => c.id === columnId) ??
    columns.find((c) => !c.done && !c.cancelled) ??
    columns[0]

  const create = async (): Promise<void> => {
    if (!board || !column || busy) return
    setBusy(true)
    const stamp = new Date().toISOString()
    const id = uid()
    const created = await noteToCard(note.id, {
      id,
      boardId: board.id,
      columnId: column.id,
      title: note.title.trim() || 'Sem título',
      notes: note.body,
      tags: [],
      assets: [],
      createdAt: stamp,
      updatedAt: stamp,
      order: cards.filter((c) => c.columnId === column.id).length
    })
    setBusy(false)
    if (!created) {
      push({
        title: 'O card não foi criado',
        lines: ['O espaço recusou a mudança. A nota continua aqui, intacta.'],
        variant: 'warning'
      })
      return
    }
    onClose()
    push({
      title: `Virou card em ${board.name}`,
      lines: [`Está em ${column.name}, com o texto no roteiro. A nota saiu da lista.`],
      hint: 'Clique para abrir o card',
      onClick: () => openCard(id),
      variant: 'success',
      duration: 8000
    })
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Virar card</DialogTitle>
          <DialogDescription>
            “{note.title || 'Sem título'}” vira um card, com o texto da nota no roteiro. A nota sai
            da lista e fica 30 dias na lixeira.
          </DialogDescription>
        </DialogHeader>

        {options.length === 0 ? (
          <p className="py-4 text-sm text-muted-foreground">
            Nenhum espaço onde você possa criar cards.
          </p>
        ) : (
          <div className="space-y-4">
            <div>
              <p className="mb-2 text-xs font-medium text-muted-foreground">Espaço</p>
              <div className="flex flex-wrap gap-1.5">
                {options.map((b) => (
                  <button
                    key={b.id}
                    onClick={() => {
                      setBoardId(b.id)
                      setColumnId(undefined)
                    }}
                    className={cn(
                      'no-drag flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-sm transition-colors',
                      b.id === board?.id
                        ? 'border-primary/50 bg-primary/15 text-foreground'
                        : 'border-border text-muted-foreground hover:bg-surface-hover hover:text-foreground'
                    )}
                  >
                    <KanbanSquare className="h-3.5 w-3.5" style={{ color: `hsl(${b.color})` }} />
                    {b.name}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="mb-2 text-xs font-medium text-muted-foreground">Coluna</p>
              <div className="flex flex-wrap gap-1.5">
                {columns.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => setColumnId(c.id)}
                    className={cn(
                      'no-drag flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs transition-colors',
                      c.id === column?.id
                        ? 'border-primary/50 bg-primary/15 text-foreground'
                        : 'border-border text-muted-foreground hover:bg-surface-hover hover:text-foreground'
                    )}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ background: `hsl(${c.color})` }}
                    />
                    {c.name}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        <div className="mt-6 flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            variant="primary"
            onClick={() => void create()}
            disabled={!board || !column || busy}
          >
            Criar card
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
