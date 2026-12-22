import type { Board, BrainNote } from '@shared/types'

/*
  Built as the editor writes it, with nothing between the tags: the editor
  keeps every space it is given, so indentation here would show on the page.
*/
const esc = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const h = (s: string): string => `<h2>${esc(s)}</h2>`
const p = (s = ''): string => `<p>${esc(s)}</p>`
const quote = (s: string): string => `<blockquote>${p(s)}</blockquote>`
const list = (items: string[]): string =>
  `<ul>${items.map((i) => `<li>${p(i)}</li>`).join('')}</ul>`
const tasks = (items: string[]): string =>
  `<ul data-type="taskList">${items
    .map((i) => `<li data-type="taskItem" data-checked="false">${p(i)}</li>`)
    .join('')}</ul>`
const table = (head: string[], rows: string[][]): string =>
  `<table><tbody><tr>${head.map((c) => `<th>${p(c)}</th>`).join('')}</tr>${rows
    .map((r) => `<tr>${r.map((c) => `<td>${p(c)}</td>`).join('')}</tr>`)
    .join('')}</tbody></table>`

export interface PageTemplate {
  id: string
  name: string
  description: string
  icon: string
  build: (board: Board, steps: string[]) => Pick<BrainNote, 'title' | 'body' | 'icon'>
}

export const PAGE_TEMPLATES: PageTemplate[] = [
  {
    id: 'flow',
    name: 'Fluxo de postagem',
    description: 'O passo a passo do canal, etapa por etapa do quadro',
    icon: '🚀',
    build: (board) => ({
      title: `Fluxo de postagem — ${board.name}`,
      icon: '🚀',
      // The channel's own stages, so the page starts out about this channel.
      body: [
        quote('Como um vídeo sai do zero até o ar neste canal.'),
        ...[...board.columns]
          .sort((a, b) => a.order - b.order)
          .filter((c) => !c.cancelled)
          .flatMap((c) => [h(c.name), tasks(['', ''])]),
        h('Horários de postagem'),
        table(
          ['Plataforma', 'Dias', 'Horário'],
          ['YouTube', 'TikTok', 'Instagram', 'Facebook'].map((n) => [n, '', ''])
        )
      ].join('')
    })
  },
  {
    id: 'checklist',
    name: 'Checklist de publicação',
    description: 'O que conferir antes de postar',
    icon: '✅',
    build: (_board, steps) => ({
      title: 'Checklist de publicação',
      icon: '✅',
      body: [
        h('Antes de postar'),
        tasks([
          ...steps,
          'Título e gancho revisados',
          'Descrição e hashtags prontas',
          'Capa escolhida',
          'Legenda conferida'
        ]),
        h('Depois de postar'),
        tasks(['Link no card', 'Primeiros comentários respondidos'])
      ].join('')
    })
  },
  {
    id: 'guide',
    name: 'Guia do canal',
    description: 'Tom, formato, público e o que não fazer',
    icon: '📌',
    build: (board) => ({
      title: `Guia do canal — ${board.name}`,
      icon: '📌',
      body: [
        h('Sobre o canal'),
        p(),
        h('Público'),
        p(),
        h('Formato'),
        list(['Duração: ', 'Gancho: ', 'Final: ']),
        h('Estilo'),
        list(['Voz: ', 'Legenda: ', 'Trilha: ']),
        h('Não fazer'),
        list([''])
      ].join('')
    })
  },
  {
    id: 'ideas',
    name: 'Banco de ideias',
    description: 'Tabela de ideias com gancho e prioridade',
    icon: '💡',
    build: () => ({
      title: 'Banco de ideias',
      icon: '💡',
      body: table(
        ['Ideia', 'Gancho', 'Prioridade'],
        [
          ['', '', ''],
          ['', '', ''],
          ['', '', '']
        ]
      )
    })
  },
  {
    id: 'research',
    name: 'Pesquisa',
    description: 'Pergunta, achados e fontes de uma pauta',
    icon: '🔍',
    build: () => ({
      title: '',
      icon: '🔍',
      body: [h('Pergunta'), p(), h('O que achei'), list(['']), h('Fontes'), list([''])].join('')
    })
  }
]

/** A page starting from what a template gives, or empty. */
export const pageFrom = (
  template: PageTemplate | undefined,
  board: Board,
  steps: string[]
): Partial<BrainNote> => ({ ...template?.build(board, steps), boardId: board.id })
