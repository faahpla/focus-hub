import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { BookOpen, Check, Search, StickyNote } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useAppStore } from '@/stores/app-store'
import { useSyncStore } from '@/stores/sync-store'
import { useNavigatorStore } from '@/stores/navigator-store'
import { personOf } from '@/features/sharing/people'
import { PersonChip } from '@/features/sharing/person-badge'
import {
  deliveries,
  dueLabel,
  isLate,
  nextStep,
  pickNext,
  type Delivery
} from '@/features/boards/card-flow'
import { ScriptReader } from '@/features/boards/script-reader'
import { toPlainText } from '@/lib/rich-text'
import { cn } from '@/lib/utils'
import type { BoardCard } from '@shared/types'

/** The delivery the home screen leads with — the most urgent open one. */
export function useNextDelivery(): Delivery | undefined {
  const cards = useAppStore((s) => s.cards)
  const boards = useAppStore((s) => s.boards)
  const me = useSyncStore((s) => s.status.userId)
  return useMemo(() => pickNext(deliveries(cards, boards), me), [cards, boards, me])
}

/**
 * The top of the home screen: the next delivery, with its steps and what can
 * be done about it right there — tick the next step, read the script.
 */
export function NextDelivery({ next }: { next?: Delivery }): JSX.Element {
  const me = useSyncStore((s) => s.status.userId)
  return next ? <DeliveryHero delivery={next} me={me ?? undefined} /> : <NothingDue />
}

function DeliveryHero({ delivery, me }: { delivery: Delivery; me?: string }): JSX.Element {
  const { card, board } = delivery
  const openCard = useNavigatorStore((s) => s.openCard)
  const saveCard = useAppStore((s) => s.saveCard)
  const [reading, setReading] = useState(false)
  const steps = card.checklist ?? []
  const step = nextStep(card)
  const assignee = personOf(board, card.assigneeId, me)
  const late = isLate(card)
  const hasScript = toPlainText(card.notes ?? '').trim().length > 0

  const tickStep = (): void => {
    if (!step) return
    void saveCard({
      ...card,
      checklist: steps.map((s) => (s.id === step.id ? { ...s, done: true } : s))
    })
  }

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      className={cn(
        'relative overflow-hidden rounded-2xl border p-5',
        late ? 'border-destructive/40 bg-destructive/[0.06]' : 'border-primary/30 bg-primary/[0.06]'
      )}
    >
      <span
        className="absolute inset-y-0 left-0 w-1"
        style={{ background: `hsl(${board.color})` }}
      />
      <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium">
        <span className={cn('uppercase tracking-wide', late ? 'text-destructive' : 'text-primary')}>
          Próxima entrega
        </span>
        <span className="text-muted-foreground">· {board.name} ·</span>
        <span className={cn('tabular', late ? 'text-destructive' : 'text-muted-foreground')}>
          {dueLabel(card)}
        </span>
        {assignee && <PersonChip person={assignee} />}
      </div>

      <button
        onClick={() => openCard(card.id)}
        className="no-drag mt-1.5 block max-w-full truncate text-left text-xl font-semibold tracking-tight transition-colors hover:text-primary"
        title="Abrir o card"
      >
        {card.title}
      </button>

      {steps.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {steps.map((s) => {
            const current = s.id === step?.id
            return (
              <span
                key={s.id}
                className={cn(
                  'flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px]',
                  s.done && 'border-success/30 bg-success/10 text-success',
                  current && 'border-primary/50 bg-primary/15 font-semibold text-primary',
                  !s.done && !current && 'border-border/70 text-muted-foreground'
                )}
              >
                {s.done && <Check className="h-3 w-3" />}
                {s.label}
              </span>
            )
          })}
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button variant="primary" onClick={() => openCard(card.id)}>
          Abrir card
        </Button>
        {step && (
          <Button variant="secondary" onClick={tickStep}>
            <Check className="h-4 w-4" /> Concluir {step.label}
          </Button>
        )}
        {hasScript && (
          <Button variant="secondary" onClick={() => setReading(true)}>
            <BookOpen className="h-4 w-4" /> Ler roteiro
          </Button>
        )}
      </div>

      {reading && <CardReader card={card} onClose={() => setReading(false)} />}
    </motion.div>
  )
}

/** The script of a card in the reader, saved straight to the card. */
function CardReader({ card, onClose }: { card: BoardCard; onClose: () => void }): JSX.Element {
  const saveCard = useAppStore((s) => s.saveCard)
  return (
    <ScriptReader
      rich
      title={card.title}
      value={card.notes ?? ''}
      onCommit={(notes) => {
        // The freshest card, so this write never undoes another field.
        const fresh = useAppStore.getState().cards.find((c) => c.id === card.id)
        if (fresh) void saveCard({ ...fresh, notes })
      }}
      onClose={onClose}
    />
  )
}

function NothingDue(): JSX.Element {
  const navigate = useNavigate()
  const setSearchOpen = useNavigatorStore((s) => s.setSearchOpen)
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-dashed border-border/80 p-5">
      <div>
        <p className="text-sm font-medium">Nenhuma entrega marcada para os próximos 7 dias.</p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Dê uma data a um card e ele aparece aqui, com a próxima etapa.
        </p>
      </div>
      <div className="flex gap-2">
        <Button variant="secondary" onClick={() => setSearchOpen(true)}>
          <Search className="h-4 w-4" /> Buscar card
        </Button>
        <Button variant="primary" onClick={() => navigate('/notas')}>
          <StickyNote className="h-4 w-4" /> Abrir notas
        </Button>
      </div>
    </div>
  )
}
