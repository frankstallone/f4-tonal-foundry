import { targets, weights } from '@/src/engine/constants'

export const tonalGroups = [
  { label: 'Highlights', start: 0, end: 3 },
  { label: '1/4 tones', start: 4, end: 9 },
  { label: 'Mid tones', start: 10, end: 14 },
  { label: '3/4 tones', start: 15, end: 20 },
  { label: 'Shadows', start: 21, end: 22 },
]

export function TonalGuide() {
  const gridStyle = {
    gridTemplateColumns: `repeat(${weights.length}, minmax(0, 1fr))`,
  }

  return (
    <>
      <div
        role="region"
        aria-label="Tonal category chart"
        tabIndex={0}
        className="overflow-x-auto focus-visible:outline-ring"
      >
        <div className="min-w-max space-y-2">
          <div
            className="grid gap-1 text-2xs text-muted-foreground"
            style={gridStyle}
          >
            {tonalGroups.map((group) => (
              <div
                key={group.label}
                className="text-center"
                style={{ gridColumn: `${group.start + 1} / ${group.end + 2}` }}
              >
                <div className="text-xs font-medium text-foreground/80">
                  {group.label}
                </div>
                <div className="mt-1 h-2 border-x border-t border-foreground/70" />
              </div>
            ))}
          </div>
          <div className="hidden sm:grid" style={gridStyle}>
            {targets.map((value, index) => (
              <div
                key={`${value}-${index}`}
                className="text-center text-2xs text-muted-foreground/80"
              >
                L*{value}
              </div>
            ))}
          </div>
          <div
            className="grid text-2xs font-semibold text-muted-foreground"
            style={gridStyle}
          >
            {weights.map((weight) => (
              <div
                key={weight}
                className="text-center"
                title={'Universal weight ' + weight}
              >
                {weight}
              </div>
            ))}
          </div>
        </div>
      </div>
      <a
        href="https://medium.com/user-experience-design-1/the-universal-color-palette-9826deb94f7"
        target="_blank"
        rel="noreferrer"
        aria-label="Source article by Kevin Muldoon"
        className="ms-auto mt-2 block w-fit text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
      >
        Source article
      </a>
    </>
  )
}
