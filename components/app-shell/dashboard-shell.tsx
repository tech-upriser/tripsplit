import { AppHeader } from '@/components/app-shell/app-header'
import { AppSidebar } from '@/components/app-shell/app-sidebar'
import { MobileBottomNav } from '@/components/app-shell/mobile-bottom-nav'
import { SectionNavProvider } from '@/components/app-shell/section-nav-provider'
import { DemoDataBanner } from '@/components/dashboard/demo-data-banner'
import { JoinTripDialogProvider } from '@/components/dashboard/join-trip-dialog'
import type { DashboardView, DemoScenario } from '@/lib/data/dashboard-repository'

export type DashboardRoutePath = '/home' | '/trips' | '/activity' | '/profile'

export function DashboardShell({
  view,
  scenario,
  basePath,
  inviteCode,
  showDemoBanner = true,
  children,
}: {
  view: DashboardView
  scenario: DemoScenario
  basePath: DashboardRoutePath
  inviteCode?: string
  showDemoBanner?: boolean
  children: React.ReactNode
}) {
  const isDemo = view.source === 'demo'

  return (
    <JoinTripDialogProvider initialCode={inviteCode}>
      <SectionNavProvider>
        <AppSidebar user={view.user} isDemo={isDemo} scenario={scenario} />
        <div className="min-h-dvh lg:pl-64">
          <AppHeader
            user={view.user}
            isDemo={isDemo}
            scenario={scenario}
            todayLabel={view.todayLabel}
            notifications={view.notifications}
          />
          <main className="mx-auto flex max-w-6xl flex-col gap-8 px-5 pt-6 pb-32 md:px-8 md:pt-8 lg:pb-16">
            {isDemo && showDemoBanner && <DemoDataBanner scenario={scenario} basePath={basePath} />}
            {children}
          </main>
        </div>
        <MobileBottomNav user={view.user} isDemo={isDemo} scenario={scenario} />
      </SectionNavProvider>
    </JoinTripDialogProvider>
  )
}
