import { ChevronRight, ExternalLink, Info, LogOut, type LucideIcon } from 'lucide-react'
import type { Metadata } from 'next'
import Link from 'next/link'

import { DashboardShell } from '@/components/app-shell/dashboard-shell'
import { MemberAvatar } from '@/components/shared/member-avatar'
import { buildDashboardView, getDashboardData, type DemoScenario } from '@/lib/data/dashboard-repository'
import { cn } from '@/lib/utils'
import { normalizeInviteCode, validateInviteCode } from '@/lib/validation/invite'

export const metadata: Metadata = {
  title: 'Profile — TripSplit',
  description: 'Your TripSplit profile and account.',
  robots: { index: false, follow: false },
}

export default async function ProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ preview?: string; join?: string }>
}) {
  const { preview, join } = await searchParams
  const scenario: DemoScenario = preview === 'first-time' ? 'first-time' : 'trips'
  const inviteCode = join && !validateInviteCode(join) ? normalizeInviteCode(join) : undefined

  const now = new Date()
  const view = buildDashboardView(await getDashboardData(scenario, now), now)
  const isDemo = view.source === 'demo'

  return (
    <DashboardShell view={view} scenario={scenario} basePath="/profile" inviteCode={inviteCode} showDemoBanner={false}>
      <div className="mx-auto flex w-full max-w-xl flex-col gap-8 sm:pt-4" data-testid="profile-page">
        <p className="eyebrow text-coral-ink">Your profile</p>

        <section aria-labelledby="profile-title" className="-mt-3 flex items-center gap-4" data-testid="profile-identity">
          <MemberAvatar name={view.user.displayName} className="size-16 shrink-0 text-lg ring-0 sm:size-[4.5rem]" />
          <div className="flex min-w-0 flex-col gap-1">
            <h1
              id="profile-title"
              data-testid="profile-name"
              className="truncate font-serif text-[1.75rem] leading-tight font-semibold text-primary sm:text-3xl"
            >
              {view.user.displayName}
            </h1>
            <p data-testid="profile-email" className="truncate text-sm text-muted-foreground">
              {view.user.email}
            </p>
            {isDemo && (
              <span
                data-testid="profile-demo-badge"
                className="mt-1 w-fit rounded-full border border-primary/15 px-2 py-0.5 text-[0.6875rem] font-medium tracking-wide text-primary/80"
              >
                Demo account
              </span>
            )}
          </div>
        </section>

        {isDemo && <DemoProfileNotice scenario={scenario} />}

        <section aria-labelledby="account-title" className="flex flex-col gap-2" data-testid="profile-account-section">
          <h2 id="account-title" className="eyebrow text-muted-foreground">
            Account
          </h2>
          <ul className="divide-y divide-border border-y border-border">
            <li>
              <Link href="/" data-testid="profile-visit-site-link" className={cn(rowClass, 'hover:bg-muted/60 active:bg-muted')}>
                <RowLabel icon={ExternalLink} label="Visit public site" />
                <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
              </Link>
            </li>
            <li>
              <button
                type="button"
                disabled
                data-testid="profile-sign-out-button"
                className={cn(rowClass, 'cursor-not-allowed text-muted-foreground')}
              >
                <RowLabel icon={LogOut} label="Sign out" hint="Available once sign-in is connected" />
              </button>
            </li>
          </ul>
        </section>
      </div>
    </DashboardShell>
  )
}

const rowClass =
  'flex min-h-14 w-full items-center justify-between gap-4 px-1 py-3.5 text-left text-[0.9375rem] text-primary transition-colors outline-none focus-visible:bg-muted/60 sm:px-2'

function RowLabel({ icon: Icon, label, hint }: { icon: LucideIcon; label: string; hint?: string }) {
  return (
    <span className="flex min-w-0 items-center gap-3.5">
      <Icon className="size-[1.125rem] shrink-0" strokeWidth={1.75} aria-hidden="true" />
      <span className="flex min-w-0 flex-col">
        <span className="font-medium">{label}</span>
        {hint && <span className="text-xs text-muted-foreground/80">{hint}</span>}
      </span>
    </span>
  )
}

function DemoProfileNotice({ scenario }: { scenario: DemoScenario }) {
  const isFirstTime = scenario === 'first-time'
  return (
    <aside
      aria-label="Demo profile notice"
      data-testid="profile-demo-notice"
      className="flex items-start gap-3 rounded-xl bg-secondary/45 px-4 py-3 text-sm leading-relaxed text-secondary-foreground"
    >
      <Info className="mt-0.5 size-4 shrink-0 opacity-70" strokeWidth={1.75} aria-hidden="true" />
      <p>
        You&apos;re viewing a demo profile. Your account isn&apos;t connected yet.{' '}
        <Link
          href={isFirstTime ? '/profile?preview=trips' : '/profile?preview=first-time'}
          data-testid="profile-demo-scenario-link"
          className="font-medium whitespace-nowrap underline decoration-primary/30 underline-offset-4 hover:decoration-primary"
        >
          {isFirstTime ? 'Show demo trips' : 'View as a new traveller'}
        </Link>
      </p>
    </aside>
  )
}
