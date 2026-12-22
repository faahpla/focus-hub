import { useEffect, useRef, useState } from 'react'
import { EditorContent, useEditor, useEditorState, type Editor } from '@tiptap/react'
import { BubbleMenu } from '@tiptap/react/menus'
import StarterKit from '@tiptap/starter-kit'
import Highlight from '@tiptap/extension-highlight'
import { TaskItem, TaskList } from '@tiptap/extension-list'
import { TableKit } from '@tiptap/extension-table'
import { Placeholder } from '@tiptap/extensions'
import { Fragment, Slice } from '@tiptap/pm/model'
import {
  BetweenHorizontalStart,
  BetweenVerticalStart,
  Bold,
  Columns2,
  Heading1,
  Heading2,
  Highlighter,
  Italic,
  List,
  ListChecks,
  ListOrdered,
  Pilcrow,
  Quote,
  RemoveFormatting,
  Rows2,
  Strikethrough,
  Trash2,
  Underline
} from 'lucide-react'
import { toEditorHtml } from '@/lib/rich-text'
import {
  WikiSuggest,
  refreshWikiLinks,
  wikiLinksExtension,
  type WikiLinkSource
} from './wiki-links'
import { SlashMenu } from './slash-menu'
import { cn } from '@/lib/utils'

/**
 * A text box that takes formatting: select text and a small menu offers bold,
 * italic, underline, strike, highlight, titles, lists and quote. The usual
 * shortcuts work too (Ctrl+B, Ctrl+I, Ctrl+U), and so does Markdown typed at
 * the start of a line — "# " for a title, "- " for a list, "[] " for a
 * checklist. In notes, "/" offers every kind of block.
 *
 * Every box understands every block, menu or not: a note's text becomes a
 * card's script, and a table the card could not hold would be lost there.
 *
 * Every line is a paragraph with no gap, so it reads like the plain box it
 * replaced and old texts look the same until they get formatted.
 */
export function RichTextEditor({
  value,
  onChange,
  onBlur,
  placeholder,
  autoFocus,
  className,
  contentClassName,
  style,
  boxRef,
  links,
  editable = true
}: {
  /** Stored value: the editor's HTML, or plain text from before formatting. */
  value: string
  onChange: (html: string) => void
  onBlur?: () => void
  placeholder?: string
  /** Focus on mount, with the caret at the end — or at the start, for reading. */
  autoFocus?: boolean | 'start'
  className?: string
  /** On the text column inside the box, when the box is wider than the text. */
  contentClassName?: string
  style?: React.CSSProperties
  /** The scrolling box, for callers that scroll it themselves (the reader). */
  boxRef?: (el: HTMLDivElement | null) => void
  /**
   * Turn on `[[Título]]` links between notes. Read when the
   * editor is created: an editor either has links or it doesn't.
   */
  links?: WikiLinkSource
  /** Off for text shown but not edited here, like a compilation's assembled script. */
  editable?: boolean
}): JSX.Element {
  // What this editor last handed out, so its own echo is not loaded back in
  // (that would reset the caret on every keystroke).
  const emitted = useRef(value)
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange
  const onBlurRef = useRef(onBlur)
  onBlurRef.current = onBlur
  const linksRef = useRef(links)
  linksRef.current = links

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        code: false,
        // A link would be one click away from navigating the app's window.
        link: false
      }),
      Highlight,
      TaskList,
      TaskItem.configure({ nested: true }),
      TableKit.configure({ table: { resizable: false } }),
      Placeholder.configure({ placeholder: placeholder ?? '' }),
      ...(links ? [wikiLinksExtension(linksRef)] : [])
    ],
    content: toEditorHtml(value),
    editable,
    // Keep runs of spaces as typed; the default squeezes them into one, which
    // would quietly rewrite indented lines the first time a text is edited.
    parseOptions: { preserveWhitespace: 'full' },
    autofocus: autoFocus === 'start' ? 'start' : autoFocus ? 'end' : false,
    editorProps: {
      attributes: { class: 'rich-text no-drag focus:outline-none' },
      /*
        Plain text pastes one paragraph per line, blank lines included. The
        default merges runs of line breaks, which closed up the spacing of
        every script pasted in.
      */
      clipboardTextParser: (text, _context, _plain, view) => {
        const { schema } = view.state
        const lines = text.split(/\r\n?|\n/)
        const nodes = lines.map((line) =>
          schema.nodes.paragraph.create(null, line ? schema.text(line) : undefined)
        )
        return new Slice(Fragment.from(nodes), 1, 1)
      },
      // And copies back out the same way: one line per paragraph.
      clipboardTextSerializer: (slice) =>
        slice.content.textBetween(0, slice.content.size, '\n', (leaf) =>
          leaf.type.name === 'hardBreak' ? '\n' : ''
        )
    },
    onUpdate: ({ editor: e }) => {
      const html = e.isEmpty ? '' : e.getHTML()
      emitted.current = html
      onChangeRef.current(html)
    },
    onBlur: () => onBlurRef.current?.()
  })

  // A change from outside (the reader, another device) replaces the content.
  useEffect(() => {
    if (!editor || value === emitted.current) return
    emitted.current = value
    editor.commands.setContent(toEditorHtml(value), { emitUpdate: false })
  }, [editor, value])

  useEffect(() => {
    if (editor && editor.isEditable !== editable) editor.setEditable(editable)
  }, [editor, editable])

  // Links re-check which notes exist when the notes change.
  const linksVersion = links?.version
  useEffect(() => {
    if (editor && linksVersion !== undefined) refreshWikiLinks(editor)
  }, [editor, linksVersion])

  // The box scrolls itself, so the menu has to follow that scroll, not the window's.
  const [box, setBox] = useState<HTMLDivElement | null>(null)

  return (
    <div
      ref={(el) => {
        setBox(el)
        boxRef?.(el)
      }}
      className={cn('cursor-text', className)}
      style={style}
      // A click in the empty space below the text lands at its end.
      onMouseDown={(e) => {
        if (e.target !== e.currentTarget || !editor) return
        e.preventDefault()
        editor.commands.focus('end')
      }}
    >
      {editor && box && editable && <FormatMenu editor={editor} scrollTarget={box} />}
      {editor && box && editable && <TableMenu editor={editor} scrollTarget={box} />}
      {editor && links && editable && <SlashMenu editor={editor} />}
      {editor && links && <WikiSuggest editor={editor} source={links} />}
      <EditorContent editor={editor} className={contentClassName} />
    </div>
  )
}

