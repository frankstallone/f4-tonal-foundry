'use client'

import { useId, useRef, useState } from 'react'
import {
  CalendarDays,
  ChevronRight,
  CircleDashed,
  FolderClosed,
  Layers,
  PanelRight,
  Pencil,
  SquareDashed,
  Trash2,
  UserRound,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { Brand } from '@/components/brand'
import {
  AlertDialogAction,
  AlertDialogFooter,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import type { WeightValue } from '@/src/engine/constants'
import styles from './comparison.module.css'

const stacks = [
  { name: 'Original', weights: ['950', '900', '850', '800'] },
  { name: 'Extended', weights: ['975', '950', '925', '900'] },
] as const satisfies readonly {
  name: string
  weights: readonly WeightValue[]
}[]
const layers = ['Page', 'Card', 'Sheet', 'Alert dialog']
const stages = [
  { name: 'Project', icon: SquareDashed },
  { name: 'Sheet', icon: PanelRight },
  { name: 'Alert dialog', icon: Layers },
] as const
type Stage = (typeof stages)[number]['name']
type Scale = { name: string; colors: Record<string, string> }
const initialProject = {
  name: 'Wayfinder',
  description: 'Plan and publish trail maps for the Pacific Northwest.',
}

export function Comparison({ scales }: { scales: Scale[] }) {
  const [scaleName, setScaleName] = useState('neutral')
  const [stage, setStage] = useState<Stage>('Project')
  const [borders, setBorders] = useState(false)
  const [visible, setVisible] = useState('Extended')
  const [project, setProject] = useState(initialProject)
  const [draft, setDraft] = useState(project)
  const scale = scales.find((s) => s.name === scaleName)!
  const activeLayer = stages.findIndex((s) => s.name === stage) + 1

  function show(next: Stage) {
    if (stage === 'Project') setDraft(project)
    setStage(next)
  }

  return (
    <main id="main" className={'dark ' + styles.demo} data-borders={borders}>
      <header className={styles.header}>
        <Brand />
        <span aria-hidden="true" className="text-zinc-500">
          /
        </span>
        <h1>Dark elevation</h1>
      </header>
      <div className={styles.toolbar}>
        <div className="flex items-center gap-3">
          <span id="scale-label">Prism scale</span>
          <Select value={scaleName} onValueChange={(v) => v && setScaleName(v)}>
            <SelectTrigger
              aria-labelledby="scale-label"
              className="w-40 capitalize"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent
              alignItemWithTrigger={false}
              className="dark min-w-40"
            >
              {scales.map(({ name, colors }) => (
                <SelectItem key={name} value={name} className="capitalize">
                  <span
                    className="size-3 rounded-full"
                    style={{ backgroundColor: colors['500'] }}
                  />
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className={styles.segment} role="group" aria-label="Preview stage">
          {stages.map(({ name, icon: Icon }) => (
            <Button
              key={name}
              variant="ghost"
              size="sm"
              aria-pressed={stage === name}
              onClick={() => show(name)}
            >
              <Icon />
              {name}
            </Button>
          ))}
        </div>
        <label className="flex items-center gap-2">
          <Switch checked={borders} onCheckedChange={setBorders} /> Borders
        </label>
      </div>
      <div className={styles.mobile} role="group" aria-label="Weight set">
        {stacks.map(({ name }) => (
          <Button
            key={name}
            variant="ghost"
            aria-pressed={visible === name}
            onClick={() => setVisible(name)}
          >
            {name}
          </Button>
        ))}
      </div>
      <div className={styles.comparison}>
        {stacks.map(({ name, weights }) => {
          const colors = weights.map((w) => scale.colors[w])
          return (
            <section
              key={name}
              aria-label={name}
              data-visible={visible === name}
            >
              <h2>{name}</h2>
              <ProjectScene
                colors={colors}
                stage={stage}
                show={show}
                project={project}
                draft={draft}
                setDraft={setDraft}
                save={() => {
                  const saved = { ...draft, name: draft.name.trim() }
                  setProject(saved)
                }}
              />
              <dl className={styles.legend}>
                {weights.map((weight, i) => (
                  <div key={weight} data-active={i <= activeLayer}>
                    <dt>{layers[i]}</dt>
                    <dd>
                      <span style={{ backgroundColor: colors[i] }} />
                      {weight}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          )
        })}
      </div>
    </main>
  )
}

type Project = typeof initialProject

// Keep the overlays inside each preview so the other scene and controls
// stay interactive. A document-level modal would trap focus in one copy.
function ProjectScene({
  colors,
  stage,
  show,
  project,
  draft,
  setDraft,
  save,
}: {
  colors: string[]
  stage: Stage
  show: (stage: Stage) => void
  project: Project
  draft: Project
  setDraft: (value: Project) => void
  save: () => void
}) {
  const [page, card, sheet, alert] = colors
  const id = useId()
  const scene = useRef<HTMLDivElement>(null)
  const editing = stage !== 'Project'
  const confirming = stage === 'Alert dialog'
  function move(next: Stage) {
    show(next)
    const target = next === 'Sheet' && !confirming ? 'Close' : next
    requestAnimationFrame(() =>
      scene.current
        ?.querySelector<HTMLElement>('[data-focus="' + target + '"]')
        ?.focus(),
    )
  }

  return (
    <div
      className={styles.scene}
      style={{ backgroundColor: page }}
      ref={scene}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && editing)
          move(confirming ? 'Sheet' : 'Project')
      }}
    >
      <div inert={editing} className={styles.project}>
        <div className="flex items-center gap-2 text-sm text-zinc-400">
          <FolderClosed size={16} /> Projects <ChevronRight size={14} />{' '}
          <span className="truncate text-zinc-200">{project.name}</span>
        </div>
        <Card className={styles.card} style={{ backgroundColor: card }}>
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-medium">Project details</h3>
            <Button
              size="sm"
              variant="outline"
              data-focus="Project"
              onClick={() => move('Sheet')}
            >
              <Pencil />
              Edit
            </Button>
          </div>
          <div>
            <p className="truncate text-2xl font-semibold tracking-tight">
              {project.name}
            </p>
            <p className="mt-1 line-clamp-2 text-zinc-300 wrap-anywhere">
              {project.description}
            </p>
          </div>
          <dl className={styles.details}>
            <dt>
              <CircleDashed />
              Status
            </dt>
            <dd>In progress</dd>
            <dt>
              <UserRound />
              Owner
            </dt>
            <dd>Alex Morgan</dd>
            <dt>
              <CalendarDays />
              Due date
            </dt>
            <dd>Mar 12, 2027</dd>
          </dl>
        </Card>
      </div>
      {editing && (
        <aside
          role="dialog"
          aria-labelledby={id + '-edit'}
          inert={confirming}
          className={styles.sheet}
          style={{ backgroundColor: sheet }}
        >
          <div className="flex items-center justify-between">
            <h3 id={id + '-edit'} className="text-lg font-medium">
              Edit project
            </h3>
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label="Close sheet"
              data-focus="Close"
              onClick={() => move('Project')}
            >
              <X />
            </Button>
          </div>
          <label>
            Project name
            <Input
              value={draft.name}
              maxLength={48}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            />
          </label>
          <label>
            Description
            <Textarea
              rows={3}
              maxLength={160}
              value={draft.description}
              onChange={(e) =>
                setDraft({ ...draft, description: e.target.value })
              }
            />
          </label>
          <Button
            className="mt-auto"
            disabled={!draft.name.trim()}
            onClick={() => {
              move('Project')
              save()
            }}
          >
            Save changes
          </Button>
          <Button
            variant="ghost"
            className="text-red-300"
            data-focus="Sheet"
            onClick={() => move('Alert dialog')}
          >
            <Trash2 />
            Delete project
          </Button>
        </aside>
      )}
      {confirming && (
        <div
          role="alertdialog"
          aria-labelledby={id + '-title'}
          aria-describedby={id + '-description'}
          className={styles.alert}
          style={{ backgroundColor: alert }}
        >
          <h3
            id={id + '-title'}
            className="text-lg font-semibold tracking-tight"
          >
            Delete project?
          </h3>
          <p
            id={id + '-description'}
            className="mt-2 text-sm text-zinc-300 wrap-anywhere"
          >
            This would permanently delete {project.name} and all its maps. No
            data will be removed in this demo.
          </p>
          <AlertDialogFooter className="mt-6 flex-row justify-end">
            <Button
              variant="outline"
              data-focus="Alert dialog"
              onClick={() => move('Sheet')}
            >
              Cancel
            </Button>
            <AlertDialogAction
              className="bg-red-700 text-white hover:bg-red-800"
              onClick={() => {
                move('Project')
                toast('Demo complete. Your project is unchanged.')
              }}
            >
              Delete project
            </AlertDialogAction>
          </AlertDialogFooter>
        </div>
      )}
    </div>
  )
}
