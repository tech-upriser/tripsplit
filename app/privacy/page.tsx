import type { Metadata } from 'next'

import { LegalPage } from '@/components/shared/legal-page'
import { siteConfig } from '@/lib/site-config'

export const metadata: Metadata = { title: 'Privacy Policy — TripSplit' }

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy">
      <p>
        TripSplit is in early development and does not yet collect accounts, trips or expense data. Our full privacy
        policy will be published here before sign-up opens.
      </p>
      <p>
        Questions in the meantime? Email{' '}
        <a href={`mailto:${siteConfig.contactEmail}`} className="font-medium text-primary underline underline-offset-4">
          {siteConfig.contactEmail}
        </a>
        .
      </p>
    </LegalPage>
  )
}
