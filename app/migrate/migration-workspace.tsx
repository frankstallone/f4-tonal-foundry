'use client'

import { useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { Popover } from '@base-ui/react/popover'
import {
  ArrowLeft,
  CircleCheck,
  CircleAlert,
  Copy,
  Download,
  Info,
  Layers,
  SquareTerminal,
  Upload,
} from 'lucide-react'
import { toast } from 'sonner'
import { Brand } from '@/components/brand'
import { ThemeToggle } from '@/components/theme-toggle'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import workspace from '@/components/palette-workspace.module.css'
import {
  MissingSourceKeysError,
  maxImportSize,
  migratePalette,
  type Migration,
} from '@/src/lib/migrate'
import { Comparison } from './comparison'
import { Surfaces } from './surfaces'
import styles from './migration.module.css'

const recoveryPrompt = `Recover this project's current Tonal Foundry palette for the Migrate palette page. Work read-only in this project and its local Git history. Keep everything local. Do not open links, call an API, change files or include secrets.

Trace the active theme back to its source. Search stylesheets, token files, comments, docs, generation scripts and past commits for Tonal Foundry, tonal.frankstall.one, ?share=, previewUrl, anchor and supporting. Check which palette matches the current CSS. If several are plausible, ask me which one to use.

Return the first verified source you can find in one copyable block. Put the source path or commit and any differences from today's CSS outside the block.

1. The complete original Tonal Foundry preview URL with its share parameter, unchanged.
2. The intact original input JSON, CLI/API result with previewUrl or marked keys, or palette JSON from a Tonal Foundry agent prompt.
3. If the original keys are explicitly documented for every scale, assemble valid JSON following this example. Replace every example value.
{"name":"Harbor","scales":[{"name":"Ocean","anchor":"#2563eb","supporting":["#67e8f9"]}]}
Preserve all scale names, key order and exact opaque hex, OKLCH or Display P3 values. Use an empty supporting array only when the scale had no supporting keys. Omit the palette name if unknown.

Never assume 500 is the anchor or turn generated swatches into keys. If only CSS or unmarked tokens remain, report the scale names, available weights, file paths and missing key evidence. Stop there without fabricating JSON or a URL.`

const example = JSON.stringify(
  {
    name: 'Prism',
    scales: [
      { name: 'Primary', anchor: '#0070C1' },
      { name: 'Positive', anchor: '#007C00' },
      { name: 'Negative', anchor: '#D80000' },
    ],
  },
  null,
  2,
)

function review(text: string) {
  if (!text.trim()) return {}
  try {
    return { migration: migratePalette(text) }
  } catch (error) {
    return {
      missingKeys: error instanceof MissingSourceKeysError,
      error:
        error instanceof Error ? error.message : 'Unable to read the palette.',
    }
  }
}

function PaletteHelp({ note }: { note?: string }) {
  const label = note ? 'About this comparison' : 'How to recover source keys'
  return (
    <Popover.Root>
      <Popover.Trigger
        aria-label={label}
        openOnHover={!!note}
        render={
          <Button
            size="icon-sm"
            variant="ghost"
            className="text-muted-foreground"
          />
        }
      >
        <Info />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner
          side="top"
          sideOffset={8}
          collisionPadding={12}
          className="z-50"
        >
          <Popover.Popup className="w-80 max-w-[calc(100vw-24px)] rounded-lg border bg-popover p-4 text-sm text-popover-foreground shadow-lg">
            <Popover.Title className={note ? 'sr-only' : 'font-semibold'}>
              {label}
            </Popover.Title>
            {note ? (
              <Popover.Description>{note}</Popover.Description>
            ) : (
              <>
                <Popover.Description className="mt-2">
                  Swatches alone don’t tell us which colors you chose as the
                  anchor and supporting keys.
                </Popover.Description>
                <p className="mt-2">
                  Open the saved palette, choose{' '}
                  <strong>Export → Copy share link</strong>, then paste it under{' '}
                  <strong>Preview URL</strong> here.
                </p>
                <p className="mt-2">
                  You can also paste the original input JSON or a complete CLI
                  or API result.
                </p>
              </>
            )}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  )
}

function download({ updated }: Migration) {
  const file = new Blob([JSON.stringify(updated, null, 2)], {
    type: 'application/json',
  })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download =
    (updated.name.replace(/[^a-z0-9_-]+/gi, '-').toLowerCase() || 'palette') +
    '-equinox.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

async function copy(text: string, kind: 'palette' | 'prompt') {
  const prompt = kind === 'prompt'
  try {
    await navigator.clipboard.writeText(text)
    toast.success(
      prompt
        ? 'Prompt copied. Paste it into your agent in the original project.'
        : 'Updated palette copied.',
    )
  } catch {
    window.prompt(
      prompt ? 'Copy recovery prompt' : 'Copy updated palette JSON',
      text,
    )
  }
}

export function MigrationWorkspace() {
  const [tab, setTab] = useState('json')
  const [json, setJson] = useState(example)
  const [url, setUrl] = useState('')
  const [onlyAdditions, setOnlyAdditions] = useState(false)
  const [preview, setPreview] = useState(false)
  const [reading, setReading] = useState(false)
  const [fileError, setFileError] = useState('')
  const picker = useRef<HTMLInputElement>(null)
  const text = tab === 'json' ? json : url
  const result = useMemo(() => review(text), [text])
  const error = fileError || result.error
  const migration = reading || fileError ? undefined : result.migration

  async function upload(file: File) {
    if (file.size > maxImportSize) {
      setFileError('Choose a file up to 2 MB.')
      return
    }
    setReading(true)
    setFileError('')
    setTab('json')
    setJson('')
    try {
      setJson((await file.text()).replace(/\r\n?/g, '\n'))
    } catch {
      setFileError('Could not read this file. Paste your palette JSON instead.')
    } finally {
      setReading(false)
    }
  }

  return (
    <div className={workspace.surface + ' ' + styles.shell}>
      <header className={styles.header}>
        <Breadcrumb className="mr-auto min-w-0">
          <BreadcrumbList className="flex-nowrap text-base font-semibold text-foreground">
            <BreadcrumbItem className="shrink-0">
              <Brand />
            </BreadcrumbItem>
            <BreadcrumbSeparator className={styles.separator}>
              /
            </BreadcrumbSeparator>
            {migration && (
              <>
                <BreadcrumbItem className={styles.palette}>
                  <span className="truncate" title={migration.updated.name}>
                    {migration.updated.name}
                  </span>
                </BreadcrumbItem>
                <BreadcrumbSeparator className={styles.separator}>
                  /
                </BreadcrumbSeparator>
              </>
            )}
            <BreadcrumbItem className="shrink-0 whitespace-nowrap">
              <h1>
                <BreadcrumbPage className="font-semibold">
                  Migrate palette
                </BreadcrumbPage>
              </h1>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
        <ThemeToggle />
        <span aria-hidden="true" className="hidden h-5 border-l sm:block" />
        <Button
          variant="outline"
          nativeButton={false}
          render={<Link href="/dashboard" />}
        >
          Cancel
        </Button>
        <Button
          aria-label="Export palette"
          title="Download updated palette JSON"
          disabled={!migration}
          onClick={() => migration && download(migration)}
        >
          <Download />
          <span className="hidden sm:inline">Export palette</span>
        </Button>
      </header>

      <main
        id="main"
        className={styles.main}
        data-surfaces={preview}
        tabIndex={-1}
      >
        {preview && migration ? (
          <Surfaces
            migration={migration}
            back={
              <Button variant="outline" onClick={() => setPreview(false)}>
                <ArrowLeft />
                Review changes
              </Button>
            }
          />
        ) : (
          <>
            <Tabs
              className={styles.source}
              value={tab}
              onValueChange={(value) => {
                setTab(String(value))
                setFileError('')
              }}
            >
              <div className={styles.sourceBar}>
                <TabsList
                  variant="line"
                  aria-label="Palette source"
                  className={styles.tabs}
                >
                  <TabsTrigger value="json" disabled={reading}>
                    Paste JSON
                  </TabsTrigger>
                  <TabsTrigger value="url" disabled={reading}>
                    Preview URL
                  </TabsTrigger>
                </TabsList>
                <input
                  hidden
                  ref={picker}
                  type="file"
                  accept=".json,.txt,application/json,text/plain"
                  aria-label="Palette file"
                  onChange={(event) => {
                    const file = event.target.files?.[0]
                    event.target.value = ''
                    if (file) void upload(file)
                  }}
                />
                <Button
                  variant="outline"
                  disabled={reading}
                  onClick={() => picker.current?.click()}
                >
                  <Upload />
                  Upload file
                </Button>
              </div>
              <TabsContent className="relative min-h-0" value="json">
                <JsonEditor
                  text={json}
                  disabled={reading}
                  onEdit={(value) => {
                    setJson(value)
                    setFileError('')
                  }}
                />
              </TabsContent>
              <TabsContent className={styles.url} value="url">
                <label htmlFor="preview-url" className="block font-semibold">
                  Tonal Foundry preview URL
                </label>
                <Textarea
                  id="preview-url"
                  value={url}
                  onChange={(e) => {
                    setUrl(e.target.value)
                    setFileError('')
                  }}
                  spellCheck={false}
                  autoCapitalize="off"
                  placeholder="https://tonal.frankstall.one/dashboard?share=…"
                  className="mt-3 min-h-32 break-all font-mono"
                />
                <p className="mt-3 text-muted-foreground">
                  The link is decoded in this browser. No request is sent.
                </p>
              </TabsContent>
              <div
                role="status"
                className={styles.sourceStatus}
                data-dev={process.env.NODE_ENV === 'development'}
              >
                {migration ? (
                  <>
                    <span className={styles.valid}>
                      <CircleCheck size={15} />
                      Valid palette
                    </span>
                    {migration.note && <PaletteHelp note={migration.note} />}
                  </>
                ) : !fileError && result.missingKeys ? (
                  <span className="flex items-center gap-1 font-medium text-destructive">
                    {error}
                    <PaletteHelp />
                  </span>
                ) : error ? (
                  <span className="flex items-start gap-2 text-destructive">
                    <CircleAlert size={16} className="mt-px shrink-0" />
                    {error}
                  </span>
                ) : reading ? (
                  'Reading file…'
                ) : (
                  'Your palette stays in this browser.'
                )}
                <div className={styles.sourceActions}>
                  {!reading &&
                    (tab !== 'json' || json !== example || error) && (
                      <Button
                        variant="link"
                        size="sm"
                        className="p-0"
                        onClick={() => {
                          setTab('json')
                          setJson(example)
                          setFileError('')
                        }}
                      >
                        Use example
                      </Button>
                    )}
                  <Button
                    variant="outline"
                    size="sm"
                    title="Ask your agent to find the original palette in your project"
                    onClick={() => copy(recoveryPrompt, 'prompt')}
                  >
                    <SquareTerminal />
                    Copy recovery prompt
                  </Button>
                </div>
              </div>
            </Tabs>

            <section className={styles.review} aria-label="Palette comparison">
              <div className={styles.reviewBar}>
                <h2>Review changes</h2>
                <Button
                  variant="outline"
                  disabled={!migration}
                  onClick={() => setPreview(true)}
                >
                  <Layers />
                  Preview surfaces
                </Button>
                <label className="flex items-center gap-3 whitespace-nowrap">
                  Only additions
                  <Switch
                    checked={onlyAdditions}
                    disabled={!migration}
                    onCheckedChange={setOnlyAdditions}
                  />
                </label>
              </div>
              {migration ? (
                <Comparison
                  migration={migration}
                  onlyAdditions={onlyAdditions}
                />
              ) : (
                <p className="m-auto max-w-md px-6 text-center text-muted-foreground">
                  Paste a Tonal Foundry CLI or API result, the original palette
                  input, or a preview link to compare swatches.
                </p>
              )}
              <div className={styles.reviewStatus}>
                {migration && <Summary migration={migration} />}
                <Button
                  variant="outline"
                  disabled={!migration}
                  onClick={() =>
                    migration &&
                    copy(JSON.stringify(migration.updated, null, 2), 'palette')
                  }
                  className="ml-auto"
                >
                  <Copy />
                  Copy JSON
                </Button>
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  )
}

function Summary({ migration }: { migration: Migration }) {
  const additions = migration.scales.reduce((n, s) => n + s.added.length, 0)
  const changes = migration.scales.reduce((n, s) => n + s.changed.length, 0)
  const count = migration.scales.length
  return (
    <span role="status">
      {additions === 0 && changes === 0 ? (
        'Palette is up to date'
      ) : (
        <>
          {additions} new {additions === 1 ? 'swatch' : 'swatches'}
          {changes > 0 && (
            <strong className={styles.changed}> · {changes} changed</strong>
          )}{' '}
          across {count} {count === 1 ? 'scale' : 'scales'}
        </>
      )}
    </span>
  )
}

// Keep a native text editor for selection, keyboard navigation and undo.
// Its read-only backdrop uses escaped React text nodes for JSON strings.
function JsonEditor({
  text,
  disabled,
  onEdit,
}: {
  text: string
  disabled: boolean
  onEdit: (value: string) => void
}) {
  const lines = useRef<HTMLPreElement>(null)
  const code = useRef<HTMLPreElement>(null)
  const highlighted = useMemo(() => {
    if (text.length > 100_000) return null
    return text.split(/("(?:[^"\\\n]|\\.)*"\s*:?)/g).map((part, i) =>
      i % 2 ? (
        <span
          key={i}
          className={part.endsWith(':') ? styles.key : styles.value}
        >
          {part}
        </span>
      ) : (
        part
      ),
    )
  }, [text])
  return (
    <div className={styles.editor}>
      <pre ref={lines} aria-hidden="true">
        {highlighted &&
          text
            .split('\n')
            .map((_, i) => i + 1)
            .join('\n')}
      </pre>
      <pre ref={code} aria-hidden="true">
        {highlighted} {/* Keep a trailing empty line in the scroll range. */}
      </pre>
      <textarea
        aria-label="Palette JSON"
        disabled={disabled}
        wrap="off"
        spellCheck={false}
        autoCapitalize="off"
        autoComplete="off"
        data-highlighted={!!highlighted}
        placeholder="Paste palette JSON here"
        onPaste={(e) => {
          if (
            text === example &&
            /^\s*(?:\{|https?:)/i.test(e.clipboardData.getData('text/plain')) &&
            e.currentTarget.selectionStart === e.currentTarget.selectionEnd
          ) {
            e.currentTarget.select()
          }
        }}
        value={text}
        onChange={(e) => onEdit(e.target.value)}
        onScroll={({ currentTarget }) => {
          if (lines.current) lines.current.scrollTop = currentTarget.scrollTop
          if (code.current) {
            code.current.scrollTop = currentTarget.scrollTop
            code.current.scrollLeft = currentTarget.scrollLeft
          }
        }}
      />
    </div>
  )
}
