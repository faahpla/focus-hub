import { FileText } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useAppStore } from '@/stores/app-store'
import { useCreateNote, useOpenNote } from '@/features/brain/note-actions'
import type { Board } from '@shared/types'
import { PAGE_TEMPLATES, pageFrom, type PageTemplate } from './page-templates'

/** Create a page in a space, blank or from a template, and open it. */
export function useNewPage(board: Board): (template?: PageTemplate) => void {
  const steps = useAppStore((s) => s.settings.cardStepPresets)
  const createNote = useCreateNote()
  const openNote = useOpenNote()
  return (template) => openNote(createNote(pageFrom(template, board, steps)))
}

export function NewPageMenu({
  board,
  children
}: {
  board: Board
  children: React.ReactNode
}): JSX.Element {
  const newPage = useNewPage(board)
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-72">
        <DropdownMenuItem onSelect={() => newPage()}>
          <span className="flex items-center gap-2.5">
            <FileText className="h-4 w-4 text-muted-foreground" /> Página em branco
          </span>
        </DropdownMenuItem>
        <DropdownMenuLabel>Modelos</DropdownMenuLabel>
        {PAGE_TEMPLATES.map((t) => (
          <DropdownMenuItem key={t.id} onSelect={() => newPage(t)}>
            <span className="flex items-center gap-2.5">
              <span className="w-4 text-center">{t.icon}</span>
              <span className="min-w-0">
                <span className="block truncate">{t.name}</span>
                <span className="block truncate text-[11px] text-muted-foreground">
                  {t.description}
                </span>
              </span>
            </span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
