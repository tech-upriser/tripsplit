import type { Metadata } from 'next'

import { DashboardShell } from '@/components/app-shell/dashboard-shell'
import { ProfileIdentity } from '@/components/profile/profile-identity'
import { SignOutAction } from '@/components/profile/sign-out-action'
import { buildDashboardView, getDashboardData, type DemoScenario } from '@/lib/data/dashboard-repository'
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
            <SignOutAction rowClass={rowClass} />
          </ul>
        </section>
      </div>
    </DashboardShell>
  )
}

const rowClass =
  'flex min-h-14 w-full items-center justify-between gap-4 px-1 py-3.5 text-left text-[0.9375rem] text-primary transition-colors outline-none focus-visible:bg-muted/60 sm:px-2'
