'use client'

import { Check } from 'lucide-react'

import { cn } from '@/lib/utils'

export type WizardStage = 1 | 2 | 3 | 'review'

const STAGES: { step: 1 | 2 | 3; label: string; shortLabel: string }[] = [
  { step: 1, label: 'The basics', shortLabel: 'Basics' },
  { step: 2, label: 'Build your route', shortLabel: 'Route' },
  { step: 3, label: 'Invite your people', shortLabel: 'People' },
]

export function StepProgress({
  stage,
  maxReached,
  onSelectStep,
}: {
  stage: WizardStage
  maxReached: number
  onSelectStep: (step: 1 | 2 | 3) => void
}) {
  const numericStage = stage === 'review' ? 4 : stage

  return (
    <nav aria-label="Trip creation progress" className="w-full">
      <ol className="grid grid-cols-3 gap-2 sm:gap-4">
        {STAGES.map((item) => {
          const isCurrent = stage === item.step
          const isDone = numericStage > item.step
          const canJump = item.step <= maxReached && !isCurrent

          return (
            <li key={item.step} className="min-w-0">
              <button
                type="button"
                disabled={!canJump}
                onClick={() => canJump && onSelectStep(item.step)}
                aria-current={isCurrent ? 'step' : undefined}
                className={cn(
                  'group flex w-full flex-col gap-2 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/40 disabled:cursor-default',
                  canJump && 'cursor-pointer',
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'h-1.5 w-full rounded-full transition-colors',
                    isCurrent
                      ? 'bg-primary'
                      : isDone
                        ? 'bg-coral'
                        : 'bg-border',
                  )}
                />
                <span className="flex items-center gap-2">
                  <span
                    className={cn(
                      'flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold transition-colors',
                      isCurrent
                        ? 'bg-primary text-primary-foreground'
                        : isDone
                          ? 'bg-secondary text-primary'
                          : 'bg-muted text-muted-foreground',
                    )}
                  >
                    {isDone ? <Check className="size-3" aria-hidden="true" /> : item.step}
                  </span>
                  <span
                    className={cn(
                      'truncate text-xs font-medium sm:text-sm',
                      isCurrent
                        ? 'text-primary'
                        : isDone
                          ? 'text-foreground group-hover:text-primary'
                          : 'text-muted-foreground',
                    )}
                  >
                    <span className="sm:hidden">{item.shortLabel}</span>
                    <span className="hidden sm:inline">{item.label}</span>
                  </span>
                </span>
              </button>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
