import { PHASE_LABELS } from '@/lib/dashboard/trips'
import type { TripPhase } from '@/lib/types/dashboard'
import { cn } from '@/lib/utils'

const TONES: Record<TripPhase, string> = {
  'in-progress': 'bg-coral text-forest',
  upcoming: 'bg-secondary text-secondary-foreground',
  planning: 'bg-card text-primary ring-1 ring-primary/20',
  completed: 'bg-muted text-muted-foreground',
}

export function TripStatusBadge({ phase, className }: { phase: TripPhase; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex h-6 w-fit items-center rounded-full px-2.5 text-xs font-semibold',
        TONES[phase],
        className,
      )}
    >
      {PHASE_LABELS[phase]}
    </span>
  )
}
