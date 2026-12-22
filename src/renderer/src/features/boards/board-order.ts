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
