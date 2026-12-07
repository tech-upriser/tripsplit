import Image from 'next/image'

import { cn } from '@/lib/utils'

export function LogoMark({ className }: { className?: string }) {
  return (
    <Image
      src="/icon.svg"
      alt=""
      aria-hidden="true"
      width={160}
      height={160}
      className={cn('size-8 shrink-0 object-contain', className)}
      unoptimized
    />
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
