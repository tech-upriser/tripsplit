import { Calculator, Send, WalletCards, type LucideIcon } from 'lucide-react'

import { SectionHeading } from '@/components/shared/section-heading'

const STEPS: { title: string; description: string; icon: LucideIcon }[] = [
  {
    title: 'Create your trip and invite your friends.',
    description: 'Name the trip, add your stops and share a link or six-character code with the group.',
    icon: Send,
  },
  {
    title: 'Travel together and track shared expenses.',
    description: 'Anyone can log a cost in seconds and choose exactly who it was for.',
    icon: WalletCards,
  },
  {
    title: 'Let TripSplit calculate who owes whom.',
    description: 'At the end, get a short list of payments that squares everyone up fairly.',
    icon: Calculator,
  },
]

export function HowItWorks() {
  return (
    <section
      id="how-it-works"
      aria-labelledby="how-title"
      className="scroll-mt-20 bg-surface-strong py-20 text-surface-strong-foreground md:py-28"
    >
      <div className="mx-auto flex max-w-6xl flex-col gap-14 px-5 md:px-8">
        <SectionHeading
          id="how-title"
          tone="inverse"
          eyebrow="How it works"
          title="Three stops from plan to paid up."
        />

        <ol className="relative grid gap-10 md:grid-cols-3 md:gap-8">
          <span
            aria-hidden="true"
            className="absolute top-0 bottom-0 left-[1.4rem] border-l-2 border-dotted border-ivory/30 md:top-[1.4rem] md:right-[16%] md:bottom-auto md:left-[16%] md:border-t-2 md:border-l-0"
          />
          {STEPS.map((step, index) => (
            <li key={step.title} className="relative flex gap-5 md:flex-col md:items-center md:text-center">
              <span className="relative flex size-11 shrink-0 items-center justify-center rounded-full bg-coral font-serif text-lg font-semibold text-forest ring-8 ring-surface-strong">
                {index + 1}
              </span>
              <div className="flex flex-col gap-2 pt-1.5 md:pt-0">
                <step.icon className="size-5 text-sage md:mx-auto" aria-hidden="true" />
                <h3 className="font-serif text-xl leading-snug font-semibold text-ivory text-balance">
                  {step.title}
                </h3>
                <p className="text-[0.9375rem] leading-relaxed text-ivory/75 text-pretty">{step.description}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
