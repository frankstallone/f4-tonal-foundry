import { WorkspaceLoading } from '@/components/brand'
import { Suspense } from 'react'
import { DashboardClient } from '../palette-workspace'

export default function DashboardPage() {
  return (
    <Suspense fallback={<WorkspaceLoading />}>
      <DashboardClient />
    </Suspense>
  )
}
