import type { Metadata } from 'next'

import { LegalPage } from '@/components/shared/legal-page'
import { siteConfig } from '@/lib/site-config'

export const metadata: Metadata = { title: 'Terms — TripSplit' }

export default function TermsPage() {
  return (
    <LegalPage title="Terms">
      <p>
        TripSplit helps groups plan multi-stop itineraries, record shared expenses and calculate simplified
        repayments. TripSplit is a record-keeping tool and never holds, processes or transfers money.
      </p>
      <p>
        You are responsible for the accuracy of the expenses and repayments you log and for settling balances directly
        with your travel companions. Please only invite people you know to your trips.
      </p>
      <p>
        Questions or feedback? Contact{' '}
        <a href={`mailto:${siteConfig.contactEmail}`} className="font-medium text-primary underline underline-offset-4">
          {siteConfig.contactEmail}
        </a>
        .
      </p>
    </LegalPage>
  )
}
