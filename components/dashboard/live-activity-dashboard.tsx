'use client'

import { useAuthDialog } from '@/components/auth/auth-dialog-provider'
import { ActivityTimeline } from '@/components/dashboard/activity-timeline'
import { Button } from '@/components/ui/button'
import type { DateKey } from '@/lib/types/dashboard'
import { useLiveDashboard } from '@/lib/dashboard/use-live-dashboard'

export function LiveActivityDashboard({ initialToday }: { initialToday: DateKey }) {
  const { openAuth } = useAuthDialog()
  const { status, activity, error, retry } = useLiveDashboard(initialToday)

  if (status === 'auth-loading' || status === 'loading') {
    return (
      <section aria-busy="true" className="rounded-2xl border border-border bg-card px-5 py-8 text-sm text-muted-foreground">
        Loading activity from your trips…
      </section>
    )
  }

  if (status === 'unauthenticated') {
    return (
      <section className="rounded-2xl border border-border bg-card px-5 py-8">
        <h1 className="font-serif text-3xl font-semibold text-primary">Around your trips</h1>
        <p className="mt-2 text-sm text-muted-foreground">Sign in to see updates from trips you created or joined.</p>
        <Button className="mt-4" onClick={() => openAuth('login')}>Sign in</Button>
      </section>
    )
  }

  if (status === 'error') {
    return (
      <section role="alert" className="rounded-2xl border border-destructive/25 bg-card px-5 py-8">
        <h1 className="font-serif text-3xl font-semibold text-primary">Your activity could not load</h1>
        <p className="mt-2 text-sm text-muted-foreground">{error || 'Check your connection and try again.'}</p>
        <Button variant="outline" className="mt-4" onClick={retry}>Try again</Button>
      </section>
    )
  }

  return <ActivityTimeline groups={activity} headingAs="h1" />
}