function FormatMenu({
  editor,
  scrollTarget
}: {
  editor: Editor
  scrollTarget: HTMLElement
}): JSX.Element {
  const active = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      paragraph: e.isActive('paragraph'),
      h1: e.isActive('heading', { level: 1 }),
      h2: e.isActive('heading', { level: 2 }),
      bold: e.isActive('bold'),
      italic: e.isActive('italic'),
      underline: e.isActive('underline'),
      strike: e.isActive('strike'),
      highlight: e.isActive('highlight'),
      bullet: e.isActive('bulletList'),
      ordered: e.isActive('orderedList'),
      tasks: e.isActive('taskList'),
      quote: e.isActive('blockquote')
    })
  })
  const chain = (): ReturnType<Editor['chain']> => editor.chain().focus()

  return (
    <BubbleMenu
      editor={editor}
      options={{
        placement: 'top',
        offset: 8,
        flip: true,
        shift: { padding: 8 },
        strategy: 'fixed',
        scrollTarget
      }}
      className="z-[70] flex items-center gap-0.5 rounded-xl border border-border bg-surface-elevated p-1 shadow-elevated"
    >
      <MenuButton
        label="Texto normal"
        on={active.paragraph}
        onClick={() => chain().setParagraph().run()}
      >
        <Pilcrow />
      </MenuButton>
      <MenuButton
        label="Título"
        on={active.h1}
        onClick={() => chain().toggleHeading({ level: 1 }).run()}
      >
        <Heading1 />
      </MenuButton>
      <MenuButton
        label="Subtítulo"
        on={active.h2}
        onClick={() => chain().toggleHeading({ level: 2 }).run()}
      >
        <Heading2 />
      </MenuButton>
      <Divider />
      <MenuButton
        label="Negrito (Ctrl+B)"
        on={active.bold}
        onClick={() => chain().toggleBold().run()}
      >
        <Bold />
      </MenuButton>
      <MenuButton
        label="Itálico (Ctrl+I)"
        on={active.italic}
        onClick={() => chain().toggleItalic().run()}
      >
        <Italic />
      </MenuButton>
      <MenuButton
        label="Sublinhado (Ctrl+U)"
        on={active.underline}
        onClick={() => chain().toggleUnderline().run()}
      >
        <Underline />
      </MenuButton>
      <MenuButton label="Riscado" on={active.strike} onClick={() => chain().toggleStrike().run()}>
        <Strikethrough />
      </MenuButton>
      <MenuButton
        label="Marca-texto"
        on={active.highlight}
        onClick={() => chain().toggleHighlight().run()}
      >
        <Highlighter />
      </MenuButton>
      <Divider />
      <MenuButton label="Lista" on={active.bullet} onClick={() => chain().toggleBulletList().run()}>
        <List />
      </MenuButton>
      <MenuButton
        label="Lista numerada"
        on={active.ordered}
        onClick={() => chain().toggleOrderedList().run()}
      >
        <ListOrdered />
      </MenuButton>
      <MenuButton
        label="Checklist"
        on={active.tasks}
        onClick={() => chain().toggleTaskList().run()}
      >
        <ListChecks />
      </MenuButton>
      <MenuButton
        label="Citação"
        on={active.quote}
        onClick={() => chain().toggleBlockquote().run()}
      >
        <Quote />
      </MenuButton>
      <Divider />
      <MenuButton
        label="Limpar formatação"
        on={false}
        onClick={() => chain().unsetAllMarks().clearNodes().run()}
      >
        <RemoveFormatting />
      </MenuButton>
    </BubbleMenu>
  )
}

