import { useState } from 'react'
import { PenLine } from 'lucide-react'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/input'
import { useAppStore } from '@/stores/app-store'
import { useNavigatorStore } from '@/stores/navigator-store'
import { useToastStore } from '@/stores/toast-store'
import { useOpenNote } from '@/features/brain/note-actions'
import { noteFromText } from '@shared/brain'

/** Save a thought into the notes' inbox, with the way to it on screen. */
export function useCapture(): (text: string) => void {
  const saveBrainNotes = useAppStore((s) => s.saveBrainNotes)
  const push = useToastStore((s) => s.push)
  const openNote = useOpenNote()
  return (text) => {
    const note = noteFromText(text, new Date().toISOString())
    void saveBrainNotes([note])
    push({
      title: 'Anotado na caixa de entrada',
      hint: 'Clique para abrir',
      onClick: () => openNote(note),
      variant: 'success',
      duration: 4000
    })
  }
}

export function QuickCaptureDialog(): JSX.Element {
  const open = useNavigatorStore((s) => s.captureOpen)
  const setOpen = useNavigatorStore((s) => s.setCaptureOpen)
  // Kept when closed by accident; cleared only once saved.
  const [value, setValue] = useState('')
  const capture = useCapture()

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent hideClose aria-describedby={undefined} className="max-w-xl p-4">
        <DialogTitle className="mb-2 flex items-center gap-2 text-xs font-medium text-muted-foreground">
          <PenLine className="h-3.5 w-3.5 text-primary" />
          Anotação rápida · Enter salva · Shift+Enter quebra a linha
        </DialogTitle>
        <Textarea
          autoFocus
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || e.shiftKey) return
            e.preventDefault()
            if (!value.trim()) return
            capture(value.trim())
            setValue('')
            setOpen(false)
          }}
          placeholder="O que passou pela sua cabeça?"
          className="min-h-[96px] border-0 bg-transparent text-base focus-visible:ring-0"
        />
      </DialogContent>
    </Dialog>
  )
}
