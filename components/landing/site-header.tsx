import Link from 'next/link'

import { AuthCtaButton } from '@/components/auth/auth-cta-button'
import { Logo } from '@/components/brand/logo'

const NAV_LINKS = [
  { label: 'Features', href: '/#features' },
  { label: 'How it works', href: '/#how-it-works' },
  { label: 'Join a trip', href: '/#join' },
] as const

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-background/85 backdrop-blur-md supports-[backdrop-filter]:bg-background/70">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-6 px-5 md:px-8">
        <Link
          href="/"
          aria-label="TripSplit home"
          className="shrink-0 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
        >
          <Logo />
        </Link>

        <nav aria-label="Primary" className="hidden items-center gap-7 md:flex">
          {NAV_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="text-sm font-medium whitespace-nowrap text-muted-foreground underline-offset-4 transition-colors hover:text-primary hover:underline"
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <AuthCtaButton mode="login" variant="ghost" size="touch" className="whitespace-nowrap text-primary">
            Log in
          </AuthCtaButton>
          <AuthCtaButton mode="signup" size="touch" className="hidden whitespace-nowrap sm:inline-flex">
            Sign up free
          </AuthCtaButton>
        </div>
      </div>
    </header>
  )
}
