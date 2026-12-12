import { WorkspaceLoading } from '@/components/brand'
import { Suspense } from 'react'
import DashboardClient from './dashboard-client'

export default function DashboardPage() {
  return (
    <Suspense fallback={<WorkspaceLoading />}>
      <DashboardClient />
    </Suspense>
  )
}
