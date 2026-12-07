import { FlaskConical } from 'lucide-react'
import Link from 'next/link'

import type { DashboardRoutePath } from '@/components/app-shell/dashboard-shell'
import type { DemoScenario } from '@/lib/data/dashboard-repository'

export function DemoDataBanner({
  scenario,
  basePath = '/home',
}: {
  scenario: DemoScenario
  basePath?: DashboardRoutePath
}) {
  const isFirstTime = scenario === 'first-time'
  return (
    <aside
      aria-label="Demo data notice"
      className="flex flex-col gap-2 rounded-2xl border border-dashed border-primary/25 bg-secondary/40 px-4 py-3 text-sm text-secondary-foreground sm:flex-row sm:items-center sm:justify-between"
    >
      <p className="flex items-start gap-2.5 leading-relaxed">
        <FlaskConical className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span>
          <strong className="font-semibold">Demo Preview.</strong>{' '}
          {isFirstTime ? 'Showing a brand-new account.' : 'These trips are sample data — nothing is saved.'}
        </span>
      </p>
      <Link
        href={isFirstTime ? `${basePath}?preview=trips` : `${basePath}?preview=first-time`}
        className="shrink-0 pl-6.5 font-semibold underline underline-offset-4 sm:pl-0"
      >
        {isFirstTime ? 'Show demo trips' : 'View as a new traveller'}
      </Link>
    </aside>
  )
}
