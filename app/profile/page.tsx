import { ChevronRight, ExternalLink, type LucideIcon } from 'lucide-react'
import type { Metadata } from 'next'
import Link from 'next/link'

import { DashboardShell } from '@/components/app-shell/dashboard-shell'
import { ProfileIdentity } from '@/components/profile/profile-identity'
import { SignOutAction } from '@/components/profile/sign-out-action'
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

  return (
    <DashboardShell view={view} scenario={scenario} basePath="/profile" inviteCode={inviteCode} showDemoBanner={false}>
      <div className="mx-auto flex w-full max-w-xl flex-col gap-8 sm:pt-4" data-testid="profile-page">
        <p className="eyebrow text-coral-ink">Your profile</p>

        <ProfileIdentity fallbackUser={view.user} />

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
            <SignOutAction rowClass={rowClass} />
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
