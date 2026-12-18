import { notFound } from 'next/navigation'
import { MigrationWorkspace } from './migration-workspace'

export default function MigratePage() {
  if (
    process.env.NODE_ENV !== 'development' &&
    process.env.VERCEL_ENV !== 'preview'
  ) {
    notFound()
  }
  return <MigrationWorkspace />
}
