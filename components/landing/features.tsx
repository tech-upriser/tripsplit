import { HandCoins, MapPinned, ReceiptText, type LucideIcon } from 'lucide-react'
import Image from 'next/image'

import { SectionHeading } from '@/components/shared/section-heading'
import { cn } from '@/lib/utils'

interface Feature {
  eyebrow: string
  title: string
  description: string
  points: string[]
  icon: LucideIcon
  image: string
  alt: string
}

const FEATURES: Feature[] = [
  {
    eyebrow: 'Plan',
    title: 'Every stop, one shared itinerary.',
    description: 'Plan multi-stop journeys, organise destinations and choose how to travel between them.',
    points: ['Add, reorder and remove stops together', 'Car, train, bus, flight — per leg', 'Dates and notes for every stop'],
    icon: MapPinned,
    image: '/images/feature-plan.png',
    alt: 'A paper map of Rajasthan with a route marked between cities, next to a train ticket and a phone',
  },
  {
    eyebrow: 'Track',
    title: 'Every expense, accounted for.',
    description: 'Record shared costs, select participants and see who paid for what.',
    points: ['Split equally or by exact amounts', 'Only the people who were there pay', 'Categories for stay, food, transport'],
    icon: ReceiptText,
    image: '/images/feature-track.png',
    alt: 'Friends sharing a thali meal at a rooftop café while one of them pays the bill',
  },
  {
    eyebrow: 'Settle',
    title: 'No more awkward calculations.',
    description: 'Get fair balances and simplified settlement instructions automatically.',
    points: ['Live balances for everyone', 'Fewest possible payments', 'Calculated exactly, never guessed'],
    icon: HandCoins,
    image: '/images/feature-settle.png',
    alt: 'Two friends at a train station, one showing the other a completed payment on her phone',
  },
]

export function Features() {
  return (
    <section id="features" aria-labelledby="features-title" className="scroll-mt-20 py-20 md:py-28">
      <div className="mx-auto flex max-w-6xl flex-col gap-14 px-5 md:gap-20 md:px-8">
        <SectionHeading
          id="features-title"
          eyebrow="Why TripSplit"
          title="Built for the way friends actually travel."
          description="Plans change, people join halfway, someone always pays for the cab. TripSplit keeps up."
        />

        <ul className="flex flex-col gap-16 md:gap-24">
          {FEATURES.map((feature, index) => (
            <li
              key={feature.eyebrow}
              className="grid items-center gap-7 md:grid-cols-2 md:gap-14"
            >
              <div
                className={cn(
                  'relative aspect-[4/3] overflow-hidden rounded-[1.75rem] shadow-soft',
                  index % 2 === 1 && 'md:order-2',
                )}
              >
                <Image
                  src={feature.image}
                  alt={feature.alt}
                  fill
                  sizes="(min-width: 768px) 520px, 100vw"
                  className="object-cover transition-transform duration-700 hover:scale-[1.03] motion-reduce:transition-none"
                />
              </div>
              <div className="flex flex-col gap-4">
                <div className="flex items-center gap-3">
                  <span className="flex size-11 items-center justify-center rounded-2xl bg-secondary text-secondary-foreground">
                    <feature.icon className="size-5" aria-hidden="true" />
                  </span>
                  <p className="eyebrow text-coral-ink">{feature.eyebrow}</p>
                </div>
                <h3 className="font-serif text-2xl leading-tight font-semibold text-primary text-balance md:text-4xl">
                  {feature.title}
                </h3>
                <p className="text-base leading-relaxed text-muted-foreground text-pretty md:text-lg">
                  {feature.description}
                </p>
                <ul className="mt-2 flex flex-col gap-2.5 border-t border-border pt-5">
                  {feature.points.map((point) => (
                    <li key={point} className="flex items-center gap-3 text-[0.9375rem] text-foreground">
                      <span className="size-1.5 shrink-0 rounded-full bg-coral" aria-hidden="true" />
                      {point}
                    </li>
                  ))}
                </ul>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
