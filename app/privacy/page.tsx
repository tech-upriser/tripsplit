import type { Metadata } from 'next'

import { LegalPage } from '@/components/shared/legal-page'
import { siteConfig } from '@/lib/site-config'

export const metadata: Metadata = { title: 'Privacy Policy — TripSplit' }

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy">
      <p>
        TripSplit collects only the information needed to run your group trips — your name, email address, trip
        itineraries, shared expenses and recorded settlements.
      </p>
      <p>
        Trip details are visible only to the people who create or join that trip. We never sell your personal
        information, and TripSplit never collects bank credentials or payment card details.
      </p>
      <p>
        To request a copy or deletion of your account data, email{' '}
        <a href={`mailto:${siteConfig.contactEmail}`} className="font-medium text-primary underline underline-offset-4">
          {siteConfig.contactEmail}
        </a>
        .
      </p>
    </LegalPage>
  )
}
