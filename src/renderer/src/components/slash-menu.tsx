import type { Editor } from '@tiptap/react'
import {
  Code2,
  Heading1,
  Heading2,
  Heading3,
  Link2,
  List,
  ListChecks,
  ListOrdered,
  Minus,
  Pilcrow,
  Quote,
  Table2,
  type LucideIcon
} from 'lucide-react'
import { searchable } from '@/features/boards/card-flow'
import { CaretMenuBox, CaretMenuRow, useCaretMenu, type CaretQuery } from './caret-menu'

type Chain = ReturnType<Editor['chain']>

interface Block {
  label: string
  hint: string
  /** Other words it answers to. */
  words: string
  icon: LucideIcon
  run: (chain: Chain) => Chain
}

const BLOCKS: Block[] = [
  {
    label: 'Checklist',
    hint: '[ ]',
    words: 'tarefa caixa marcar todo etapas',
    icon: ListChecks,
    run: (c) => c.toggleTaskList()
  },
  {
    label: 'Título',
    hint: '#',
    words: 'h1 heading grande',
    icon: Heading1,
    run: (c) => c.setHeading({ level: 1 })
  },
  {
    label: 'Subtítulo',
    hint: '##',
    words: 'h2 heading medio',
    icon: Heading2,
    run: (c) => c.setHeading({ level: 2 })
  },
  {
    label: 'Título pequeno',
    hint: '###',
    words: 'h3 heading',
    icon: Heading3,
    run: (c) => c.setHeading({ level: 3 })
  },
  {
    label: 'Lista',
    hint: '-',
    words: 'marcadores bullet pontos',
    icon: List,
    run: (c) => c.toggleBulletList()
  },
  {
    label: 'Lista numerada',
    hint: '1.',
    words: 'ordenada numeros passos',
    icon: ListOrdered,
    run: (c) => c.toggleOrderedList()
  },
  {
    label: 'Tabela',
    hint: '3 × 3',
    words: 'table grade colunas linhas',
    icon: Table2,
    run: (c) => c.insertTable({ rows: 3, cols: 3, withHeaderRow: true })
  },
  {
    label: 'Citação',
    hint: '>',
    words: 'quote destaque aviso',
    icon: Quote,
    run: (c) => c.toggleBlockquote()
  },
  {
    label: 'Divisória',
    hint: '---',
    words: 'linha separador hr',
    icon: Minus,
    run: (c) => c.setHorizontalRule()
  },
  {
    label: 'Código',
    hint: '```',
    words: 'code prompt bloco',
    icon: Code2,
    run: (c) => c.toggleCodeBlock()
  },
  {
    label: 'Ligar a uma nota ou card',
    hint: '[[',
    words: 'link pagina referencia',
    icon: Link2,
    run: (c) => c.insertContent('[[')
  },
  {
    label: 'Texto normal',
    hint: '',
    words: 'paragrafo',
    icon: Pilcrow,
    run: (c) => c.setParagraph()
  }
]

/**
 * `/` at the start of a line or after a space. Anything with a space in it is
 * a sentence, not a command, so the menu leaves on its own.
 */
function pendingSlash(editor: Editor): CaretQuery | null {
  const { selection } = editor.state
  if (!selection.empty || editor.isActive('codeBlock')) return null
  const $at = selection.$from
  const before = $at.parent.textBetween(0, $at.parentOffset, undefined, '￼')
  const match = /(?:^|\s)\/([^\s/]*)$/.exec(before)
  if (!match) return null
  return { from: selection.from - match[1].length - 1, to: selection.from, query: match[1] }
}

/** Notion's `/`: the blocks a page can hold, without leaving the keyboard. */
export function SlashMenu({ editor }: { editor: Editor }): JSX.Element | null {
  const menu = useCaretMenu<Block>(
    editor,
    pendingSlash,
    (query) => {
      const q = searchable(query)
      return BLOCKS.filter((b) => searchable(`${b.label} ${b.words}`).includes(q))
    },
    (block, at) => block.run(editor.chain().focus().deleteRange({ from: at.from, to: at.to })).run()
  )
  if (!menu.open) return null

  return (
    <CaretMenuBox style={menu.style}>
      {menu.options.map((block, i) => (
        <CaretMenuRow
          key={block.label}
          active={i === menu.active}
          onHover={() => menu.setActive(i)}
          onPick={() => menu.choose(block)}
        >
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border/70 bg-surface">
            <block.icon className="h-3.5 w-3.5" />
          </span>
          <span className="min-w-0 flex-1 truncate text-sm">{block.label}</span>
          <span className="shrink-0 font-mono text-[10px] text-muted-foreground/70">
            {block.hint}
          </span>
        </CaretMenuRow>
      ))}
    </CaretMenuBox>
  )
}
