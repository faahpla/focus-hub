import { useState } from 'react'
import { ChevronRight, Copy, FileText, Lock, MoreHorizontal, Plus, Trash2 } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { DragHandle, SortableItem, SortableList } from '@/components/ui/sortable'
import { useAppStore } from '@/stores/app-store'
import { useBoardsUiStore } from '@/stores/boards-ui-store'
import { NoteEditor } from '@/features/brain/note-editor'
import { NoteIcon } from '@/features/brain/note-icon'
import {
  pagesUnder,
  useCreateNote,
  useDuplicateNote,
  useOpenNote,
  useTrashNote
} from '@/features/brain/note-actions'
import { cn } from '@/lib/utils'
import type { Board, BrainNote } from '@shared/types'
import { NewPageMenu, useNewPage } from './new-page-menu'
import { PAGE_TEMPLATES } from './page-templates'

/** The pages of a space: their tree on the left, the open one on the right. */
export function SpacePages({ board }: { board: Board }): JSX.Element {
  const notes = useAppStore((s) => s.brainNotes)
  const openId = useBoardsUiStore((s) => s.pages[board.id])
  const pages = notes.filter((n) => n.boardId === board.id)
  // The first page, until one is picked: the tab never opens on nothing.
  const open = pages.find((n) => n.id === openId) ?? pagesUnder(notes, board.id)[0]

  if (pages.length === 0) return <NoPages board={board} />

  return (
    <div className="flex h-full min-h-0 border-t border-border/60">
      <aside className="flex w-64 shrink-0 flex-col border-r border-border/60">
        <div className="flex items-center justify-between px-3 pb-1.5 pt-3">
          <span className="px-1 text-xs font-medium text-muted-foreground">Páginas</span>
          <NewPageMenu board={board}>
            <button
              title="Nova página"
              className="no-drag flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground"
            >
              <Plus className="h-4 w-4" />
            </button>
          </NewPageMenu>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3 scrollbar-thin">
          <Siblings board={board} activeId={open?.id} />
        </div>
        {board.shared && (
          <p className="flex items-start gap-1.5 border-t border-border/60 px-4 py-2.5 text-[11px] leading-snug text-muted-foreground">
            <Lock className="mt-0.5 h-3 w-3 shrink-0" /> As páginas ficam só neste PC. Quem tem
            acesso ao quadro não vê.
          </p>
        )}
      </aside>
      <div className="min-w-0 flex-1">{open && <NoteEditor key={open.id} note={open} />}</div>
    </div>
  )
}

/** One level of the tree, in the order the user drags it into. */
function Siblings({
  board,
  parentId,
  activeId
}: {
  board: Board
  parentId?: string
  activeId?: string
}): JSX.Element {
  const notes = useAppStore((s) => s.brainNotes)
  const saveBrainNotes = useAppStore((s) => s.saveBrainNotes)
  const pages = pagesUnder(notes, board.id, parentId)

  return (
    <SortableList
      ids={pages.map((n) => n.id)}
      onReorder={(ids) =>
        void saveBrainNotes(
          ids.flatMap((id, order) => {
            const page = pages.find((n) => n.id === id)
            return page && page.order !== order ? [{ ...page, order }] : []
          })
        )
      }
    >
      {pages.map((page) => (
        <SortableItem key={page.id} id={page.id}>
          <PageRow board={board} page={page} activeId={activeId} />
        </SortableItem>
      ))}
    </SortableList>
  )
}

