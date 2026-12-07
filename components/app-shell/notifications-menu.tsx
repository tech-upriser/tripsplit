'use client'

import { Bell } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'

import { navHref } from '@/components/app-shell/nav-items'
import { useSectionNav } from '@/components/app-shell/section-nav-provider'
import { MemberAvatar } from '@/components/shared/member-avatar'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import type { ActivityItemView } from '@/lib/dashboard/activity'
import type { DemoScenario } from '@/lib/data/dashboard-repository'

export function NotificationsMenu({
  items,
  scenario,
}: {
  items: ActivityItemView[]
  scenario?: DemoScenario
}) {
  const [open, setOpen] = useState(false)
  const { setActive } = useSectionNav()
  const unread = items.length

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        className="relative flex size-11 items-center justify-center rounded-full text-primary outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/40"
        aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
      >
        <Bell className="size-5" aria-hidden="true" />
        {unread > 0 && (
          <span
            aria-hidden="true"
            className="absolute top-2.5 right-2.5 size-2.5 rounded-full bg-coral ring-2 ring-background"
          />
        )}
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={8} className="w-[min(22rem,calc(100vw-2rem))] gap-0 rounded-2xl p-0 shadow-lift">
        <div className="flex items-baseline justify-between gap-3 border-b border-border px-4 py-3.5">
          <p className="font-serif text-lg font-semibold text-primary">Since you last looked</p>
          <p className="text-xs text-muted-foreground">{unread} new</p>
        </div>
        {unread === 0 ? (
          <p className="px-4 py-6 text-sm leading-relaxed text-muted-foreground">
            You&apos;re all caught up. New expenses, stops and members will appear here.
          </p>
        ) : (
          <ul className="flex max-h-80 flex-col overflow-y-auto p-2">
            {items.map((item) => (
              <li key={item.id} className="flex gap-3 rounded-xl p-2.5">
                <MemberAvatar name={item.actorName} className="size-8" />
                <div className="flex min-w-0 flex-col gap-0.5 text-sm leading-relaxed">
                  <p className="text-foreground">
                    <span className="font-semibold">{item.actorName}</span> {item.description}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {item.tripName} · <time dateTime={item.occurredAt}>{item.timeLabel}</time>
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
        <div className="border-t border-border p-2">
          <Link
            href={navHref('activity', scenario)}
            onClick={() => {
              setActive('activity')
              setOpen(false)
            }}
            className="flex h-10 items-center justify-center rounded-xl text-sm font-semibold text-primary hover:bg-muted"
          >
            See all activity
          </Link>
        </div>
      </PopoverContent>
    </Popover>
  )
}
