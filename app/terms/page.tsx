import type { Metadata } from 'next'

import { LegalPage } from '@/components/shared/legal-page'
import { siteConfig } from '@/lib/site-config'

export const metadata: Metadata = { title: 'Terms — TripSplit' }

export default function TermsPage() {
  return (
    <LegalPage title="Terms">
      <p>
        TripSplit is in early development. Our terms of service will be published here before accounts and trips
        become available.
      </p>
      <p>
        For anything urgent, contact{' '}
        <a href={`mailto:${siteConfig.contactEmail}`} className="font-medium text-primary underline underline-offset-4">
          {siteConfig.contactEmail}
        </a>
        .
      </p>
    </LegalPage>
  )
}
