import { Fragment } from 'react'

import { cn } from '@/lib/utils'

/** Stops joined by the dotted travel path from the TripSplit mark. */
export function RouteLine({
  stops,
  tone = 'default',
  className,
}: {
  stops: string[]
  tone?: 'default' | 'inverse'
  className?: string
}) {
  const inverse = tone === 'inverse'
  return (
    <p
      aria-label={`Route: ${stops.join(' to ')}`}
      className={cn('flex flex-wrap items-center gap-x-2 gap-y-1', className)}
    >
      {stops.map((stop, index) => {
        const isEnd = index === 0 || index === stops.length - 1
        return (
          <Fragment key={`${stop}-${index}`}>
            {index > 0 && (
              <span
                aria-hidden="true"
                className={cn(
                  'h-0 w-4 border-t-2 border-dotted sm:w-6',
                  inverse ? 'border-ivory/50' : 'border-primary/30',
                )}
              />
            )}
            <span aria-hidden="true" className="flex items-center gap-1.5">
              <span
                className={cn(
                  'size-1.5 rounded-full',
                  index === stops.length - 1 ? 'bg-coral' : inverse ? 'bg-ivory' : 'bg-primary',
                )}
              />
              <span className={cn(isEnd && 'font-semibold')}>{stop}</span>
            </span>
          </Fragment>
        )
      })}
    </p>
  )
}
