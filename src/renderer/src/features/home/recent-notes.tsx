import { useState } from 'react'
import { PenLine } from 'lucide-react'
import { useAppStore } from '@/stores/app-store'
import { NoteIcon } from '@/features/brain/note-icon'
import { spaceOf, useOpenNote } from '@/features/brain/note-actions'
import { useCapture } from '@/features/quick-capture/quick-capture-dialog'

/** A line to write a thought down, and the notes last worked on. */
export function RecentNotes(): JSX.Element {
  const notes = useAppStore((s) => s.brainNotes)
  const boards = useAppStore((s) => s.boards)
  const openNote = useOpenNote()
  const capture = useCapture()
  const [draft, setDraft] = useState('')
  const recent = [...notes].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 7)

  return (
    <section className="rounded-2xl border border-border/70 bg-surface/50 p-4">
      <div className="relative">
        <PenLine className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || !draft.trim()) return
            capture(draft.trim())
            setDraft('')
          }}
          placeholder="Anotar uma ideia…"
          className="no-drag h-9 w-full rounded-lg border border-input bg-background/40 pl-9 pr-3 text-sm placeholder:text-muted-foreground/60 focus:border-primary/60 focus:outline-none"
        />
      </div>
      {recent.length > 0 && (
        <>
          <h3 className="mb-1 mt-4 px-2 text-xs font-semibold text-muted-foreground">
            Notas recentes
          </h3>
          {recent.map((n) => {
            const space = spaceOf(n, boards)
            return (
              <button
                key={n.id}
                onClick={() => openNote(n)}
                className="no-drag flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm transition-colors hover:bg-surface-hover"
              >
                <NoteIcon note={n} />
                <span className="min-w-0 flex-1 truncate">{n.title || 'Sem título'}</span>
                {space && (
                  <span
                    title={space.name}
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ background: `hsl(${space.color})` }}
                  />
                )}
              </button>
            )
          })}
        </>
      )}
    </section>
  )
}