/** Rows and columns, in a small bar over the table the caret is in. */
function TableMenu({
  editor,
  scrollTarget
}: {
  editor: Editor
  scrollTarget: HTMLElement
}): JSX.Element {
  const chain = (): ReturnType<Editor['chain']> => editor.chain().focus()
  return (
    <BubbleMenu
      editor={editor}
      pluginKey="tableMenu"
      shouldShow={({ editor: e, state }) => e.isActive('table') && state.selection.empty}
      getReferencedVirtualElement={() => {
        const { node } = editor.view.domAtPos(editor.state.selection.from)
        const el = node instanceof Element ? node : node.parentElement
        const table = el?.closest('table')
        return table ? { getBoundingClientRect: () => table.getBoundingClientRect() } : null
      }}
      options={{ placement: 'top-end', offset: 6, strategy: 'fixed', scrollTarget }}
      className="z-[60] flex items-center gap-0.5 rounded-lg border border-border bg-surface-elevated p-0.5 shadow-elevated"
    >
      <MenuButton label="Linha abaixo" on={false} onClick={() => chain().addRowAfter().run()}>
        <BetweenHorizontalStart />
      </MenuButton>
      <MenuButton
        label="Coluna à direita"
        on={false}
        onClick={() => chain().addColumnAfter().run()}
      >
        <BetweenVerticalStart />
      </MenuButton>
      <Divider />
      <MenuButton label="Tirar esta linha" on={false} onClick={() => chain().deleteRow().run()}>
        <Rows2 />
      </MenuButton>
      <MenuButton label="Tirar esta coluna" on={false} onClick={() => chain().deleteColumn().run()}>
        <Columns2 />
      </MenuButton>
      <Divider />
      <MenuButton label="Excluir a tabela" on={false} onClick={() => chain().deleteTable().run()}>
        <Trash2 />
      </MenuButton>
    </BubbleMenu>
  )
}

function MenuButton({
  label,
  on,
  onClick,
  children
}: {
  label: string
  on: boolean
  onClick: () => void
  children: React.ReactNode
}): JSX.Element {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={on}
      // Keep the selection: a mousedown on the button would otherwise blur it.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn(
        'no-drag flex h-7 w-7 items-center justify-center rounded-lg transition-colors [&_svg]:h-3.5 [&_svg]:w-3.5',
        on
          ? 'bg-primary/20 text-primary'
          : 'text-muted-foreground hover:bg-surface-hover hover:text-foreground'
      )}
    >
      {children}
    </button>
  )
}

function Divider(): JSX.Element {
  return <span className="mx-0.5 h-4 w-px bg-border" />
}
