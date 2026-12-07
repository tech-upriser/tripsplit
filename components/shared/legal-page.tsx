import { ArrowLeft } from 'lucide-react'
import Link from 'next/link'

import { SiteFooter } from '@/components/landing/site-footer'
import { SiteHeader } from '@/components/landing/site-header'

export function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto flex max-w-2xl flex-col gap-6 px-5 py-16 md:py-24">
        <Link
          href="/"
          className="flex w-fit items-center gap-1.5 rounded text-sm font-medium text-primary outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/40"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Back to home
        </Link>
        <h1 className="font-serif text-4xl font-semibold text-primary md:text-5xl">{title}</h1>
        <div className="flex flex-col gap-4 text-base leading-relaxed text-muted-foreground">{children}</div>
      </main>
      <SiteFooter />
    </>
  )
}
