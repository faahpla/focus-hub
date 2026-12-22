import { useMemo, useState } from 'react'
import { ArchiveRestore, KanbanSquare, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useAppStore } from '@/stores/app-store'
import { useNavigatorStore } from '@/stores/navigator-store'
import { NoteIcon } from '@/features/brain/note-icon'
import { snippetOf } from '@/features/brain/brain-links'
import { TRASH_DAYS } from '@shared/types'

const DAY_MS = 24 * 60 * 60 * 1000

/** Deleted notes and the ones that became cards, until they expire. */
export function TrashPage(): JSX.Element {
  const trash = useAppStore((s) => s.brainTrash)
  const cards = useAppStore((s) => s.cards)
  const restore = useAppStore((s) => s.restoreBrainNote)
  const purge = useAppStore((s) => s.purgeBrainTrash)
  const openCard = useNavigatorStore((s) => s.openCard)
  /** What waits for a second click: a note's id, or everything. */
  const [confirming, setConfirming] = useState<string | 'all' | null>(null)

  // Pages that went along with another are part of its row.
  const rows = useMemo(() => {
    const ids = new Set(trash.map((n) => n.id))
    return trash
      .filter((n) => !n.trashedWith || !ids.has(n.trashedWith))
      .map((note) => ({ note, along: trash.filter((n) => n.trashedWith === note.id).length }))
      .sort((a, b) => b.note.trashedAt.localeCompare(a.note.trashedAt))
  }, [trash])

  return (
    <div className="mx-auto max-w-3xl px-8 pb-24 pt-8">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Lixeira</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Notas excluídas e as que viraram card. Somem sozinhas depois de {TRASH_DAYS} dias.
          </p>
        </div>
        {rows.length > 0 && (
          <Button
            size="sm"
            variant={confirming === 'all' ? 'destructive' : 'secondary'}
            onBlur={() => setConfirming(null)}
            onClick={() => {
              if (confirming !== 'all') return setConfirming('all')
              setConfirming(null)
              void purge()
            }}
          >
            <Trash2 className="h-3.5 w-3.5" />
            {confirming === 'all' ? 'Confirmar: apagar tudo' : 'Esvaziar'}
          </Button>
        )}
      </div>

      {rows.length === 0 ? (
        <div className="mt-16 flex flex-col items-center gap-3 text-center text-sm text-muted-foreground">
          <Trash2 className="h-9 w-9 opacity-40" />
          Nada por aqui.
        </div>
      ) : (
        <div className="mt-6 space-y-1.5">
          {rows.map(({ note, along }) => {
            const card = note.cardId ? cards.find((c) => c.id === note.cardId) : undefined
            const left = Math.max(
              1,
              Math.ceil(
                (new Date(note.trashedAt).getTime() + TRASH_DAYS * DAY_MS - Date.now()) / DAY_MS
              )
            )
            return (
              <div
                key={note.id}
                className="group flex items-center gap-3 rounded-xl border border-border/60 bg-surface/40 px-3.5 py-2.5"
              >
                <NoteIcon note={note} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{note.title || 'Sem título'}</p>
                  <p className="truncate text-[11px] text-muted-foreground">
                    {along > 0 && `${along} ${along === 1 ? 'subpágina' : 'subpáginas'} · `}
                    {snippetOf(note.body, 90) || 'Sem texto'}
                  </p>
                </div>
                {card && (
                  <button
                    onClick={() => openCard(card.id)}
                    className="no-drag flex shrink-0 items-center gap-1 rounded-md bg-primary/10 px-2 py-0.5 text-[11px] text-primary transition-colors hover:bg-primary/20"
                  >
                    <KanbanSquare className="h-3 w-3" /> Virou card
                  </button>
                )}
                <span className="shrink-0 text-[11px] tabular text-muted-foreground">
                  {left} {left === 1 ? 'dia' : 'dias'}
                </span>
                <Button size="sm" variant="ghost" onClick={() => void restore(note.id)}>
                  <ArchiveRestore className="h-3.5 w-3.5" /> Restaurar
                </Button>
                <Button
                  size="sm"
                  variant={confirming === note.id ? 'destructive' : 'ghost'}
                  title="Apagar de vez"
                  onBlur={() => setConfirming(null)}
                  onClick={() => {
                    if (confirming !== note.id) return setConfirming(note.id)
                    setConfirming(null)
                    void purge(note.id)
                  }}
                >
                  {confirming === note.id ? 'Apagar' : <Trash2 className="h-3.5 w-3.5" />}
                </Button>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
