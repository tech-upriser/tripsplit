import { Activity, House, Map, type LucideIcon } from 'lucide-react'

import type { DemoScenario } from '@/lib/data/dashboard-repository'

export type SectionNavId = 'home' | 'trips' | 'activity' | 'profile'

export function previewSuffix(scenario?: DemoScenario) {
  return scenario === 'first-time' ? `?preview=${scenario}` : ''
}

export function navHref(id: SectionNavId, scenario?: DemoScenario) {
  const query = previewSuffix(scenario)
  switch (id) {
    case 'home':
      return `/home${query}`
    case 'trips':
      return `/trips${query}`
    case 'activity':
      return `/activity${query}`
    case 'profile':
      return `/profile${query}`
  }
}

export const SECTION_NAV: { id: SectionNavId; label: string; icon: LucideIcon }[] = [
  { id: 'home', label: 'Home', icon: House },
  { id: 'trips', label: 'Trips', icon: Map },
  { id: 'activity', label: 'Activity', icon: Activity },
]
