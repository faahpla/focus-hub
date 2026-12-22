import { cn } from '@/lib/utils'

export const APP_NAME = 'Shikai'

/**
 * The mark: an S made of two blades, the cut running between them. Drawn in
 * the accent colour, so it follows the theme.
 */
export function BrandMark({ className }: { className?: string }): JSX.Element {
  return (
    <svg viewBox="0 0 64 64" className={cn('h-5 w-5 text-primary', className)} aria-hidden>
      <path fill="currentColor" d="M56 6 H27 C15 6 8 13 8 24 V37 L56 6 Z" />
      <path fill="currentColor" d="M8 58 H37 C49 58 56 51 56 40 V27 L8 58 Z" />
    </svg>
  )
}
