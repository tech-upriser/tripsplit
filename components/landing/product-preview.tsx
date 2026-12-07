import { ArrowRight, CalendarDays, Sparkles } from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import { Fragment } from 'react'

import { MemberAvatar } from '@/components/shared/member-avatar'
import { SectionHeading } from '@/components/shared/section-heading'
import { buttonVariants } from '@/components/ui/button'
import { DEMO_TRIP } from '@/lib/demo/rajasthan-trip'
import { formatMoney } from '@/lib/format'
import { siteConfig } from '@/lib/site-config'
import { TRAVEL_MODES } from '@/lib/travel-modes'
import { cn } from '@/lib/utils'

const CATEGORY_COLORS = ['bg-chart-1', 'bg-chart-2', 'bg-chart-3', 'bg-chart-4'] as const

export function ProductPreview() {
  const trip = DEMO_TRIP
  const money = (amount: number) => formatMoney(amount, trip.currency)

  return (
    <section aria-labelledby="preview-title" className="bg-muted/60 py-20 md:py-28">
      <div className="mx-auto flex max-w-6xl flex-col gap-12 px-5 md:px-8">
        <SectionHeading
          id="preview-title"
          eyebrow="A look inside"
          title="Your whole trip, on one calm screen."
          description="Route, people and money stay in sync for everyone in the group — so nobody has to keep a spreadsheet on the bus."
        />

        <figure className="flex flex-col gap-3">
          <div className="overflow-hidden rounded-[2rem] border border-border bg-card shadow-lift">
            <div className="relative h-44 sm:h-56 md:h-64">
              <Image
                src={trip.image}
                alt="City Palace in Udaipur reflected in Lake Pichola at sunset"
                fill
                sizes="(min-width: 1152px) 1088px, 100vw"
                className="object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-forest/85 via-forest/25 to-transparent" aria-hidden="true" />
              <span className="absolute top-4 left-4 rounded-full bg-card/90 px-3 py-1 text-xs font-semibold text-primary backdrop-blur">
                Illustrative demo data
              </span>
              <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-3 p-5 md:p-7">
                <div className="flex flex-col gap-1">
                  <p className="font-serif text-3xl font-semibold text-ivory md:text-4xl">{trip.name}</p>
                  <p className="flex items-center gap-1.5 text-sm text-ivory/85">
                    <CalendarDays className="size-4" aria-hidden="true" />
                    {trip.dates} · {trip.members.length} travellers
                  </p>
                </div>
                <span className="rounded-full bg-sage px-3 py-1 text-xs font-semibold text-forest">
                  Trip in progress
                </span>
              </div>
            </div>

            <div className="grid gap-px bg-border md:grid-cols-[1.25fr_1fr]">
              <div className="flex flex-col gap-8 bg-card p-5 md:p-7">
                <PreviewBlock title="Route">
                  <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-3">
                    {trip.route.map((stop, index) => {
                      const mode = 'modeToNext' in stop ? stop.modeToNext : undefined
                      const ModeIcon = mode ? TRAVEL_MODES[mode].icon : null
                      return (
                        <Fragment key={stop.name}>
                          <li className="flex items-center gap-2 rounded-full border border-border bg-background py-1.5 pr-3.5 pl-1.5 text-sm font-medium text-foreground">
                            <span className="flex size-6 items-center justify-center rounded-full bg-primary text-[0.7rem] font-semibold text-primary-foreground">
                              {index + 1}
                            </span>
                            {stop.name}
                          </li>
                          {ModeIcon && mode && (
                            <li className="flex items-center text-subtle" aria-label={`then by ${TRAVEL_MODES[mode].label.toLowerCase()}`}>
                              <ModeIcon className="size-4" aria-hidden="true" />
                            </li>
                          )}
                        </Fragment>
                      )
                    })}
                  </ol>
                </PreviewBlock>

                <PreviewBlock title="Travellers">
                  <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-2 lg:grid-cols-4">
                    {trip.members.map((member) => (
                      <li key={member.name} className="flex items-center gap-2.5">
                        <MemberAvatar name={member.name} className="size-9" />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-foreground">
                            {member.name.split(' ')[0]}
                          </p>
                          <p
                            className={cn(
                              'truncate text-xs',
                              member.note.startsWith('Joined') ? 'font-medium text-coral-ink' : 'text-muted-foreground',
                            )}
                          >
                            {member.note}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                </PreviewBlock>

                <PreviewBlock title="Spending so far">
                  <div className="flex flex-col gap-4">
                    <p className="font-serif text-4xl font-semibold text-primary">{money(trip.totalSpent)}</p>
                    <div className="flex h-2.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                      {trip.categories.map((c, i) => (
                        <span
                          key={c.category}
                          className={CATEGORY_COLORS[i]}
                          style={{ width: `${(c.amount / trip.totalSpent) * 100}%` }}
                        />
                      ))}
                    </div>
                    <ul className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
                      {trip.categories.map((c, i) => (
                        <li key={c.category} className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-2 text-muted-foreground">
                            <span className={cn('size-2 rounded-full', CATEGORY_COLORS[i])} aria-hidden="true" />
                            {c.label}
                          </span>
                          <span className="font-medium text-foreground tabular-nums">{money(c.amount)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </PreviewBlock>
              </div>

              <div className="flex flex-col gap-6 bg-card p-5 md:p-7">
                <PreviewBlock title="Balances">
                  <ul className="flex flex-col divide-y divide-border">
                    {trip.balances.map((b) => (
                      <li key={b.name} className="flex items-center justify-between gap-3 py-3">
                        <span className="flex items-center gap-2.5 text-sm font-medium text-foreground">
                          <MemberAvatar name={b.name} className="size-8" />
                          {b.name}
                        </span>
                        <span
                          className={cn(
                            'text-sm font-semibold tabular-nums',
                            b.amount >= 0 ? 'text-success' : 'text-coral-ink',
                          )}
                        >
                          {b.amount >= 0 ? 'gets back ' : 'owes '}
                          {money(Math.abs(b.amount))}
                        </span>
                      </li>
                    ))}
                  </ul>
                </PreviewBlock>

                <div className="mt-auto flex flex-col gap-3 rounded-2xl bg-surface-strong p-5 text-surface-strong-foreground">
                  <p className="flex items-center gap-2 text-xs font-semibold tracking-wide text-sage uppercase">
                    <Sparkles className="size-3.5" aria-hidden="true" />
                    Suggested settlement · 3 payments
                  </p>
                  <p className="flex items-center gap-2 text-base font-medium">
                    {trip.settlement.from}
                    <ArrowRight className="size-4 text-coral" aria-label="pays" />
                    {trip.settlement.to}
                    <span className="ml-auto font-serif text-xl font-semibold tabular-nums">
                      {money(trip.settlement.amount)}
                    </span>
                  </p>
                  <p className="text-sm leading-relaxed text-ivory/75">
                    Neha only shares costs from day 4 onwards — the days before she joined aren&apos;t on her tab.
                  </p>
                </div>
              </div>
            </div>
          </div>
          <figcaption className="flex flex-col items-center gap-4 text-center text-sm text-muted-foreground">
            <span>Sample trip with illustrative figures, shown to preview the product.</span>
            {siteConfig.demoPreviewMode && (
              <Link
                href="/home?preview=trips"
                className={cn(buttonVariants({ variant: 'outline', size: 'touch' }), 'text-primary')}
              >
                Preview App
                <ArrowRight data-icon="inline-end" aria-hidden="true" />
              </Link>
            )}
          </figcaption>
        </figure>
      </div>
    </section>
  )
}

function PreviewBlock({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{title}</h3>
      {children}
    </div>
  )
}
