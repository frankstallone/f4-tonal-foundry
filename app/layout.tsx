import type { Metadata } from 'next'
import { Roboto } from 'next/font/google'

import { AnalyticsPageView } from '@/components/analytics-page-view'
import { ThemeProvider } from '@/components/theme-provider'
import { Toaster } from '@/components/ui/sonner'

import './globals.css'

const roboto = Roboto({ subsets: ['latin'], variable: '--font-sans' })

const title = 'Tonal Foundry'
const description = 'Build color scales for your web apps or marketing sites.'
const image = {
  url: '/swatch-strips.jpg',
  width: 1200,
  height: 630,
  alt: 'Three paper swatch strips step from light to dark in blue, brown, and ochre.',
}

export const metadata: Metadata = {
  metadataBase: new URL('https://tonal.frankstall.one'),
  title,
  description,
  openGraph: { type: 'website', title, description, images: [image] },
  twitter: { card: 'summary_large_image', title, description, images: [image] },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" className={roboto.variable} suppressHydrationWarning>
      <body className="antialiased text-pretty">
        <ThemeProvider>
          <a
            href="#main"
            className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:text-sm focus:shadow-lg"
          >
            Skip to content
          </a>
          <AnalyticsPageView />
          {children}
          <Toaster position="top-center" />
        </ThemeProvider>
      </body>
    </html>
  )
}
