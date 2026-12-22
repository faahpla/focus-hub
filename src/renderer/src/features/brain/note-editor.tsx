import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Check,
  ChevronRight,
  CornerDownLeft,
  Inbox,
  KanbanSquare,
  Link2,
  Pin,
  Plus,
  Trash2,
  X
} from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Button } from '@/components/ui/button'
import { RichTextEditor } from '@/components/rich-text-editor'
import type { WikiLinkSource } from '@/components/wiki-links'
import { ExportTextButton } from '@/components/export-text-button'
import { useAppStore } from '@/stores/app-store'
import { useNavigatorStore } from '@/stores/navigator-store'
import { useAutosavedText } from '@/hooks/use-autosave'
import { COLUMN_COLORS } from '@/features/boards/board-templates'
import { searchable } from '@/features/boards/card-flow'
import { relativeDayLabel, toDayKey } from '@/lib/dates'
import { cn, uid } from '@/lib/utils'
import type { BrainNote, BrainTopic } from '@shared/types'
import { backlinksOf, byTitleKey, linksIn, renameLinks, snippetOf, titleKey } from './brain-links'
import {
  ancestorsOf,
  pagesUnder,
  spaceOf,
  useCreateNote,
  useOpenNote,
  useTrashNote,
  useUpdateNote
} from './note-actions'
import { EmojiPicker } from './emoji-picker'
import { MoveMenu } from './move-menu'
import { NoteIcon } from './note-icon'
import { ToCardDialog } from './to-card-dialog'

/**
 * An open note, laid out like a page: a thin bar with where it lives and what
 * can be done with it, then the title and the text, centred. The same editor
 * serves Notas and the pages of a space.
 */
