import { ArrowRight } from 'lucide-react'
import Link from 'next/link'

import { AuthCtaButton } from '@/components/auth/auth-cta-button'
import { Logo } from '@/components/brand/logo'
import { buttonVariants } from '@/components/ui/button'
import { siteConfig } from '@/lib/site-config'
import { cn } from '@/lib/utils'

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-background/85 backdrop-blur-md supports-[backdrop-filter]:bg-background/70">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-5 md:px-8">
        <Link
          href="/"
          aria-label="TripSplit home"
          className="rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
        >
          <Logo />
        </Link>
        <div className="flex items-center gap-1.5 sm:gap-2">
          {siteConfig.demoPreviewMode && (
            <span className="hidden shrink-0 items-center gap-1.5 rounded-full border border-primary/20 bg-secondary/70 px-3 py-1 text-xs font-medium whitespace-nowrap text-secondary-foreground sm:inline-flex">
              <span className="size-1.5 rounded-full bg-coral" aria-hidden="true" />
              Demo Preview
            </span>
          )}
          {siteConfig.demoPreviewMode && (
            <Link
              href="/home?preview=trips"
              className={cn(buttonVariants({ variant: 'ghost', size: 'touch' }), 'hidden text-primary lg:inline-flex')}
            >
              Explore Dashboard
              <ArrowRight data-icon="inline-end" aria-hidden="true" />
            </Link>
          )}
          <AuthCtaButton mode="login" variant="ghost" size="touch" className="text-primary">
            Log in
          </AuthCtaButton>
          <AuthCtaButton mode="signup" size="touch" className="hidden sm:inline-flex">
            Sign up free
          </AuthCtaButton>
        </div>
      </div>
    </header>
  )
}
