import { FileText } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { BrainNote } from '@shared/types'

/** A note's emoji, or the plain page when it has none. */
export function NoteIcon({
  note,
  className
}: {
  note: Pick<BrainNote, 'icon'>
  className?: string
}): JSX.Element {
  return note.icon ? (
    <span
      className={cn(
        'flex h-4 w-4 shrink-0 items-center justify-center text-sm leading-none',
        className
      )}
    >
      {note.icon}
    </span>
  ) : (
    <FileText className={cn('h-4 w-4 shrink-0 text-muted-foreground', className)} />
  )
}
