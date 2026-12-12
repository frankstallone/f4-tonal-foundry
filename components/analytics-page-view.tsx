'use client'

import { useEffect, useRef } from 'react'
import { usePathname } from 'next/navigation'

import { measure, type AnalyticsPage } from '@/src/lib/analytics'

export function AnalyticsPageView() {
  const pathname = usePathname()
  const page =
    pathname === '/dashboard'
      ? 'dashboard'
      : /^\/palettes\/[^/]+\/edit$/.test(pathname)
        ? 'editor'
        : null
  const previous = useRef<AnalyticsPage | null>(null)
  useEffect(() => {
    if (page && page !== previous.current) measure('page_view', page)
    previous.current = page
  }, [page])
  return null
}
