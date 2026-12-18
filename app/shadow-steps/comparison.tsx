'use client'

import { useId, useRef, useState, type CSSProperties } from 'react'
import { Tooltip } from '@base-ui/react/tooltip'
import {
  CalendarDays,
  ChevronRight,
  CircleDashed,
  FolderClosed,
  Info,
  Layers,
  PanelRight,
  Pencil,
  RotateCcw,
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
import { weights, type WeightValue } from '@/src/engine/constants'
import styles from './comparison.module.css'

const stages = [
  { name: 'Project', icon: SquareDashed },
  { name: 'Sheet', icon: PanelRight },
  { name: 'Alert dialog', icon: Layers },
] as const
type Stage = (typeof stages)[number]['name']
const placements = [
  'None',
  'Around card',
  'Inside card',
  'Inside sheet',
] as const
type Placement = (typeof placements)[number]
type Layer = 'Page' | 'Card' | 'Sheet' | 'Alert dialog' | 'Container'
const layerOrder: Record<Placement, Layer[]> = {
  None: ['Page', 'Card', 'Sheet', 'Alert dialog'],
  'Around card': ['Page', 'Container', 'Card', 'Sheet', 'Alert dialog'],
  'Inside card': ['Page', 'Card', 'Container', 'Sheet', 'Alert dialog'],
  'Inside sheet': ['Page', 'Card', 'Sheet', 'Container', 'Alert dialog'],
}
type Stack = Record<Layer, WeightValue>
type Scale = {
  name: string
  chip: string
  surfaces: Record<
    string,
    { color: string; control: string; border: string; outline: string }
  >
}
const darkWeights = weights.filter((w) => w >= '650')
const stacks = ['Original', 'Extended'] as const
type StackName = (typeof stacks)[number]
const emptyOverrides: Record<StackName, Partial<Stack>> = {
  Original: {},
  Extended: {},
}
const defaults: Record<StackName, Stack> = {
  Original: {
    Page: '950',
    Card: '900',
    Sheet: '850',
    'Alert dialog': '800',
    Container: '850',
  },
  Extended: {
    Page: '975',
    Card: '950',
    Sheet: '925',
    'Alert dialog': '900',
    Container: '925',
  },
}
const initialProject = {
  name: 'Wayfinder',
  description: 'Plan and publish trail maps for the Pacific Northwest.',
}

function SurfaceScopeHelp() {
  const [open, setOpen] = useState(false)
  const descriptionId = useId()
  return (
    <Tooltip.Root open={open} onOpenChange={setOpen}>
      <Tooltip.Trigger
        aria-label="About surface scopes"
        aria-describedby={open ? descriptionId : undefined}
        delay={200}
        closeOnClick={false}
        onClick={() => setOpen(true)}
        render={
          <Button variant="ghost" size="icon-xs" className="text-zinc-300" />
        }
      >
        <Info className="size-4" />
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Positioner
          side="top"
          sideOffset={8}
          collisionPadding={12}
          className="z-50"
        >
          <Tooltip.Popup
            id={descriptionId}
            role="tooltip"
            className="dark w-72 max-w-[calc(100vw-24px)] rounded-lg border bg-popover p-3 text-sm text-popover-foreground shadow-lg"
          >
            Controls and secondary actions use a fill one step lighter than
            their nearest surface. Borders adapt to each surface. Turn off for
            transparent fills and fixed borders.
          </Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  )
}

export function Comparison({ scales }: { scales: Scale[] }) {
  const [scaleName, setScaleName] = useState('neutral')
  const [stage, setStage] = useState<Stage>('Project')
  const [borders, setBorders] = useState(false)
  const [blur, setBlur] = useState(false)
  const [backdropOpacity, setBackdropOpacity] = useState(0)
  const [scoped, setScoped] = useState(false)
  const [placement, setPlacement] = useState<Placement>('None')
  const [overrides, setOverrides] = useState(emptyOverrides)
  const [visible, setVisible] = useState('Extended')
  const [project, setProject] = useState(initialProject)
  const [draft, setDraft] = useState(project)
  const scale = scales.find((s) => s.name === scaleName)!
  const shown = layerOrder[placement]
  const overlay = stage !== 'Project'
  const activeCount =
    stage === 'Project'
      ? shown.indexOf('Sheet')
      : stage === 'Sheet'
        ? shown.indexOf('Alert dialog')
        : shown.length

  function show(next: Stage) {
    if (stage === 'Project') setDraft(project)
    setStage(next)
  }

  function place(next: Placement) {
    setPlacement(next)
    if (next !== 'None') show(next === 'Inside sheet' ? 'Sheet' : 'Project')
  }

  function reset() {
    setOverrides(emptyOverrides)
    setBorders(false)
    setBlur(false)
    setBackdropOpacity(0)
    setScoped(false)
    setPlacement('None')
  }

  return (
    <main
      id="main"
      className={'dark ' + styles.demo}
      data-borders={borders}
      data-scoped={scoped}
      data-blur={blur}
      style={{ '--backdrop-opacity': backdropOpacity / 100 } as CSSProperties}
    >
      <header className={styles.header}>
        <Brand />
        <span aria-hidden="true" className="text-zinc-500">
          /
        </span>
        <h1>Dark elevation</h1>
        <Button
          className="ml-auto"
          variant="ghost"
          size="sm"
          onClick={reset}
          title="Reset weights and effects"
        >
          <RotateCcw /> Reset
        </Button>
      </header>
      <div className={styles.toolbar}>
        <div className={styles.picker}>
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
              {scales.map(({ name, chip }) => (
                <SelectItem
                  key={name}
                  value={name}
                  className="cursor-pointer capitalize"
                >
                  <span
                    className="size-3 rounded-full"
                    style={{ backgroundColor: chip }}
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
        <div className={styles.picker}>
          <span id="container-label">Container</span>
          <Select value={placement} onValueChange={(v) => v && place(v)}>
            <SelectTrigger aria-labelledby="container-label" className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent alignItemWithTrigger={false} className="dark">
              {placements.map((value) => (
                <SelectItem
                  key={value}
                  value={value}
                  className="cursor-pointer"
                >
                  {value}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className={styles.effects}>
        <label>
          <Switch checked={borders} onCheckedChange={setBorders} />
          Borders
        </label>
        <div className="flex items-center gap-1">
          <label>
            <Switch checked={scoped} onCheckedChange={setScoped} />
            Scope by surface
          </label>
          <SurfaceScopeHelp />
        </div>
        <fieldset
          disabled={!overlay}
          title={
            overlay
              ? undefined
              : 'Open the sheet or alert dialog to adjust the backdrop.'
          }
        >
          <label>
            <Switch
              disabled={!overlay}
              checked={blur}
              onCheckedChange={setBlur}
            />
            Blur
          </label>
          <label className={styles.opacity}>
            Backdrop opacity
            <input
              type="range"
              aria-label="Backdrop opacity"
              min="0"
              max="100"
              step="5"
              value={backdropOpacity}
              aria-valuetext={backdropOpacity + '%'}
              onChange={(event) =>
                setBackdropOpacity(event.target.valueAsNumber)
              }
            />
            <output>{backdropOpacity}%</output>
          </label>
        </fieldset>
      </div>
      <div className={styles.mobile} role="group" aria-label="Weight set">
        {stacks.map((name) => (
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
        {stacks.map((name) => {
          const base = defaults[name]
          const stack = {
            ...base,
            ...(placement === 'Around card' && {
              Container: base.Card,
              Card: base.Container,
            }),
            ...(placement === 'Inside sheet' && {
              Container: base['Alert dialog'],
            }),
            ...overrides[name],
          }
          return (
            <section
              key={name}
              aria-label={name}
              data-visible={visible === name}
            >
              <h2>{name}</h2>
              <ProjectScene
                stack={stack}
                scale={scale}
                placement={placement}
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
              <div className={styles.legend}>
                {shown.map((layer, index) => {
                  const weight = stack[layer]
                  return (
                    <div key={layer} data-active={index < activeCount}>
                      <span>{layer}</span>
                      <Select
                        value={weight}
                        onValueChange={(v) =>
                          v &&
                          setOverrides((previous) => ({
                            ...previous,
                            [name]: { ...previous[name], [layer]: v },
                          }))
                        }
                      >
                        <SelectTrigger
                          size="sm"
                          aria-label={name + ' ' + layer + ' weight'}
                        >
                          <SelectValue>
                            <i
                              style={{
                                backgroundColor: scale.surfaces[weight].color,
                              }}
                            />
                            {weight}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent
                          alignItemWithTrigger={false}
                          className="dark min-w-24"
                        >
                          {darkWeights.map((w) => (
                            <SelectItem
                              key={w}
                              value={w}
                              className="cursor-pointer"
                            >
                              <span
                                className="size-4 rounded-sm ring-1 ring-white/20"
                                style={{
                                  backgroundColor: scale.surfaces[w].color,
                                }}
                              />
                              {w}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )
                })}
              </div>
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
  stack,
  scale,
  placement,
  stage,
  show,
  project,
  draft,
  setDraft,
  save,
}: {
  stack: Stack
  scale: Scale
  placement: Placement
  stage: Stage
  show: (stage: Stage) => void
  project: Project
  draft: Project
  setDraft: (value: Project) => void
  save: () => void
}) {
  function surface(layer: Layer) {
    const weight = stack[layer]
    const { color, control, border, outline } = scale.surfaces[weight]
    return {
      'data-surface': layer,
      'data-weight': weight,
      style: {
        backgroundColor: color,
        '--control-fill': control,
        '--control-edge': border,
        '--surface-edge': outline,
      } as CSSProperties,
    }
  }
  const container = (location: Placement) =>
    placement === location ? surface('Container') : {}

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
      {...surface('Page')}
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
        <div className={styles.cardFrame} {...container('Around card')}>
          <Card className={styles.card} {...surface('Card')}>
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
            <dl className={styles.details} {...container('Inside card')}>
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
      </div>
      {editing && !confirming && (
        <div aria-hidden="true" className={styles.backdrop} />
      )}
      {editing && (
        <aside
          role="dialog"
          aria-labelledby={id + '-edit'}
          inert={confirming}
          className={styles.sheet}
          {...surface('Sheet')}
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
          <div className={styles.fields} {...container('Inside sheet')}>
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
          </div>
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
      {confirming && <div aria-hidden="true" className={styles.backdrop} />}
      {confirming && (
        <div
          role="alertdialog"
          aria-labelledby={id + '-title'}
          aria-describedby={id + '-description'}
          className={styles.alert}
          {...surface('Alert dialog')}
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
