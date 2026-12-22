import { ChevronDown, CornerLeftUp, StickyNote } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { DynamicIcon } from '@/components/dynamic-icon'
import { useAppStore } from '@/stores/app-store'
import { orderBoards } from '@/features/boards/board-order'
import type { BrainNote } from '@shared/types'
import { descendantsOf, pagesUnder, spaceOf, useMoveNote, useOpenNote } from './note-actions'
import { NoteIcon } from './note-icon'

/** Where a note lives, and the way to send it — with its subpages — elsewhere. */
export function MoveMenu({ note }: { note: BrainNote }): JSX.Element {
  const notes = useAppStore((s) => s.brainNotes)
  const boards = useAppStore((s) => s.boards)
  const boardOrder = useAppStore((s) => s.settings.boardOrder)
  const moveNote = useMoveNote()
  const openNote = useOpenNote()
  const space = spaceOf(note, boards)

  const move = (boardId?: string, parentId?: string): void => {
    moveNote(note, boardId, parentId)
    openNote({ id: note.id, boardId })
  }

  // Not into itself, nor into a page of its own.
  const own = new Set([note.id, ...descendantsOf(notes, note.id).map((n) => n.id)])
  const targets = (parentId?: string, depth = 0): { page: BrainNote; depth: number }[] =>
    space
      ? pagesUnder(notes, space.id, parentId)
          .filter((n) => !own.has(n.id))
          .flatMap((page) => [{ page, depth }, ...targets(page.id, depth + 1)])
      : []
  const pages = targets()

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          title="Mover para outro lugar"
          className="no-drag flex shrink-0 items-center gap-1.5 rounded-md px-1.5 py-1 transition-colors hover:bg-surface-hover hover:text-foreground"
        >
          {space ? (
            <DynamicIcon
              name={space.icon}
              className="h-3.5 w-3.5"
              style={{ color: `hsl(${space.color})` }}
            />
          ) : (
            <StickyNote className="h-3.5 w-3.5" />
          )}
          {space?.name ?? 'Notas'}
          <ChevronDown className="h-3 w-3 opacity-60" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-96 w-64 overflow-y-auto">
        <DropdownMenuLabel>Mover para o espaço</DropdownMenuLabel>
        {orderBoards(boards, boardOrder).map((b) => (
          <DropdownMenuItem
            key={b.id}
            active={b.id === space?.id}
            onSelect={() => b.id !== space?.id && move(b.id)}
          >
            <span className="flex items-center gap-2">
              <DynamicIcon
                name={b.icon}
                className="h-4 w-4 shrink-0"
                style={{ color: `hsl(${b.color})` }}
              />
              <span className="truncate">{b.name}</span>
            </span>
          </DropdownMenuItem>
        ))}
        <DropdownMenuItem active={!space} onSelect={() => space && move()}>
          <span className="flex items-center gap-2">
            <StickyNote className="h-4 w-4 shrink-0" /> Notas (sem espaço)
          </span>
        </DropdownMenuItem>
        {space && (note.parentId || pages.length > 0) && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel>Dentro da página</DropdownMenuLabel>
            {note.parentId && (
              <DropdownMenuItem onSelect={() => move(space.id)}>
                <span className="flex items-center gap-2">
                  <CornerLeftUp className="h-4 w-4 shrink-0" /> Primeiro nível
                </span>
              </DropdownMenuItem>
            )}
            {pages.map(({ page, depth }) => (
              <DropdownMenuItem
                key={page.id}
                active={page.id === note.parentId}
                onSelect={() => page.id !== note.parentId && move(space.id, page.id)}
              >
                <span className="flex items-center gap-2" style={{ paddingLeft: depth * 12 }}>
                  <NoteIcon note={page} />
                  <span className="truncate">{page.title || 'Sem título'}</span>
                </span>
              </DropdownMenuItem>
            ))}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
