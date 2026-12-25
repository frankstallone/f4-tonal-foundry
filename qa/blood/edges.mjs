// Each family starts at the same seed. This keeps one counterexample
// reproducible when the size of another family changes.
export function generator(seed) {
  let state = seed
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 2 ** 32
  }
  return { random, pick: (items) => items[Math.floor(random() * items.length)] }
}

export function* edges(seed, count, spaces) {
  const { random, pick } = generator(seed)
  const ids =
    'srgb display-p3 srgb-linear xyz a98-rgb rec2020 --hct --hsluv --hpluv rec2100-pq rec2100-hlg --hsv jzczhz jzazbz ictcp lab-d65'.split(
      ' ',
    )
  const numbers =
    '-1 0 .0000001 0.0031308 1 0.5 0.33 1.000075 1.000076 2 360 100 -180 none'.split(
      ' ',
    )
  const percentages = '0% 50% 100% 15% -1% 200% none'.split(' ')
  const num = () => pick(numbers)
  const pct = () => pick(percentages)
  const mixed = () => pick([num(), pct()])
  const decimal = (a, b) => Number((a + (b - a) * random()).toFixed(10))
  // Pick the space before sampling coordinates, including primitive NaNs
  // which differ from the explicit "none" tokens emitted by the parser.
  const arbitrary = (bounds) => {
    return {
      spaceId: pick(spaces),
      coords: bounds.map(([a, b]) => decimal(a, b)),
      alpha: random(),
    }
  }
  const samples = [
    () =>
      'rgb(' + mixed() + ' ' + mixed() + ' ' + mixed() + ' / ' + mixed() + ')',
    () => 'oklch(' + mixed() + ' ' + mixed() + ' ' + num() + ')',
    () => 'color(' + pick(ids) + ' ' + num() + ' ' + num() + ' ' + num() + ')',
    () => 'hsl(' + num() + ' ' + pct() + ' ' + pct() + ')',
    () => 'lab(' + num() + ' ' + mixed() + ' ' + mixed() + ')',
    () => 'hwb(' + num() + ' ' + pct() + ' ' + pct() + ')',
    () => 'lch(' + num() + ' ' + num() + ' ' + num() + ')',
    () => 'oklab(' + pct() + ' ' + pct() + ' ' + pct() + ')',
    () =>
      arbitrary([
        [-0.2, 1.5],
        [-0.2, 1.5],
        [-0.2, 1.5],
      ]),
    () =>
      arbitrary([
        [0, 100],
        [0, 100],
        [0, 360],
      ]),
    () => ({
      spaceId: pick(spaces),
      coords: [
        pick([0, 1, NaN, 0.5]),
        pick([0, 1, NaN, 0.5]),
        pick([NaN, 0, 1, 0.4]),
      ],
      alpha: 1,
    }),
  ]
  for (let i = 0; i < count; i++) {
    const input = samples[i % samples.length]()
    const conversion = pick(spaces)
    const destinationSpace = pick(['srgb', 'p3', 'oklch', pick(spaces)])
    const options =
      random() < 0.075
        ? {
            destinationSpace,
            stepsDeltaE: pick([0, 0.5, 5, 30, 1000]),
            tweenSpace: pick(['oklch', 'lch', 'lab', pick(spaces)]),
          }
        : undefined
    yield { input, conversion, destinationSpace, options }
  }
}

export function* functions(seed, count, ids) {
  const { pick } = generator(seed)
  const lexemes =
    'none none1 nonee 01 +5 -0 0 -12 a NaN Infinity 1e-3 3.2% 12% 50.0 23deg %0 .5turn 21.3grad 21.3rad NONE alpha bad -5% -- - 0..1 --xyz 1.. 0.1. .. color ..2% a% abdeg . 10%5'.split(
      ' ',
    )
  const names =
    'hsl rgba hsla hwb rgb oklch lab lch oklab default color color color color color'.split(
      ' ',
    )
  yield* [
    '#aafffee',
    '#abcdefa',
    '#aabbccd',
    '#zzzzzzz',
    '#abc12',
    'rtf',
    'color()',
    'color( )',
    'rgb( )',
    'default(0 0 0)',
    'hsl(,, )',
    'color(--luv 0 .1 .3)',
    'color(xyz 0 0 1 / invalid)',
    'rgba(255 1 234 / nan)',
    'color(bogus 1 2 3)',
  ]
  for (let i = 0; i < count; i++) {
    const name = pick(names)
    const space = name === 'color' ? pick(ids) + ' ' : ''
    const tokens = Array.from(
      { length: pick([0, 1, 2, 3, 3, 3, 4, 4, 5]) },
      () => pick(lexemes),
    )
    const alpha = pick([
      '',
      '',
      '',
      ' / ' + pick(lexemes),
      '/' + pick(lexemes),
      ' / 1',
    ])
    yield (
      name +
      '(' +
      space +
      tokens.join(pick([' ', ' ', ', ', '  ', ' / '])) +
      alpha +
      ')'
    )
  }
}

export function* systematic(ids) {
  for (const id of ids) {
    for (const channels of [
      '0 .1 .2',
      '.3 0 .2',
      '.4 .3 0',
      '0 0 0',
      'none .1 .2',
      '.5 none .3',
      '.4 .1 none',
      'none none none',
      '-.000076 .04046 1.000076',
    ]) {
      yield 'color(' + id + ' ' + channels + ')'
    }
    for (const symbol of '1e-3 1e-1 1e+1 23e2 2e-2 1e3 a - nan none Infinity . 1..1 .1.2 NaN'.split(
      ' ',
    )) {
      for (let i = 0; i < 3; i++) {
        const list = ['.3', '.4', '.5']
        list[i] = symbol
        yield 'color(' + id + ' ' + list.join(' ') + ')'
      }
    }
  }
}
