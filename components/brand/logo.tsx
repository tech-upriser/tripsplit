import { cn } from '@/lib/utils'

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      aria-hidden="true"
      className={cn('size-8 shrink-0', className)}
    >
      <rect width="32" height="32" rx="10" className="fill-primary" />
      <path
        d="M9 22.5c0-5 4-5.5 7-6.5s7-1.5 7-6.5"
        fill="none"
        strokeWidth="2"
        strokeLinecap="round"
        strokeDasharray="0.1 4"
        className="stroke-ivory"
      />
      <circle cx="9" cy="22.5" r="3" className="fill-ivory" />
      <circle cx="23" cy="9.5" r="3" className="fill-coral" />
    </svg>
  )
}

export function Logo({
  className,
  tone = 'default',
}: {
  className?: string
  tone?: 'default' | 'inverse'
}) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark />
      <span
        className={cn(
          'font-serif text-xl font-semibold tracking-tight',
          tone === 'inverse' ? 'text-ivory' : 'text-primary',
        )}
      >
        TripSplit
      </span>
    </span>
  )
}
