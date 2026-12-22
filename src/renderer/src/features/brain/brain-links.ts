import type { BoardCard, BrainNote } from '@shared/types'
import { toPlainText } from '@/lib/rich-text'
import { searchable } from '@/features/boards/card-flow'

/**
 * How notes point at each other: `[[Título]]` written in the body. The links
 * are read from the text every time instead of being stored, so editing a
 * note can never leave a stale list of links behind it.
 */

export const LINK_PATTERN = /\[\[([^[\]\n]+?)\]\]/g

/** The key two titles are compared by: case and accents don't matter. */
export const titleKey = (title: string): string => searchable(title.trim())

/** The titles a body links to, in order, each once. */
export function linksIn(body: string): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const match of toPlainText(body).matchAll(LINK_PATTERN)) {
    const title = match[1].trim()
    const key = titleKey(title)
    if (title && !seen.has(key)) {
      seen.add(key)
      out.push(title)
    }
  }
  return out
}

/**
 * Notes — or cards — by their title key, for resolving links. A link looks
 * among the notes first; when a note became a card, its links find the card.
 */
export function byTitleKey<T extends BrainNote | BoardCard>(items: T[]): Map<string, T> {
  const map = new Map<string, T>()
  for (const item of items) {
    const key = titleKey(item.title)
    if (key && !map.has(key)) map.set(key, item)
  }
  return map
}

/** The notes that link to this one. */
export function backlinksOf(note: BrainNote, notes: BrainNote[]): BrainNote[] {
  const key = titleKey(note.title)
  if (!key) return []
  return notes.filter((n) => n.id !== note.id && linksIn(n.body).some((t) => titleKey(t) === key))
}

const escapeRegExp = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const escapeHtml = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/**
 * A body with every `[[from]]` turned into `[[to]]`, for when a note is
 * renamed — so the links pointing at it keep pointing at it. Matches the
 * title however it was cased, and as it reads inside the editor's HTML.
 */
export function renameLinks(body: string, from: string, to: string): string {
  let out = body
  for (const [a, b] of [
    [from, to],
    [escapeHtml(from), escapeHtml(to)]
  ]) {
    out = out.replace(new RegExp(`\\[\\[\\s*${escapeRegExp(a)}\\s*\\]\\]`, 'gi'), `[[${b}]]`)
  }
  return out
}

/** The first words of a note, for the list. */
export function snippetOf(body: string, length = 140): string {
  const text = toPlainText(body).replace(/\s+/g, ' ').trim()
  return text.length > length ? `${text.slice(0, length).trimEnd()}…` : text
}

/** Whether a note matches a search: every word, in the title or the text. */
export function noteMatches(note: BrainNote, query: string): boolean {
  const terms = searchable(query).split(/\s+/).filter(Boolean)
  if (terms.length === 0) return true
  const hay = searchable(`${note.title}\n${toPlainText(note.body)}`)
  return terms.every((t) => hay.includes(t))
}
