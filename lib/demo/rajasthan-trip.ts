import type { ExpenseCategory, TravelMode } from '@/lib/types/trip'

/**
 * Illustrative, static data for the landing-page product preview only.
 * Amounts are in paise. Balances sum to zero, as real settlements must.
 */
export const DEMO_TRIP = {
  name: 'Rajasthan Escape',
  dates: '12 – 17 Dec',
  currency: 'INR',
  image: '/images/udaipur-lake.png',
  route: [
    { name: 'Delhi', modeToNext: 'train' },
    { name: 'Jaipur', modeToNext: 'car' },
    { name: 'Pushkar', modeToNext: 'bus' },
    { name: 'Udaipur' },
  ] satisfies { name: string; modeToNext?: TravelMode }[],
  members: [
    { name: 'Aman Verma', role: 'admin', note: 'Trip admin' },
    { name: 'Riya Sen', role: 'member', note: 'Since day 1' },
    { name: 'Karan Mehta', role: 'member', note: 'Since day 1' },
    { name: 'Neha Iyer', role: 'member', note: 'Joined day 4' },
  ],
  totalSpent: 2_860_000,
  categories: [
    { category: 'stay', label: 'Stay', amount: 1_200_000 },
    { category: 'transport', label: 'Transport', amount: 780_000 },
    { category: 'food', label: 'Food', amount: 560_000 },
    { category: 'activities', label: 'Activities', amount: 320_000 },
  ] satisfies { category: ExpenseCategory; label: string; amount: number }[],
  balances: [
    { name: 'Aman Verma', amount: 345_000 },
    { name: 'Riya Sen', amount: 85_000 },
    { name: 'Karan Mehta', amount: -190_000 },
    { name: 'Neha Iyer', amount: -240_000 },
  ],
  settlement: { from: 'Neha', to: 'Aman', amount: 240_000 },
} as const
