import { useEffect, useState } from 'react'
import {
  FileText,
  KanbanSquare,
  LayoutDashboard,
  MoreHorizontal,
  Pencil,
  Plus,
  Ticket,
  Trash2,
  Users
} from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { DynamicIcon } from '@/components/dynamic-icon'
import { useAppStore } from '@/stores/app-store'
import { useBoardsUiStore, type SpaceTab } from '@/stores/boards-ui-store'
import { BoardDialog } from '@/features/boards/board-dialog'
import { orderBoards } from '@/features/boards/board-order'
import { BoardView } from '@/features/boards/board-view'
import { JoinDialog } from '@/features/sharing/join-dialog'
import { ShareDialog } from '@/features/sharing/share-dialog'
import { cn } from '@/lib/utils'
import type { Board } from '@shared/types'
import { SpaceOverview } from './space-overview'
import { SpacePages } from './space-pages'

const TABS: { id: SpaceTab; label: string; icon: typeof FileText }[] = [
  { id: 'geral', label: 'Visão geral', icon: LayoutDashboard },
  { id: 'quadro', label: 'Quadro', icon: KanbanSquare },
  { id: 'paginas', label: 'Páginas', icon: FileText }
]

/**
 * A space: one channel or project with everything about it in one place — how
 * the work stands, the board, and the pages where its workflow is written.
 */
export function SpacePage(): JSX.Element {
  const boards = useAppStore((s) => s.boards)
  const boardOrder = useAppStore((s) => s.settings.boardOrder)
  const selectedId = useBoardsUiStore((s) => s.selectedId)
  const select = useBoardsUiStore((s) => s.select)
  const tabs = useBoardsUiStore((s) => s.tabs)
  const setTab = useBoardsUiStore((s) => s.setTab)
  const [dialog, setDialog] = useState<'edit' | 'share' | 'delete' | null>(null)

  const board = boards.find((b) => b.id === selectedId) ?? orderBoards(boards, boardOrder)[0]

  // Remember the space actually shown, which falls back to the first one
  // when the stored choice no longer exists.
  useEffect(() => {
    if (board && board.id !== selectedId) select(board.id)
  }, [board, selectedId, select])

  if (!board) return <NoSpaces />

  const member = board.shared?.role === 'member'
  const tab = tabs[board.id] ?? 'geral'

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-4 px-8 pb-4 pt-6">
        <span
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
          style={{ background: `hsl(${board.color} / 0.14)`, color: `hsl(${board.color})` }}
        >
          <DynamicIcon name={board.icon} className="h-5 w-5" />
        </span>
        <h1 className="min-w-0 truncate text-xl font-semibold tracking-tight">{board.name}</h1>
        {board.shared && (
          <span
            className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground"
            title={member ? 'Compartilhado com você' : 'Você compartilhou este quadro'}
          >
            <Users className="h-3.5 w-3.5" /> {member ? 'Com você' : 'Compartilhado'}
          </span>
        )}

        <div className="ml-2 flex shrink-0 gap-0.5 rounded-xl border border-border/70 bg-surface/50 p-0.5">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(board.id, t.id)}
              className={cn(
                'no-drag flex h-7 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors',
                tab === t.id
                  ? 'bg-surface-elevated text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <t.icon className="h-3.5 w-3.5" /> {t.label}
            </button>
          ))}
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-2">
          <Button size="sm" variant="secondary" onClick={() => setDialog('share')}>
            <Users className="h-3.5 w-3.5" /> {board.shared ? 'Acesso' : 'Compartilhar'}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" variant="ghost" className="px-2" title="Mais">
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {/* The name and look of a shared board are its owner's. */}
              {!member && (
                <DropdownMenuItem onSelect={() => setDialog('edit')}>
                  <span className="flex items-center gap-2">
                    <Pencil className="h-3.5 w-3.5" /> Nome, cor e ícone
                  </span>
                </DropdownMenuItem>
              )}
              <DropdownMenuItem
                onSelect={() => setDialog('delete')}
                className="text-destructive data-[highlighted]:bg-destructive/10"
              >
                <span className="flex items-center gap-2">
                  <Trash2 className="h-3.5 w-3.5" /> {member ? 'Sair do espaço' : 'Excluir espaço'}
                </span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <div className="min-h-0 flex-1" key={board.id}>
        {tab === 'geral' && <SpaceOverview board={board} />}
        {tab === 'quadro' && <BoardView board={board} />}
        {tab === 'paginas' && <SpacePages board={board} />}
      </div>

      {dialog === 'edit' && <BoardDialog board={board} onClose={() => setDialog(null)} />}
      {dialog === 'share' && <ShareDialog board={board} onClose={() => setDialog(null)} />}
      {dialog === 'delete' && <DeleteDialog board={board} onClose={() => setDialog(null)} />}
    </div>
  )
}

/** Deleting means three different things depending on whose board it is. */
function DeleteDialog({ board, onClose }: { board: Board; onClose: () => void }): JSX.Element {
  const deleteBoard = useAppStore((s) => s.deleteBoard)
  const cards = useAppStore((s) => s.cards).filter((c) => c.boardId === board.id).length
  const pages = useAppStore((s) => s.brainNotes).filter((n) => n.boardId === board.id).length
  const member = board.shared?.role === 'member'
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            {member ? `Sair de “${board.name}”?` : `Excluir “${board.name}”?`}
          </DialogTitle>
          <DialogDescription>
            {member
              ? 'O espaço some deste PC. O dono e as outras pessoas continuam com ele.'
              : `${cards} ${cards === 1 ? 'card some' : 'cards somem'}${
                  board.shared ? ' para todo mundo que tem acesso, não só para você' : ''
                }.`}
            {pages > 0 && ' As páginas continuam em Notas.'}
          </DialogDescription>
        </DialogHeader>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            variant="destructive"
            onClick={() => {
              void deleteBoard(board.id)
              onClose()
            }}
          >
            {member ? 'Sair' : board.shared ? 'Excluir para todos' : 'Excluir'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function NoSpaces(): JSX.Element {
  const select = useBoardsUiStore((s) => s.select)
  const [dialog, setDialog] = useState<'new' | 'join' | null>(null)
  return (
    <div className="flex h-full flex-col items-center justify-center px-8 text-center">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10">
        <KanbanSquare className="h-6 w-6 text-primary" />
      </div>
      <h2 className="text-xl font-semibold tracking-tight">Um espaço para cada projeto</h2>
      <p className="mt-2 max-w-sm text-sm text-muted-foreground">
        Cada espaço tem um quadro para acompanhar as etapas e páginas para anotar como você
        trabalha.
      </p>
      <Button variant="primary" className="mt-6" onClick={() => setDialog('new')}>
        <Plus className="h-4 w-4" /> Criar espaço
      </Button>
      {/* Someone invited to a board starts here, with nothing of their own yet. */}
      <Button variant="ghost" className="mt-2" onClick={() => setDialog('join')}>
        <Ticket className="h-4 w-4" /> Tenho um código de convite
      </Button>
      {dialog === 'new' && <BoardDialog onClose={() => setDialog(null)} onCreated={select} />}
      {dialog === 'join' && <JoinDialog onClose={() => setDialog(null)} onJoined={select} />}
    </div>
  )
}