function PageRow({
  board,
  page,
  activeId
}: {
  board: Board
  page: BrainNote
  activeId?: string
}): JSX.Element {
  const notes = useAppStore((s) => s.brainNotes)
  const [open, setOpen] = useState(true)
  const openNote = useOpenNote()
  const createNote = useCreateNote()
  const duplicate = useDuplicateNote()
  const trash = useTrashNote()
  const hasChildren = notes.some((n) => n.boardId === board.id && n.parentId === page.id)
  const active = page.id === activeId

  const addUnder = (): void => {
    setOpen(true)
    openNote(createNote({ boardId: board.id, parentId: page.id }))
  }

  return (
    <div>
      <div
        className={cn(
          'group relative flex items-center rounded-lg transition-colors',
          active ? 'bg-surface-elevated' : 'hover:bg-surface-hover'
        )}
      >
        <DragHandle className="w-4 shrink-0 opacity-0 group-hover:opacity-100 [&>svg]:h-3 [&>svg]:w-3" />
        <button
          onClick={() => setOpen((o) => !o)}
          aria-label={open ? 'Recolher' : 'Expandir'}
          className={cn(
            'no-drag flex h-5 w-4 shrink-0 items-center justify-center text-muted-foreground',
            !hasChildren && 'invisible'
          )}
        >
          <ChevronRight className={cn('h-3 w-3 transition-transform', open && 'rotate-90')} />
        </button>
        <button
          onClick={() => openNote(page)}
          className={cn(
            'no-drag flex min-w-0 flex-1 items-center gap-2 py-1.5 pl-1 pr-2 text-left text-sm',
            active
              ? 'font-medium text-foreground'
              : 'text-muted-foreground group-hover:text-foreground'
          )}
        >
          <NoteIcon note={page} />
          <span className="truncate">{page.title || 'Sem título'}</span>
        </button>
        <span className="absolute right-1 flex rounded bg-surface-hover opacity-0 focus-within:opacity-100 group-hover:opacity-100 has-[[data-state=open]]:opacity-100">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="no-drag flex h-5 w-5 items-center justify-center rounded text-muted-foreground hover:text-foreground">
                <MoreHorizontal className="h-3.5 w-3.5" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              <DropdownMenuItem onSelect={() => openNote(duplicate(page))}>
                <span className="flex items-center gap-2">
                  <Copy className="h-3.5 w-3.5" /> Duplicar
                </span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onSelect={() => trash(page)}
                className="text-destructive data-[highlighted]:bg-destructive/10"
              >
                <span className="flex items-center gap-2">
                  <Trash2 className="h-3.5 w-3.5" /> Mover para a lixeira
                </span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <button
            onClick={addUnder}
            title="Nova subpágina"
            className="no-drag flex h-5 w-5 items-center justify-center rounded text-muted-foreground hover:text-foreground"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </span>
      </div>
      {hasChildren && open && (
        <div className="pl-3.5">
          <Siblings board={board} parentId={page.id} activeId={activeId} />
        </div>
      )}
    </div>
  )
}

function NoPages({ board }: { board: Board }): JSX.Element {
  const newPage = useNewPage(board)
  return (
    <div className="mx-auto max-w-2xl px-8 pt-12">
      <h2 className="text-lg font-semibold tracking-tight">Anote como {board.name} funciona</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Fluxo de postagem, checklists, pesquisas. Comece por um modelo ou em branco.
      </p>
      <div className="mt-5 grid gap-2 sm:grid-cols-2">
        {PAGE_TEMPLATES.map((t) => (
          <Start
            key={t.id}
            icon={t.icon}
            name={t.name}
            hint={t.description}
            onClick={() => newPage(t)}
          />
        ))}
        <Start
          icon={<FileText className="h-5 w-5 text-muted-foreground" />}
          name="Em branco"
          hint="Uma página vazia"
          onClick={() => newPage()}
        />
      </div>
    </div>
  )
}

function Start({
  icon,
  name,
  hint,
  onClick
}: {
  icon: React.ReactNode
  name: string
  hint: string
  onClick: () => void
}): JSX.Element {
  return (
    <button
      onClick={onClick}
      className="no-drag flex items-center gap-3 rounded-xl border border-border/70 bg-surface/50 p-3.5 text-left transition-colors hover:border-primary/40 hover:bg-surface-hover"
    >
      <span className="flex w-6 shrink-0 justify-center text-xl leading-none">{icon}</span>
      <span className="min-w-0">
        <span className="block text-sm font-medium">{name}</span>
        <span className="block truncate text-xs text-muted-foreground">{hint}</span>
      </span>
    </button>
  )
}
