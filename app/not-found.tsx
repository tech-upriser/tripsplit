import { ArrowLeft } from 'lucide-react'
import Link from 'next/link'

import { Logo } from '@/components/brand/logo'
import { buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-6 px-5 py-16">
      <Logo />
      <div className="flex flex-col gap-3">
        <p className="eyebrow text-coral-ink">Page not found</p>
        <h1 className="font-serif text-4xl font-semibold text-primary text-balance">
          This route isn’t on the map.
        </h1>
        <p className="text-base leading-relaxed text-muted-foreground">
          The trip or page you’re looking for may have moved or is no longer available.
        </p>
      </div>
      <div className="flex flex-wrap gap-3">
        <Link href="/home" className={buttonVariants({ size: 'touch' })}>
          <ArrowLeft data-icon="inline-start" aria-hidden="true" />
          Back to home
        </Link>
        <Link href="/" className={cn(buttonVariants({ variant: 'outline', size: 'touch' }), 'text-primary')}>
          Visit TripSplit
        </Link>
      </div>
    </main>
  )
}
