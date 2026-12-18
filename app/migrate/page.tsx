import type { Metadata } from 'next'
import { MigrationWorkspace } from './migration-workspace'

export const metadata: Metadata = {
  title: 'Migrate palette · Tonal Foundry',
  description:
    'Compare existing palette colors and add missing shadow weights from CSS, JSON or a preview link.',
}

export default function MigratePage() {
  return <MigrationWorkspace />
}
