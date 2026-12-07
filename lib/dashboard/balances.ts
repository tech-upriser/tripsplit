import type { TripBalance } from '@/lib/types/dashboard'

export interface BalanceSide {
  totalMinor: number
  trips: { tripId: string; tripName: string; amountMinor: number }[]
}

export interface CurrencyBalanceSummary {
  currency: string
  owedToYou: BalanceSide
  youOwe: BalanceSide
}

/**
 * Aggregates each trip's *net unsettled* balance for the user. Trips are kept
 * separate — money owed on one trip never cancels a debt on another, because
 * they involve different groups. Different currencies are never summed.
 */
export function summarizeBalances(balances: TripBalance[]): CurrencyBalanceSummary[] {
  const byCurrency = new Map<string, CurrencyBalanceSummary>()

  for (const balance of balances) {
    if (balance.netMinor === 0) continue
    let summary = byCurrency.get(balance.currency)
    if (!summary) {
      summary = {
        currency: balance.currency,
        owedToYou: { totalMinor: 0, trips: [] },
        youOwe: { totalMinor: 0, trips: [] },
      }
      byCurrency.set(balance.currency, summary)
    }
    const side = balance.netMinor > 0 ? summary.owedToYou : summary.youOwe
    const amount = Math.abs(balance.netMinor)
    side.totalMinor += amount
    side.trips.push({ tripId: balance.tripId, tripName: balance.tripName, amountMinor: amount })
  }
  return [...byCurrency.values()]
}
