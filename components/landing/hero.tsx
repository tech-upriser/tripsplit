import { ArrowRight, Check } from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'

import { AuthCtaButton } from '@/components/auth/auth-cta-button'
import { MemberAvatarStack } from '@/components/shared/member-avatar'
import { buttonVariants } from '@/components/ui/button'
import { DEMO_TRIP } from '@/lib/demo/rajasthan-trip'
import { formatMoney } from '@/lib/format'
import { siteConfig } from '@/lib/site-config'
import { cn } from '@/lib/utils'

export function Hero() {
  const { settlement, currency, members } = DEMO_TRIP

  return (
    <section aria-labelledby="hero-title" className="relative overflow-hidden">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 pt-8 pb-14 md:px-8 md:pt-14 lg:grid-cols-[1.05fr_1fr] lg:items-center lg:gap-14 lg:pb-24">
        <div className="flex flex-col gap-6 animate-in fade-in slide-in-from-bottom-3 duration-700 motion-reduce:animate-none">
          <p className="eyebrow flex items-center gap-2 text-primary/80">
            <span className="size-1.5 rounded-full bg-coral" aria-hidden="true" />
            Group travel, sorted
          </p>
          <h1
            id="hero-title"
            className="font-serif text-[2.6rem] leading-[1.05] font-semibold tracking-tight text-primary text-balance sm:text-6xl lg:text-[4.25rem]"
          >
            Good trips. Great memories.{' '}
            <span className="italic text-coral-ink">Zero money drama.</span>
          </h1>
          <p className="max-w-lg text-base leading-relaxed text-muted-foreground text-pretty md:text-lg">
            Plan your adventures, share expenses and settle everything fairly. All your group trips,
            together in one place.
          </p>
          <div className="flex flex-col gap-3 sm:flex-row">
            {siteConfig.demoPreviewMode ? (
              <Link
                href="/home?preview=trips"
                className={cn(buttonVariants({ size: 'touch' }), 'h-12 px-6 text-base')}
              >
                Get Started — It&apos;s Free
                <ArrowRight data-icon="inline-end" aria-hidden="true" />
              </Link>
            ) : (
              <AuthCtaButton mode="signup" size="touch" className="h-12 px-6 text-base">
                Get Started — It&apos;s Free
                <ArrowRight data-icon="inline-end" aria-hidden="true" />
              </AuthCtaButton>
            )}
            <a
              href="#join"
              className={cn(
                buttonVariants({ variant: 'outline', size: 'touch' }),
                'h-12 px-6 text-base text-primary',
              )}
            >
              Join an Existing Trip
            </a>
          </div>
          <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
            {['Free for every group', 'Fair to late joiners', 'Fewest payments to settle'].map((item) => (
              <li key={item} className="flex items-center gap-1.5">
                <Check className="size-4 text-success" aria-hidden="true" />
                {item}
              </li>
            ))}
          </ul>
        </div>

        <div className="relative animate-in fade-in zoom-in-95 duration-1000 motion-reduce:animate-none">
          <div className="relative aspect-[4/5] overflow-hidden rounded-[2rem] shadow-lift sm:aspect-[5/4] lg:aspect-[4/5]">
            <Image
              src="/images/hero-friends-rajasthan.png"
              alt="Four friends laughing as they walk along the ramparts of a hilltop fort in Rajasthan at golden hour"
              fill
              priority
              sizes="(min-width: 1024px) 520px, 100vw"
              className="object-cover object-[50%_60%]"
            />
          </div>

          <div className="absolute -bottom-6 left-4 right-4 flex items-center gap-3 rounded-2xl border border-border bg-card/95 p-3.5 shadow-lift backdrop-blur sm:left-auto sm:right-6 sm:w-80">
            <MemberAvatarStack
              names={members.slice(0, 3).map((m) => m.name)}
              avatarClassName="size-8"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-foreground">
                {settlement.from} pays {settlement.to} {formatMoney(settlement.amount, currency)}
              </p>
              <p className="text-xs text-muted-foreground">Only one payment left to settle</p>
            </div>
            <span className="rounded-full bg-secondary px-2.5 py-1 text-xs font-semibold text-secondary-foreground">
              Fair
            </span>
          </div>
        </div>
      </div>
    </section>
  )
}
