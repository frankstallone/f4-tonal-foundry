'use client'

// These routes prefetch each other. One client entry lets Next share the
// workspace code without two overlapping chunks or a JS round trip after
// the route response. Only the requested page mounts and reads storage.
export { default as DashboardClient } from './dashboard/dashboard-client'
export { default as PaletteEditor } from './palettes/[id]/edit/palette-editor'
