import { CircleDollarSign, HandCoins, MapPin, Route, UserMinus, UserPlus, type LucideIcon } from 'lucide-react'
import Link from 'next/link'

import { MemberAvatar } from '@/components/shared/member-avatar'
import type { ActivityDayGroup, ActivityItemView } from '@/lib/dashboard/activity'
import { cn } from '@/lib/utils'

const KIND_ICONS: Record<ActivityItemView['kind'], LucideIcon> = {
  'expense-added': CircleDollarSign,
  'member-joined': UserPlus,
  'member-left': UserMinus,
  'stop-added': MapPin,
  'segment-updated': Route,
  'settlement-recorded': HandCoins,
}

export function ActivityTimeline({
  groups,
  headingAs = 'h2',
}: {
  groups: ActivityDayGroup[]
  headingAs?: 'h1' | 'h2'
}) {
  const Heading = headingAs

  return (
    <section id="activity" aria-labelledby="activity-title" className="flex scroll-mt-24 flex-col gap-6">
      <div className="flex flex-col gap-1">
        <Heading
          id="activity-title"
          className={cn(
            'font-serif font-semibold text-primary',
            headingAs === 'h1' ? 'text-4xl tracking-tight sm:text-5xl' : 'text-3xl',
          )}
        >
          Around your trips
        </Heading>
        <p className="text-sm leading-relaxed text-muted-foreground md:text-base">
          What your travel companions have been up to.
        </p>
      </div>

      {groups.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border px-5 py-8 text-sm leading-relaxed text-muted-foreground">
          It&apos;s quiet here for now. When your group adds expenses, stops or new members, the story
          will unfold right here.
        </p>
      ) : (
        <div className="flex flex-col gap-7">
          {groups.map((group) => (
            <section key={group.key} aria-label={group.label} className="flex flex-col gap-4">
              <h3 className="flex items-center gap-3 font-serif text-lg text-primary italic">
                {group.label}
                <span aria-hidden="true" className="h-px flex-1 bg-border" />
              </h3>
              <ol className="relative flex flex-col gap-5 before:absolute before:top-4 before:bottom-4 before:left-[1.1875rem] before:w-px before:bg-border">
                {group.items.map((item) => (
                  <ActivityEntry key={item.id} item={item} />
                ))}
              </ol>
            </section>
          ))}
        </div>
      )}
    </section>
  )
}

function ActivityEntry({ item }: { item: ActivityItemView }) {
  const Icon = KIND_ICONS[item.kind]
  return (
    <li className="relative flex gap-3.5">
      <div className="relative shrink-0">
        <MemberAvatar name={item.actorName} className="size-10 ring-4 ring-background" />
        <span className="absolute -right-1 -bottom-1 flex size-5 items-center justify-center rounded-full bg-card text-primary ring-2 ring-background">
          <Icon className="size-3" aria-hidden="true" />
        </span>
      </div>
      <div className="flex min-w-0 flex-col gap-1 pt-0.5">
        <p className="text-[0.9375rem] leading-relaxed text-foreground text-pretty">
          <span className="font-semibold text-primary">{item.actorName}</span> {item.description}
        </p>
        <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
          <Link href={item.tripHref} className="font-medium text-coral-ink underline-offset-4 hover:underline">
            {item.tripName}
          </Link>
          <span aria-hidden="true">·</span>
          <time dateTime={item.occurredAt}>{item.timeLabel}</time>
        </p>
      </div>
    </li>
  )
}
