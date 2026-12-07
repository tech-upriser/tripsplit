import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import { DM_Sans, Playfair_Display } from 'next/font/google'

import { AuthDialogProvider } from '@/components/auth/auth-dialog-provider'
import { Toaster } from '@/components/ui/sonner'
import './globals.css'

const dmSans = DM_Sans({
  subsets: ['latin'],
  variable: '--font-dm-sans',
  display: 'swap',
})

const playfair = Playfair_Display({
  subsets: ['latin'],
  variable: '--font-playfair',
  display: 'swap',
})

export const metadata: Metadata = {
  title: 'TripSplit — Plan group trips and settle expenses fairly',
  description:
    'Plan multi-stop group trips, track shared expenses as you travel and settle everything fairly with simplified payments. Built for friends who travel together.',
  applicationName: 'TripSplit',
  openGraph: {
    title: 'TripSplit — Plan group trips and settle expenses fairly',
    description:
      'Plan multi-stop group trips, track shared expenses as you travel and settle everything fairly with simplified payments.',
  },
  icons: {
    icon: '/icon.svg',
    apple: '/apple-icon.png',
  },
}

export const viewport: Viewport = {
  colorScheme: 'light',
  themeColor: '#F8F7F2',
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="en"
      className={`${dmSans.variable} ${playfair.variable} bg-background`}
    >
      <body className="font-sans antialiased">
        <AuthDialogProvider>{children}</AuthDialogProvider>
        <Toaster theme="light" position="top-center" />
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}
