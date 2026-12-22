import { useNavigate } from 'react-router-dom'
import { useAppStore } from '@/stores/app-store'
import { useBoardsUiStore } from '@/stores/boards-ui-store'
import { useBrainUiStore } from '@/stores/brain-ui-store'
import { useToastStore } from '@/stores/toast-store'
import { uid } from '@/lib/utils'
import type { Board, BrainNote } from '@shared/types'

/** Save part of a note, on top of its freshest copy in the store. */
export function useUpdateNote(): (id: string, patch: Partial<BrainNote>) => void {
  const saveBrainNotes = useAppStore((s) => s.saveBrainNotes)
  return (id, patch) => {
    const fresh = useAppStore.getState().brainNotes.find((n) => n.id === id)
    if (fresh) void saveBrainNotes([{ ...fresh, ...patch, updatedAt: new Date().toISOString() }])
  }
}

/** A new note, saved. Opening it is up to whoever asked. */
export function useCreateNote(): (init?: Partial<BrainNote>) => BrainNote {
  const saveBrainNotes = useAppStore((s) => s.saveBrainNotes)
  return (init = {}) => {
    const stamp = new Date().toISOString()
    const all = useAppStore.getState().brainNotes
    const note: BrainNote = {
      id: uid(),
      title: '',
      body: '',
      topics: [],
      createdAt: stamp,
      updatedAt: stamp,
      // Pages go to the end of the ones beside them.
      ...(init.boardId ? { order: nextOrder(all, init.boardId, init.parentId) } : {}),
      ...init
    }
    void saveBrainNotes([note])
    return note
  }
}

export function nextOrder(notes: BrainNote[], boardId: string, parentId?: string): number {
  return Math.max(-1, ...pagesUnder(notes, boardId, parentId).map((n) => n.order ?? 0)) + 1
}

/** The space a note is a page of, if that space is still on this PC. */
export function spaceOf(note: Pick<BrainNote, 'boardId'>, boards: Board[]): Board | undefined {
  return note.boardId ? boards.find((b) => b.id === note.boardId) : undefined
}

/** The pages right under a page — or at the top of a space — in order. */
export function pagesUnder(notes: BrainNote[], boardId: string, parentId?: string): BrainNote[] {
  return notes
    .filter((n) => n.boardId === boardId && (n.parentId ?? undefined) === parentId)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.createdAt.localeCompare(b.createdAt))
}

/** Every page under a page, at any depth. */
export function descendantsOf(notes: BrainNote[], id: string): BrainNote[] {
  const direct = notes.filter((n) => n.parentId === id)
  return direct.flatMap((n) => [n, ...descendantsOf(notes, n.id)])
}

/** The pages above a page, from the top down. */
export function ancestorsOf(notes: BrainNote[], note: BrainNote): BrainNote[] {
  const out: BrainNote[] = []
  let at = notes.find((n) => n.id === note.parentId)
  while (at && !out.includes(at)) {
    out.unshift(at)
    const parentId = at.parentId
    at = notes.find((n) => n.id === parentId)
  }
  return out
}

/**
 * Open a note where it lives, from any screen: a page in its space, anything
 * else in Notas.
 */
export function useOpenNote(): (note: Pick<BrainNote, 'id' | 'boardId'>) => void {
  const navigate = useNavigate()
  return (note) => {
    const space = spaceOf(note, useAppStore.getState().boards)
    if (space) {
      useBoardsUiStore.getState().select(space.id)
      useBoardsUiStore.getState().openPage(space.id, note.id)
      navigate('/espaco')
    } else {
      const ui = useBrainUiStore.getState()
      ui.setSearch('')
      ui.setView('notes')
      ui.select(note.id)
      navigate('/notas')
    }
  }
}

/** Open a space from any screen, on the tab it was left on unless told. */
export function useOpenSpace(): (boardId: string, tab?: 'geral' | 'quadro' | 'paginas') => void {
  const navigate = useNavigate()
  return (boardId, tab) => {
    const ui = useBoardsUiStore.getState()
    ui.select(boardId)
    if (tab) ui.setTab(boardId, tab)
    navigate('/espaco')
  }
}

/** To the trash, with the way back on screen. */
export function useTrashNote(): (note: BrainNote) => void {
  const trashBrainNote = useAppStore((s) => s.trashBrainNote)
  const restoreBrainNote = useAppStore((s) => s.restoreBrainNote)
  const push = useToastStore((s) => s.push)
  return (note) => {
    const under = descendantsOf(useAppStore.getState().brainNotes, note.id).length
    void trashBrainNote(note.id)
    push({
      title: 'Foi para a lixeira',
      lines: [
        `“${note.title || 'Sem título'}”${
          under > 0 ? ` e ${under} ${under === 1 ? 'subpágina' : 'subpáginas'}` : ''
        }`
      ],
      hint: 'Clique para desfazer',
      onClick: () => void restoreBrainNote(note.id),
      duration: 8000
    })
  }
}

/** Move a note, and the pages under it, to a space (or out of all of them). */
export function useMoveNote(): (note: BrainNote, boardId?: string, parentId?: string) => void {
  const saveBrainNotes = useAppStore((s) => s.saveBrainNotes)
  return (note, boardId, parentId) => {
    const all = useAppStore.getState().brainNotes
    const fresh = all.find((n) => n.id === note.id)
    if (!fresh) return
    void saveBrainNotes([
      {
        ...fresh,
        boardId,
        parentId,
        order: boardId ? nextOrder(all, boardId, parentId) : undefined,
        // Putting it somewhere is sorting it.
        ...(boardId ? { inbox: false } : {})
      },
      ...descendantsOf(all, note.id).map((n) => ({ ...n, boardId }))
    ])
  }
}

/** A copy of one page, right after it. Its subpages are not copied. */
export function useDuplicateNote(): (note: BrainNote) => BrainNote {
  const createNote = useCreateNote()
  return (note) =>
    createNote({
      title: note.title ? `${note.title} (cópia)` : '',
      body: note.body,
      topics: note.topics,
      icon: note.icon,
      boardId: note.boardId,
      parentId: note.parentId
    })
}
