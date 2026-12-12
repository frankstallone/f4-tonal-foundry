'use client'

import { useEffect } from 'react'
import { Recovery } from '@/components/recovery'

export default function Error({
  error,
  retry,
}: {
  error: Error & { digest?: string }
  retry: () => void
}) {
  useEffect(() => {
    console.error(error)
  }, [error])
  return (
    <Recovery title="This view couldn’t load" retry={retry}>
      Try again or open another palette from your dashboard.
    </Recovery>
  )
}
