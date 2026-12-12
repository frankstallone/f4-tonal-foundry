import Link from 'next/link'
import styles from './palette-workspace.module.css'

export function Brand() {
  return (
    <Link
      href="/dashboard"
      className={styles.brand}
      aria-label="Tonal Foundry dashboard"
    >
      <span
        aria-hidden="true"
        className="size-[21px] shrink-0 bg-current mask-[url('/tone-gauge.svg')] mask-contain mask-no-repeat"
      />
      <span>Tonal Foundry</span>
    </Link>
  )
}

export function WorkspaceLoading() {
  return (
    <div className={styles.surface}>
      <header className={styles.toolbar}>
        <Brand />
      </header>
      <main id="main" tabIndex={-1} className="m-auto text-muted-foreground">
        <p role="status">Loading palette…</p>
      </main>
    </div>
  )
}
