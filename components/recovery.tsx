'use client'

import Link from 'next/link'
import { ArrowLeft, CircleAlert, RotateCw, SearchX } from 'lucide-react'
import { Brand } from '@/components/brand'
import { ThemeToggle } from '@/components/theme-toggle'
import { Button } from '@/components/ui/button'
import styles from './palette-workspace.module.css'

export function Recovery({
  title,
  children,
  retry,
}: {
  title: string
  children: React.ReactNode
  retry?: () => void
}) {
  const Icon = retry ? CircleAlert : SearchX
  return (
    <div className={styles.surface}>
      <header className={styles.toolbar}>
        <Brand />
        <div className="ml-auto">
          <ThemeToggle />
        </div>
      </header>
      <main id="main" tabIndex={-1} className={styles.recovery}>
        <div className="m-auto max-w-lg">
          <div className={styles.missingSwatch} aria-hidden="true">
            {['100', '200', '350', '500', '650', '800', '900'].map((weight) =>
              weight === '500' ? (
                <span key={weight}>
                  <Icon size={21} />
                </span>
              ) : (
                <i
                  key={weight}
                  style={{
                    background:
                      'var(--prism-' +
                      (retry ? 'negative' : 'primary') +
                      '-' +
                      weight +
                      ')',
                  }}
                />
              ),
            )}
          </div>
          <h1>{title}</h1>
          <p>{children}</p>
          <div className="flex flex-wrap justify-center gap-3">
            {retry && (
              <Button onClick={retry} size="lg">
                <RotateCw />
                Try again
              </Button>
            )}
            <Button
              size="lg"
              variant={retry ? 'outline' : 'default'}
              nativeButton={false}
              role="link"
              render={
                retry ? <a href="/dashboard" /> : <Link href="/dashboard" />
              }
            >
              <ArrowLeft />
              Back to dashboard
            </Button>
          </div>
        </div>
      </main>
    </div>
  )
}
