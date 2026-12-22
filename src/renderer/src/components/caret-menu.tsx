import { useEffect, useRef, useState } from 'react'
import type { Editor } from '@tiptap/react'
import { cn } from '@/lib/utils'

/** What is being typed right before the caret, and where on screen it is. */
export interface CaretQuery {
  /** The stretch of the document the pick replaces. */
  from: number
  to: number
  query: string
}

interface Placed extends CaretQuery {
  left: number
  top: number
  bottom: number
}

export interface CaretMenu<T> {
  open: boolean
  options: T[]
  active: number
  setActive: (i: number) => void
  choose: (option: T) => void
  style: React.CSSProperties
}

const MENU_HEIGHT = 320

/**
 * A list under the caret while something is being typed — `[[` for links, `/`
 * for blocks. Arrows move, Enter or Tab picks, Escape closes it until the
 * caret leaves that spot.
 */
export function useCaretMenu<T>(
  editor: Editor,
  detect: (editor: Editor) => CaretQuery | null,
  optionsFor: (query: string) => T[],
  onPick: (option: T, at: CaretQuery) => void
): CaretMenu<T> {
  const [placed, setPlaced] = useState<Placed | null>(null)
  const [active, setActive] = useState(0)
  const dismissed = useRef<number | null>(null)
  const detectRef = useRef(detect)
  detectRef.current = detect

  useEffect(() => {
    const update = (): void => {
      const next = detectRef.current(editor)
      if (next && dismissed.current === next.from) return setPlaced(null)
      dismissed.current = null
      if (!next) return setPlaced(null)
      const at = editor.view.coordsAtPos(editor.state.selection.from)
      setPlaced({ ...next, left: at.left, top: at.top, bottom: at.bottom })
    }
    const close = (): void => setPlaced(null)
    editor.on('selectionUpdate', update)
    editor.on('update', update)
    editor.on('blur', close)
    return () => {
      editor.off('selectionUpdate', update)
      editor.off('update', update)
      editor.off('blur', close)
    }
  }, [editor])

  const options = placed ? optionsFor(placed.query) : []
  useEffect(() => setActive(0), [placed?.query])

  const choose = (option: T): void => {
    if (!placed) return
    onPick(option, placed)
    setPlaced(null)
  }

  // Keys go to the list before the editor sees them. The listener is set up
  // once, so it reads everything through this ref.
  const state = useRef({ options, active, placed, choose })
  state.current = { options, active, placed, choose }
  useEffect(() => {
    const dom = editor.view.dom
    const onKey = (e: KeyboardEvent): void => {
      const { options: opts, active: at, placed: p, choose: pick } = state.current
      if (!p || opts.length === 0) return
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        setActive((i) => (i + (e.key === 'ArrowDown' ? 1 : opts.length - 1)) % opts.length)
      } else if (e.key === 'Enter' || e.key === 'Tab') {
        pick(opts[Math.min(at, opts.length - 1)])
      } else if (e.key === 'Escape') {
        dismissed.current = p.from
        setPlaced(null)
      } else {
        return
      }
      e.preventDefault()
      e.stopPropagation()
    }
    dom.addEventListener('keydown', onKey, true)
    return () => dom.removeEventListener('keydown', onKey, true)
  }, [editor])

  // Above the line when there is no room under it.
  const above =
    !!placed && window.innerHeight - placed.bottom < MENU_HEIGHT && placed.top > MENU_HEIGHT
  return {
    open: !!placed && options.length > 0,
    options,
    active,
    setActive,
    choose,
    style: placed
      ? {
          left: Math.min(placed.left, window.innerWidth - 304),
          ...(above ? { bottom: window.innerHeight - placed.top + 6 } : { top: placed.bottom + 6 })
        }
      : {}
  }
}

export function CaretMenuBox({
  style,
  children
}: {
  style: React.CSSProperties
  children: React.ReactNode
}): JSX.Element {
  return (
    <div
      className="fixed z-[80] max-h-80 w-72 overflow-y-auto rounded-xl border border-border bg-surface-elevated p-1 shadow-elevated scrollbar-thin"
      style={style}
      // Keep the editor's focus and caret while choosing with the mouse.
      onMouseDown={(e) => e.preventDefault()}
    >
      {children}
    </div>
  )
}

export function CaretMenuRow({
  active,
  onHover,
  onPick,
  children
}: {
  active: boolean
  onHover: () => void
  onPick: () => void
  children: React.ReactNode
}): JSX.Element {
  const ref = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (active) ref.current?.scrollIntoView({ block: 'nearest' })
  }, [active])
  return (
    <button
      ref={ref}
      type="button"
      onMouseMove={onHover}
      onClick={onPick}
      className={cn(
        'no-drag flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-xs',
        active ? 'bg-surface-hover text-foreground' : 'text-muted-foreground'
      )}
    >
      {children}
    </button>
  )
}
