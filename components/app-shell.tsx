'use client'

import { useId, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Dialog } from '@base-ui/react/dialog'
import { BookOpenIcon, PanelLeftIcon, XIcon } from 'lucide-react'

import { ThemeToggle } from '@/components/theme-toggle'
import { TonalGuide } from '@/components/tonal-guide'
import { Button } from '@/components/ui/button'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import { Sidebar, SidebarFooter, SidebarHeader } from '@/components/ui/sidebar'

const appName = 'Tonal Foundry'
const desktopSidebarQuery = '(min-width: 48rem)'

function SidebarBrand() {
  return (
    <span className="flex items-baseline gap-2 text-lg font-semibold">
      <span
        aria-hidden="true"
        className="size-[1cap] shrink-0 bg-current mask-[url('/tone-gauge.svg')] mask-contain mask-bottom mask-no-repeat"
      />
      {appName}
    </span>
  )
}

function subscribeToSidebarBreakpoint(onChange: () => void) {
  const media = window.matchMedia(desktopSidebarQuery)
  media.addEventListener('change', onChange)
  return () => media.removeEventListener('change', onChange)
}

type AppShellProps = {
  title: string
  actions?: ReactNode
  sidebar: ReactNode
  children: ReactNode
}

export function AppShell({ title, actions, sidebar, children }: AppShellProps) {
  const isDesktop = useSyncExternalStore(
    subscribeToSidebarBreakpoint,
    () => window.matchMedia(desktopSidebarQuery).matches,
    () => true,
  )
  const [guideOpen, setGuideOpen] = useState(false)
  const guideId = useId()

  const guideTrigger = (
    <Button
      variant="outline"
      size="sm"
      className="h-auto min-h-8 min-w-0 flex-1 justify-start text-start whitespace-normal"
      aria-expanded={guideOpen}
      aria-controls={guideId}
      onClick={() => setGuideOpen((open) => !open)}
    >
      <BookOpenIcon aria-hidden="true" />
      Tonal categories
    </Button>
  )

  const sidebarIcon = (
    <PanelLeftIcon aria-hidden="true" className="rtl:rotate-180" />
  )

  return (
    <Collapsible
      defaultOpen
      className="flex min-h-dvh bg-muted text-foreground"
    >
      {isDesktop && (
        <CollapsibleContent
          keepMounted
          render={<Sidebar className="sticky top-0 self-start max-md:hidden" />}
          aria-label={appName}
        >
          <SidebarHeader>
            <p>
              <SidebarBrand />
            </p>
          </SidebarHeader>
          {sidebar}
          <SidebarFooter>
            {guideTrigger}
            <ThemeToggle />
          </SidebarFooter>
        </CollapsibleContent>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex min-h-14 flex-wrap items-center gap-2 border-b bg-sidebar px-4 py-2 sm:px-6">
          {isDesktop ? (
            <CollapsibleTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="aria-expanded:not-hover:bg-transparent max-md:hidden"
                />
              }
              aria-label="Toggle sidebar"
              title="Toggle sidebar"
            >
              {sidebarIcon}
            </CollapsibleTrigger>
          ) : (
            <Dialog.Root>
              <Dialog.Trigger
                render={
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="touch-target aria-expanded:not-hover:bg-transparent"
                  />
                }
                aria-label="Open sidebar"
              >
                {sidebarIcon}
              </Dialog.Trigger>
              <Dialog.Portal>
                <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/25" />
                <Dialog.Popup
                  render={
                    <Sidebar className="fixed inset-y-0 start-0 z-50 max-w-[calc(100%-3rem)] outline-none" />
                  }
                >
                  <SidebarHeader>
                    <Dialog.Title>
                      <SidebarBrand />
                    </Dialog.Title>
                    <Dialog.Close
                      render={
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          className="touch-target"
                        />
                      }
                      aria-label="Close sidebar"
                    >
                      <XIcon aria-hidden="true" />
                    </Dialog.Close>
                  </SidebarHeader>
                  {sidebar}
                  <SidebarFooter>
                    <Dialog.Close render={guideTrigger} />
                    <ThemeToggle />
                  </SidebarFooter>
                </Dialog.Popup>
              </Dialog.Portal>
            </Dialog.Root>
          )}
          {actions ? (
            <div className="ms-auto flex min-w-0 flex-wrap items-center gap-2">
              {actions}
            </div>
          ) : null}
        </header>
        <main id="main" tabIndex={-1} className="flex-1 scroll-mt-28">
          <h1 className="sr-only">{title}</h1>
          {children}
        </main>
        <section
          id={guideId}
          aria-label="Tonal categories"
          hidden={!guideOpen}
          className="sticky bottom-0 z-20 max-h-[60dvh] overflow-y-auto border-t border-sidebar-border bg-sidebar px-4 py-3 text-sidebar-foreground sm:px-6"
        >
          {guideOpen && <TonalGuide />}
        </section>
      </div>
    </Collapsible>
  )
}
