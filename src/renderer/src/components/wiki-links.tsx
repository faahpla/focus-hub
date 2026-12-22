import { Extension, type Editor } from '@tiptap/react'
import { Plugin, PluginKey, type EditorState } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import type { Node as PMNode } from '@tiptap/pm/model'
import { FilePlus2, FileText, SquareKanban } from 'lucide-react'
import { CaretMenuBox, CaretMenuRow, useCaretMenu, type CaretQuery } from './caret-menu'

/** Something a link can point at. */
export interface WikiTarget {
  title: string
  kind: 'note' | 'card'
}

/**
 * `[[Título]]` links inside the editor, the way Obsidian has them: typed as
 * plain text, shown as links, opened with a click. Typing `[[` offers the
 * notes that exist. The text stays exactly what was typed — the links are a
 * way of showing it, not something stored apart from it.
 */
export interface WikiLinkSource {
  /** Whether a note or card with this title exists; missing ones look different. */
  exists: (title: string) => boolean
  /** Open (or create) the note a link points at. */
  open: (title: string) => void
  /** What to offer while typing after `[[`. */
  suggest: (query: string) => WikiTarget[]
  /** Changes when the set of notes does, so links re-check what exists. */
  version: unknown
}

const key = new PluginKey<DecorationSet>('wikiLinks')
const LINK = /\[\[([^[\]\n]+?)\]\]/g

function decorate(doc: PMNode, exists: (title: string) => boolean): DecorationSet {
  const found: Decoration[] = []
  doc.descendants((node, pos) => {
    if (!node.isText || !node.text) return
    for (const match of node.text.matchAll(LINK)) {
      const title = match[1].trim()
      const from = pos + (match.index ?? 0)
      found.push(
        Decoration.inline(from, from + match[0].length, {
          class: exists(title) ? 'wiki-link' : 'wiki-link wiki-link-missing',
          'data-wiki': title,
          title: exists(title)
            ? `Abrir “${title}” · Alt+clique para editar`
            : `Criar a nota “${title}” · Alt+clique para editar`
        })
      )
    }
  })
  return DecorationSet.create(doc, found)
}

/** The extension, reading the current source through a ref that never goes stale. */
export function wikiLinksExtension(source: { current: WikiLinkSource | undefined }): Extension {
  return Extension.create({
    name: 'wikiLinks',
    addProseMirrorPlugins() {
      const exists = (title: string): boolean => source.current?.exists(title) ?? true
      return [
        new Plugin<DecorationSet>({
          key,
          state: {
            init: (_, state: EditorState) => decorate(state.doc, exists),
            apply: (tr, old) =>
              tr.docChanged || tr.getMeta(key)
                ? decorate(tr.doc, exists)
                : old.map(tr.mapping, tr.doc)
          },
          props: {
            decorations: (state) => key.getState(state),
            handleClick: (_view, _pos, event) => {
              const link = (event.target as HTMLElement | null)?.closest?.('[data-wiki]')
              if (!link || event.altKey) return false
              source.current?.open(link.getAttribute('data-wiki') ?? '')
              return true
            }
          }
        })
      ]
    }
  })
}

/** Ask the links to look again — after a note was created, renamed or deleted. */
export function refreshWikiLinks(editor: Editor): void {
  if (!editor.isDestroyed) editor.view.dispatch(editor.state.tr.setMeta(key, true))
}

/** What is being typed after an open `[[`, if anything. */
function pendingLink(editor: Editor): CaretQuery | null {
  const { selection } = editor.state
  if (!selection.empty) return null
  const $at = selection.$from
  const before = $at.parent.textBetween(0, $at.parentOffset, undefined, '￼')
  const match = /\[\[([^[\]\n]*)$/.exec(before)
  if (!match) return null
  // A `]]` already right after the caret is part of the link being finished.
  const after = $at.parent.textBetween($at.parentOffset, $at.parent.content.size, undefined, '￼')
  return {
    from: selection.from - match[0].length,
    to: selection.from + (after.startsWith(']]') ? 2 : 0),
    query: match[1]
  }
}

type Option = WikiTarget | { title: string; kind: 'new' }

/** The list under the caret after `[[`. Picking writes the whole `[[Título]]`. */
export function WikiSuggest({
  editor,
  source
}: {
  editor: Editor
  source: WikiLinkSource
}): JSX.Element | null {
  const menu = useCaretMenu<Option>(
    editor,
    pendingLink,
    (raw) => {
      const query = raw.trim()
      const found: Option[] = source.suggest(raw).slice(0, 8)
      const known = found.some((t) => t.title.toLowerCase() === query.toLowerCase())
      return query && !known ? [...found, { title: query, kind: 'new' }] : found
    },
    (option, at) =>
      editor
        .chain()
        .focus()
        .insertContentAt(
          { from: at.from, to: at.to },
          { type: 'text', text: `[[${option.title}]]` }
        )
        .run()
  )
  if (!menu.open) return null

  return (
    <CaretMenuBox style={menu.style}>
      {menu.options.map((option, i) => (
        <CaretMenuRow
          key={`${option.kind}:${option.title}`}
          active={i === menu.active}
          onHover={() => menu.setActive(i)}
          onPick={() => menu.choose(option)}
        >
          {option.kind === 'new' ? (
            <FilePlus2 className="h-3.5 w-3.5 shrink-0 text-primary" />
          ) : option.kind === 'card' ? (
            <SquareKanban className="h-3.5 w-3.5 shrink-0" />
          ) : (
            <FileText className="h-3.5 w-3.5 shrink-0" />
          )}
          <span className="min-w-0 flex-1 truncate">
            {option.kind === 'new' ? `Ligar a uma nota nova: “${option.title}”` : option.title}
          </span>
          {option.kind === 'card' && (
            <span className="shrink-0 text-[10px] text-muted-foreground/70">card</span>
          )}
        </CaretMenuRow>
      ))}
    </CaretMenuBox>
  )
}
