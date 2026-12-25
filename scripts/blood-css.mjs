// Snapshot only names, syntax and channel ranges from the locked dependency.
// No conversion code or generated palette values are included in the app.
import Color from 'colorjs.io'

function grammar(space, format) {
  const channels = Object.values(space.coords)
  return format.coordGrammar?.map((types, i) => {
    const channel = channels[i]
    const to = channel.range || channel.refRange
    const rules = {}
    for (const type of types) {
      const token = String(type)
      const from = type.range || (token === '<percentage>' && [0, 1])
      rules[token] = from && to ? [...from, ...to] : null
    }
    return { name: channel.name, rules }
  })
}

export async function cssData() {
  // The package ships the CSS keyword table alongside its functional API.
  const { default: keywords } = await import(
    new URL('keywords.js', import.meta.resolve('colorjs.io/fn'))
  )
  const names = {}
  const functions = {}
  const spaces = {}
  for (const space of Color.Space.all) {
    const color = space.getFormat('color')
    const { id, cssId, name } = space
    for (const key of color.ids || [cssId]) names[key] = id
    const fn = space.getFormat('default')?.name
    spaces[id] = {
      name,
      cssId,
      prefix: fn && fn !== 'color' ? fn + '(' : 'color(' + cssId + ' ',
      grammar: grammar(space, color),
    }
    // getFormat('default') is also a callable alias of the first
    // available functional format in the locked registry.
    for (const key of ['default', ...Object.keys(space.formats)]) {
      if (key === 'color' || !/^[a-z]+$/.test(key)) continue
      const format = space.getFormat(key)
      if (format?.type === 'function' && !Object.hasOwn(functions, key))
        functions[key] = {
          id,
          grammar: grammar(space, format),
          lastAlpha: format.lastAlpha,
        }
    }
  }
  return { spaces, functions, names, keywords }
}
