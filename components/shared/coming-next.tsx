import { ArrowLeft } from 'lucide-react'
import Link from 'next/link'

import { Logo } from '@/components/brand/logo'
import { buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export function ComingNext({ eyebrow, title, description }: { eyebrow: string; title: string; description: string }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-6 px-5 py-16">
      <Logo />
      <div className="flex flex-col gap-3">
        <p className="eyebrow text-coral-ink">{eyebrow}</p>
        <h1 className="font-serif text-4xl font-semibold text-primary text-balance">{title}</h1>
        <p className="text-base leading-relaxed text-muted-foreground">{description}</p>
      </div>
      <Link href="/home" className={cn(buttonVariants({ variant: 'outline', size: 'touch' }), 'w-fit text-primary')}>
        <ArrowLeft data-icon="inline-start" aria-hidden="true" />
        Back to home
      </Link>
    </main>
  )
}
