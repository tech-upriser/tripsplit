'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'

import { useAuthDialog } from '@/components/auth/auth-dialog-provider'
import type { AuthUser } from '@/lib/auth/auth-service'
import type { CurrencyBalanceSummary } from '@/lib/dashboard/balances'
import { APP_TIME_ZONE, toDateKey } from '@/lib/dashboard/dates'
import { groupActivityByDay, type ActivityDayGroup, type ActivityItemView } from '@/lib/dashboard/activity'
import { selectHomeJourneys, type HomeJourneysSelection } from '@/lib/dashboard/trips'
import {
  subscribeToLiveDashboard,
  type LiveDashboardSnapshot,
} from '@/lib/data/live-dashboard-repository'
import type { UserProfile } from '@/lib/data/user-profile-repository'
import type { DateKey, TripLedgerIssue } from '@/lib/types/dashboard'

export type LiveDashboardStatus =
  | 'auth-loading'
  | 'unauthenticated'
  | 'loading'
  | 'error'
  | 'ready'

export interface UseLiveDashboardResult {
  status: LiveDashboardStatus
  firstName: string
  today: DateKey
  journeys: HomeJourneysSelection
  balances: CurrencyBalanceSummary[] | null
  activity: ActivityDayGroup[]
  notifications: ActivityItemView[]
  ledgerIssues: TripLedgerIssue[]
  error: string | null
  balancesError: string | null
  retry: () => void
}

const EMPTY_SNAPSHOT: LiveDashboardSnapshot = {
  loading: true,
  trips: [],
  balances: null,
  ledgerIssues: [],
  activity: [],
  error: null,
  balancesError: null,
}

const EMPTY_JOURNEYS: HomeJourneysSelection = {
  featured: [],
  upcoming: [],
  allJourneys: [],
  hasInProgress: false,
}

export function resolveFirstName(
  userProfile: Pick<UserProfile, 'displayName'> | null,
  authUser: Pick<AuthUser, 'displayName' | 'email'> | null,
): string {
  const display = (userProfile?.displayName || authUser?.displayName || '').trim()
  if (display) {
    const first = display.split(/\s+/)[0]
    if (first) return first
  }

  const emailLocal = authUser?.email?.split('@')[0]?.replace(/[._-]+/g, ' ').trim()
  if (emailLocal) {
    const first = emailLocal.split(/\s+/)[0]
    if (first) return first.charAt(0).toUpperCase() + first.slice(1)
  }

  return ''
}

export function useLiveDashboard(initialToday?: DateKey): UseLiveDashboardResult {
  const { authUser, userProfile, authLoading } = useAuthDialog()
  const [retryCount, setRetryCount] = useState(0)
  const [today, setToday] = useState<DateKey>(() => initialToday ?? toDateKey(new Date(), APP_TIME_ZONE))
  const [snapshot, setSnapshot] = useState<LiveDashboardSnapshot>(EMPTY_SNAPSHOT)

  useEffect(() => {
    const syncToday = () => setToday(toDateKey(new Date(), APP_TIME_ZONE))
    syncToday()
    const timer = window.setInterval(syncToday, 60_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    if (authLoading) return

    if (!authUser) {
      setSnapshot({
        loading: false,
        trips: [],
        balances: null,
        ledgerIssues: [],
        activity: [],
        error: null,
        balancesError: null,
      })
      return
    }

    // Reset immediately on account switch or retry so previous user's data never flashes.
    setSnapshot(EMPTY_SNAPSHOT)
    return subscribeToLiveDashboard(authUser.uid, (nextSnapshot) => {
      setSnapshot(nextSnapshot)
    })
  }, [authLoading, authUser?.uid, retryCount])

  const retry = useCallback(() => {
    setRetryCount((count) => count + 1)
  }, [])

  const journeys = useMemo(() => {
    if (!authUser || snapshot.loading || snapshot.error) return EMPTY_JOURNEYS
    return selectHomeJourneys(snapshot.trips, today, authUser.uid)
  }, [authUser, snapshot.loading, snapshot.error, snapshot.trips, today])

  const status: LiveDashboardStatus = authLoading
    ? 'auth-loading'
    : !authUser
      ? 'unauthenticated'
      : snapshot.loading
        ? 'loading'
        : snapshot.error
          ? 'error'
          : 'ready'

  const firstName = useMemo(
    () => resolveFirstName(userProfile, authUser),
    [userProfile, authUser],
  )
  const activity = useMemo(
    () => authUser && status === 'ready'
      ? groupActivityByDay(snapshot.activity ?? [], authUser.uid, new Date())
      : [],
    [authUser?.uid, snapshot.activity, status, today],
  )
  const notifications = useMemo(
    () => activity.flatMap((group) => group.items).slice(0, 6),
    [activity],
  )

  return {
    status,
    firstName,
    today,
    journeys,
    balances: status === 'ready' ? snapshot.balances : null,
    activity,
    notifications,
    ledgerIssues: status === 'ready' ? snapshot.ledgerIssues : [],
    error: snapshot.error,
    balancesError: snapshot.balancesError,
    retry,
  }
}
