'use client'

import { usePathname } from 'next/navigation'
import { createContext, useContext, useMemo } from 'react'

import type { SectionNavId } from '@/components/app-shell/nav-items'

const SectionNavContext = createContext<{
  active: SectionNavId
  setActive: (id: SectionNavId) => void
} | null>(null)

function activeFromPath(pathname: string): SectionNavId {
  if (pathname.startsWith('/trips')) return 'trips'
  if (pathname.startsWith('/activity')) return 'activity'
  if (pathname.startsWith('/profile')) return 'profile'
  return 'home'
}

export function SectionNavProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const active = activeFromPath(pathname)

  const value = useMemo(
    () => ({
      active,
      setActive: () => {},
    }),
    [active],
  )

  return <SectionNavContext.Provider value={value}>{children}</SectionNavContext.Provider>
}

export function useSectionNav() {
  const context = useContext(SectionNavContext)
  if (!context) throw new Error('useSectionNav must be used within SectionNavProvider')
  return context
}
