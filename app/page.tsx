import { Features } from '@/components/landing/features'
import { Hero } from '@/components/landing/hero'
import { HowItWorks } from '@/components/landing/how-it-works'
import { JoinTrip } from '@/components/landing/join-trip'
import { ProductPreview } from '@/components/landing/product-preview'
import { SiteFooter } from '@/components/landing/site-footer'
import { SiteHeader } from '@/components/landing/site-header'

export default function HomePage() {
  return (
    <>
      <SiteHeader />
      <main>
        <Hero />
        <ProductPreview />
        <Features />
        <HowItWorks />
        <JoinTrip />
      </main>
      <SiteFooter />
    </>
  )
}
