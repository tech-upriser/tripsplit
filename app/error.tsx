'use client'

import { ArrowLeft, RotateCcw } from 'lucide-react'
import Link from 'next/link'

import { Logo } from '@/components/brand/logo'
import { Button, buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export default function AppError({
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-6 px-5 py-16">
      <Logo />
      <div className="flex flex-col gap-3">
        <p className="eyebrow text-coral-ink">Something went wrong</p>
        <h1 className="font-serif text-4xl font-semibold text-primary text-balance">
          We couldn’t open this page right now.
        </h1>
        <p className="text-base leading-relaxed text-muted-foreground">
          Your saved trips and balances are safe. Try refreshing this view or return to your home dashboard.
        </p>
      </div>
      <div className="flex flex-wrap gap-3">
        <Button size="touch" onClick={() => reset()}>
          <RotateCcw data-icon="inline-start" aria-hidden="true" />
          Try again
        </Button>
        <Link href="/home" className={cn(buttonVariants({ variant: 'outline', size: 'touch' }), 'text-primary')}>
          <ArrowLeft data-icon="inline-start" aria-hidden="true" />
          Back to home
        </Link>
      </div>
    </main>
  )
}
