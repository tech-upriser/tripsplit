import { Globe, LogOut } from 'lucide-react'
import type { Metadata } from 'next'
import Link from 'next/link'

import { DashboardShell } from '@/components/app-shell/dashboard-shell'
import { BalancesSummary } from '@/components/dashboard/balances-summary'
import { MemberAvatar } from '@/components/shared/member-avatar'
import { buttonVariants } from '@/components/ui/button'
import { buildDashboardView, getDashboardData, type DemoScenario } from '@/lib/data/dashboard-repository'
import { cn } from '@/lib/utils'
import { normalizeInviteCode, validateInviteCode } from '@/lib/validation/invite'

export const metadata: Metadata = {
  title: 'Profile — TripSplit',
  description: 'Your TripSplit profile and unsettled trip balances.',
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
    <DashboardShell view={view} scenario={scenario} basePath="/profile" inviteCode={inviteCode}>
      <div className="flex max-w-3xl flex-col gap-10">
        <section aria-labelledby="profile-title" className="flex flex-col gap-6 rounded-[2rem] border border-border bg-card p-6 shadow-soft sm:p-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <MemberAvatar name={view.user.displayName} className="size-16 text-lg" />
              <div className="flex min-w-0 flex-col gap-0.5">
                <p className="eyebrow text-coral-ink">Your profile</p>
                <h1 id="profile-title" className="truncate font-serif text-3xl font-semibold text-primary sm:text-4xl">
                  {view.user.displayName}
                </h1>
                <p className="truncate text-sm text-muted-foreground">{view.user.email}</p>
              </div>
            </div>
          </div>

          {isDemo && (
            <p className="rounded-xl bg-secondary/70 px-4 py-3 text-sm leading-relaxed text-secondary-foreground">
              Demo profile — sign-in isn&apos;t connected yet. Balances below reflect sample preview data.
            </p>
          )}

          <div className="flex flex-col gap-3 border-t border-border pt-5 sm:flex-row sm:items-center">
            <Link
              href="/"
              className={cn(buttonVariants({ variant: 'outline', size: 'touch' }), 'justify-center text-primary')}
            >
              <Globe data-icon="inline-start" aria-hidden="true" />
              Visit public site
            </Link>
            <button
              type="button"
              disabled
              className={cn(
                buttonVariants({ variant: 'ghost', size: 'touch' }),
                'justify-center text-muted-foreground disabled:cursor-not-allowed',
              )}
            >
              <LogOut data-icon="inline-start" aria-hidden="true" />
              Sign out (available once auth is connected)
            </button>
          </div>
        </section>

        <BalancesSummary balances={view.balances} />
      </div>
    </DashboardShell>
  )
}
