import type { Board } from '@shared/types'

/**
 * Boards in the order the user chose; boards not placed yet (new, or just
 * shared with them) follow in their own order.
 */
export function orderBoards<T extends Board>(boards: T[], order: string[] | undefined): T[] {
  const rank = new Map((order ?? []).map((id, i) => [id, i]))
  return [...boards].sort((a, b) => {
    const ra = rank.get(a.id)
    const rb = rank.get(b.id)
    if (ra !== undefined && rb !== undefined) return ra - rb
    if (ra !== undefined) return -1
    if (rb !== undefined) return 1
    return a.order - b.order
  })
}

/** The ids after moving one board up (-1) or down (+1) in the shown list. */
export function moveBoard(shown: Board[], id: string, step: -1 | 1): string[] {
  const ids = shown.map((b) => b.id)
  const from = ids.indexOf(id)
  const to = from + step
  if (from < 0 || to < 0 || to >= ids.length) return ids
  ;[ids[from], ids[to]] = [ids[to], ids[from]]
  return ids
}
