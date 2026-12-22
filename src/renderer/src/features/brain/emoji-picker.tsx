import { SmilePlus } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'

const EMOJIS = [
  '📌',
  '📋',
  '✅',
  '🗓️',
  '🎬',
  '🎙️',
  '✂️',
  '🎨',
  '🚀',
  '📈',
  '💡',
  '🔥',
  '⭐',
  '🎯',
  '🧠',
  '📚',
  '🔍',
  '🧪',
  '🗡️',
  '⚔️',
  '👁️',
  '🌙',
  '🌸',
  '👹',
  '💰',
  '🤝',
  '⚙️',
  '🔗',
  '📝',
  '📣',
  '🎵',
  '❤️'
]

/** The emoji before a page's title. The empty state only shows on hover. */
export function EmojiPicker({
  value,
  onChange
}: {
  value?: string
  onChange: (value?: string) => void
}): JSX.Element {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          title={value ? 'Trocar o ícone' : 'Pôr um ícone'}
          className={cn(
            'no-drag flex shrink-0 items-center rounded-lg transition-colors hover:bg-surface-hover data-[state=open]:opacity-100',
            value
              ? 'h-10 w-10 justify-center text-3xl'
              : 'h-6 gap-1 px-1.5 text-[11px] text-muted-foreground opacity-0 group-hover/header:opacity-100'
          )}
        >
          {value ?? (
            <>
              <SmilePlus className="h-3.5 w-3.5" /> Ícone
            </>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-[17.5rem]">
        <div className="grid grid-cols-8 gap-0.5">
          {EMOJIS.map((emoji) => (
            <DropdownMenuItem
              key={emoji}
              onSelect={() => onChange(emoji)}
              className="flex h-8 w-8 items-center justify-center p-0 text-lg"
            >
              {emoji}
            </DropdownMenuItem>
          ))}
        </div>
        {value && (
          <DropdownMenuItem onSelect={() => onChange(undefined)} className="mt-1 text-xs">
            Tirar o ícone
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
