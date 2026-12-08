'use client'

import { useSyncExternalStore } from 'react'

const noopSubscribe = () => () => {}

function formatLocalLongDate(date: Date) {
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(date)
}

/** Displays the visitor's real local calendar date in the header without SSR hydration mismatch. */
export function TodayDateLabel({ fallback }: { fallback: string }) {
  const label = useSyncExternalStore(
    noopSubscribe,
    () => formatLocalLongDate(new Date()),
    () => fallback,
  )

  return <p className="hidden font-serif text-lg text-primary italic lg:block">{label}</p>
}