export function NoteEditor({ note }: { note: BrainNote }): JSX.Element {
  const notes = useAppStore((s) => s.brainNotes)
  const topics = useAppStore((s) => s.brainTopics)
  const cards = useAppStore((s) => s.cards)
  const boards = useAppStore((s) => s.boards)
  const saveBrainNotes = useAppStore((s) => s.saveBrainNotes)
  const openCard = useNavigatorStore((s) => s.openCard)
  const update = useUpdateNote()
  const createNote = useCreateNote()
  const openNote = useOpenNote()
  const trash = useTrashNote()

  const [toCard, setToCard] = useState(false)

  // ---- Title ----------------------------------------------------------------
  /*
    Committed on Enter, on leaving the field and on switching notes — never
    while typing. Renaming rewrites the links that point here, and doing that
    on every keystroke would drag them through every half-typed title, some of
    which could be another note's name.
  */
  const [title, setTitle] = useState(note.title)
  const titleRef = useRef(title)
  titleRef.current = title
  useEffect(() => setTitle(note.title), [note.title])

  const commitTitle = (): void => {
    const all = useAppStore.getState().brainNotes
    const fresh = all.find((n) => n.id === note.id)
    const next = titleRef.current.trim()
    if (!fresh || next === fresh.title) return
    const stamp = new Date().toISOString()
    const changed: BrainNote[] = [{ ...fresh, title: next, updatedAt: stamp }]
    // Links follow the rename — unless another note shares the old title, in
    // which case they may mean that one and are left alone.
    const oldKey = titleKey(fresh.title)
    const shared = all.some((n) => n.id !== fresh.id && titleKey(n.title) === oldKey)
    if (oldKey && next && !shared) {
      for (const other of all) {
        if (other.id === fresh.id) continue
        const body = renameLinks(other.body, fresh.title, next)
        if (body !== other.body) changed.push({ ...other, body, updatedAt: stamp })
      }
    }
    void saveBrainNotes(changed)
  }
  // Leaving the note with an uncommitted title still saves it.
  const commitRef = useRef(commitTitle)
  commitRef.current = commitTitle
  useEffect(() => () => commitRef.current(), [])

  // A new note starts at its title. A moment later, not on mount: the menu
  // that created it still holds the focus until it is gone.
  const titleInput = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (titleRef.current) return
    const timer = setTimeout(() => titleInput.current?.focus(), 40)
    return () => clearTimeout(timer)
  }, [])

  // ---- Body -----------------------------------------------------------------
  const [body, setBody] = useAutosavedText(note.body, (next) => update(note.id, { body: next }))

  // ---- Links ----------------------------------------------------------------
  const noteByTitle = useMemo(() => byTitleKey(notes), [notes])
  const cardByTitle = useMemo(() => byTitleKey(cards), [cards])
  const titlesVersion = useMemo(
    () => [...notes, ...cards].map((n) => n.title).join('\n'),
    [notes, cards]
  )
  const links = useMemo<WikiLinkSource>(
    () => ({
      exists: (t) => noteByTitle.has(titleKey(t)) || cardByTitle.has(titleKey(t)),
      open: (t) => {
        const target = noteByTitle.get(titleKey(t))
        const card = cardByTitle.get(titleKey(t))
        if (target) openNote(target)
        else if (card) openCard(card.id)
        // A link to nothing yet creates the note, next to this one.
        else {
          openNote(
            createNote({
              title: t.trim(),
              topics: note.topics,
              boardId: note.boardId,
              parentId: note.parentId
            })
          )
        }
      },
      suggest: (query) => {
        const q = searchable(query.trim())
        const rank = <T extends { title: string; updatedAt: string }>(items: T[]): T[] =>
          items
            .filter((n) => n.title.trim() && searchable(n.title).includes(q))
            .sort(
              (a, b) =>
                Number(searchable(b.title).startsWith(q)) -
                  Number(searchable(a.title).startsWith(q)) ||
                b.updatedAt.localeCompare(a.updatedAt)
            )
        return [
          ...rank(notes.filter((n) => n.id !== note.id))
            .map((n) => ({
              title: n.title,
              kind: 'note' as const
            }))
            .slice(0, q ? 5 : 8),
          // Hundreds of cards: only once there is something to look for.
          ...(q ? rank(cards).map((c) => ({ title: c.title, kind: 'card' as const })) : [])
        ]
      },
      version: titlesVersion
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [noteByTitle, cardByTitle, titlesVersion, note.id, note.topics, note.boardId, note.parentId]
  )
  const backlinks = useMemo(() => backlinksOf(note, notes), [note, notes])
  const outgoing = useMemo(() => linksIn(body), [body])

  // ---- Topics ---------------------------------------------------------------
  const noteTopics = note.topics
    .map((id) => topics.find((t) => t.id === id))
    .filter((t): t is BrainTopic => !!t)

  const toggleTopic = (id: string): void => {
    const has = note.topics.includes(id)
    // Giving a note a topic is sorting it: it leaves the inbox.
    update(note.id, {
      topics: has ? note.topics.filter((t) => t !== id) : [...note.topics, id],
      ...(has ? {} : { inbox: false })
    })
  }

  // ---- Where it lives -------------------------------------------------------
  const space = spaceOf(note, boards)
  const above = space ? ancestorsOf(notes, note) : []
  const under = space ? pagesUnder(notes, space.id, note.id) : []

  return (
    <div className="flex h-full min-w-0 flex-col">
      <div className="flex h-12 shrink-0 items-center gap-3 border-b border-border/60 px-4">
        <div className="flex min-w-0 flex-1 items-center gap-1 text-xs text-muted-foreground">
          <MoveMenu note={note} />
          {above.map((n) => (
            <span key={n.id} className="flex min-w-0 items-center gap-1">
              <ChevronRight className="h-3 w-3 shrink-0 opacity-50" />
              <button
                onClick={() => openNote(n)}
                className="no-drag truncate rounded-md px-1.5 py-1 transition-colors hover:bg-surface-hover hover:text-foreground"
              >
                {n.title || 'Sem título'}
              </button>
            </span>
          ))}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {note.inbox && (
            <button
              onClick={() => update(note.id, { inbox: false })}
              title="Tirar da caixa de entrada"
              className="no-drag mr-1 flex items-center gap-1 rounded-lg border border-warning/40 bg-warning/10 px-2 py-1 text-[11px] text-warning transition-colors hover:bg-warning/20"
            >
              <Inbox className="h-3 w-3" /> Marcar como organizada
            </button>
          )}
          <Button size="sm" variant="secondary" onClick={() => setToCard(true)}>
            <KanbanSquare className="h-3.5 w-3.5" /> Virar card
          </Button>
          <ExportTextButton folder="Notas" name={note.title || 'Sem título'} value={body} />
          <button
            onClick={() => update(note.id, { pinned: !note.pinned })}
            title={note.pinned ? 'Desafixar' : 'Fixar'}
            className={cn(
              'no-drag flex h-7 w-7 items-center justify-center rounded-lg transition-colors',
              note.pinned
                ? 'bg-primary/15 text-primary'
                : 'text-muted-foreground hover:bg-surface-hover hover:text-foreground'
            )}
          >
            <Pin className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => trash(note)}
            title="Mover para a lixeira"
            className="no-drag flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin">
        <div className="mx-auto flex min-h-full w-full max-w-3xl flex-col px-10 pb-24 pt-8">
          <div className="group/header">
            <div className="flex h-10 items-end">
              <EmojiPicker value={note.icon} onChange={(icon) => update(note.id, { icon })} />
            </div>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onBlur={commitTitle}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  e.currentTarget.blur()
                }
              }}
              ref={titleInput}
              placeholder="Sem título"
              className="no-drag mt-1 w-full bg-transparent text-3xl font-bold tracking-tight placeholder:text-muted-foreground/40 focus:outline-none"
            />
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              {noteTopics.map((topic) => (
                <span
                  key={topic.id}
                  className="flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium"
                  style={{ background: `hsl(${topic.color} / 0.15)`, color: `hsl(${topic.color})` }}
                >
                  {topic.name}
                  <button
                    onClick={() => toggleTopic(topic.id)}
                    className="no-drag opacity-50 transition-opacity hover:opacity-100"
                    aria-label={`Tirar do tópico ${topic.name}`}
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                </span>
              ))}
              <TopicPicker selected={note.topics} onToggle={toggleTopic} />
              <span className="text-[11px] text-muted-foreground">
                Editada {relativeDayLabel(toDayKey(new Date(note.updatedAt))).toLowerCase()}
              </span>
            </div>
          </div>

          <RichTextEditor
            key={note.id}
            value={body}
            onChange={setBody}
            links={links}
            placeholder="Escreva… / abre os blocos (checklist, tabela, título) e [[ liga a outra nota ou card."
            className="page-body mt-5 min-h-[14rem] flex-1 text-[15px] leading-relaxed"
          />

          {space && (
            <div className="mt-8">
              {under.length > 0 && (
                <p className="mb-1.5 text-xs font-medium text-muted-foreground">Subpáginas</p>
              )}
              {under.map((n) => (
                <button
                  key={n.id}
                  onClick={() => openNote(n)}
                  className="no-drag flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm transition-colors hover:bg-surface-hover"
                >
                  <NoteIcon note={n} />
                  <span className="truncate underline decoration-border underline-offset-4">
                    {n.title || 'Sem título'}
                  </span>
                </button>
              ))}
              <button
                onClick={() => openNote(createNote({ boardId: space.id, parentId: note.id }))}
                className="no-drag flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground"
              >
                <Plus className="h-3.5 w-3.5" /> Nova subpágina
              </button>
            </div>
          )}

          {(backlinks.length > 0 || outgoing.length > 0) && (
            <div className="mt-8 space-y-4 border-t border-border/60 pt-5">
              {backlinks.length > 0 && (
                <div>
                  <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                    <CornerDownLeft className="h-3.5 w-3.5" /> Mencionada em ({backlinks.length})
                  </p>
                  <div className="grid gap-1.5 sm:grid-cols-2">
                    {backlinks.map((n) => (
                      <button
                        key={n.id}
                        onClick={() => openNote(n)}
                        className="no-drag rounded-xl border border-border/70 bg-surface/40 px-3 py-2 text-left transition-colors hover:bg-surface-hover"
                      >
                        <p className="flex items-center gap-1.5 truncate text-sm font-medium">
                          <NoteIcon note={n} />
                          {n.title || 'Sem título'}
                        </p>
                        <p className="mt-0.5 line-clamp-2 text-[11px] text-muted-foreground">
                          {snippetOf(n.body, 120) || 'Sem texto'}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {outgoing.length > 0 && (
                <div>
                  <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                    <Link2 className="h-3.5 w-3.5" /> Liga para
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {outgoing.map((t) => {
                      const exists = links.exists(t)
                      return (
                        <button
                          key={t}
                          onClick={() => links.open(t)}
                          title={
                            exists ? 'Abrir' : 'Essa nota ainda não existe — clique para criar'
                          }
                          className={cn(
                            'no-drag flex items-center gap-1 rounded-lg border px-2 py-0.5 text-xs transition-colors',
                            exists
                              ? 'border-primary/30 bg-primary/10 text-primary hover:bg-primary/20'
                              : 'border-dashed border-border text-muted-foreground hover:text-foreground'
                          )}
                        >
                          {!exists && <Plus className="h-3 w-3" />}
                          {t}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* What is on screen, not what was last saved: typing saves with a delay. */}
      {toCard && <ToCardDialog note={{ ...note, title, body }} onClose={() => setToCard(false)} />}
    </div>
  )
}

/** "+ Tópico": tick the note's topics, or create one by typing its name. */
function TopicPicker({
  selected,
  onToggle
}: {
  selected: string[]
  onToggle: (id: string) => void
}): JSX.Element {
  const topics = useAppStore((s) => s.brainTopics)
  const saveBrainTopics = useAppStore((s) => s.saveBrainTopics)
  const [draft, setDraft] = useState('')

  const create = async (): Promise<void> => {
    const name = draft.trim()
    if (!name) return
    const existing = topics.find((t) => titleKey(t.name) === titleKey(name))
    if (existing) {
      if (!selected.includes(existing.id)) onToggle(existing.id)
    } else {
      const topic: BrainTopic = {
        id: uid(),
        name,
        color: COLUMN_COLORS[topics.length % COLUMN_COLORS.length],
        order: topics.length
      }
      await saveBrainTopics([...topics, topic])
      onToggle(topic.id)
    }
    setDraft('')
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className="no-drag flex items-center gap-1 rounded-lg border border-dashed border-border px-2 py-0.5 text-[11px] text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground">
          <Plus className="h-3 w-3" /> Tópico
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-80 w-56 overflow-y-auto">
        <div className="p-1.5" onKeyDown={(e) => e.stopPropagation()}>
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                void create()
              }
            }}
            placeholder="Novo tópico e Enter…"
            className="no-drag h-7 w-full rounded-md border border-input bg-surface/60 px-2 text-xs placeholder:text-muted-foreground/60 focus:border-primary/60 focus:outline-none"
          />
        </div>
        {topics.length > 0 && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel>Tópicos</DropdownMenuLabel>
          </>
        )}
        {[...topics]
          .sort((a, b) => a.order - b.order)
          .map((topic) => (
            <DropdownMenuItem
              key={topic.id}
              onSelect={(e) => {
                e.preventDefault()
                onToggle(topic.id)
              }}
            >
              <span className="flex w-full items-center gap-2">
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ background: `hsl(${topic.color})` }}
                />
                <span className="min-w-0 flex-1 truncate">{topic.name}</span>
                {selected.includes(topic.id) && <Check className="h-3.5 w-3.5 text-primary" />}
              </span>
            </DropdownMenuItem>
          ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
