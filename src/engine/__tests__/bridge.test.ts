import { expect, it, vi } from 'vitest'

it('preserves an export exception and resumes color conversion on a fresh instance', async () => {
  const original = new Error('Simulated conversion failure')
  const free = vi.fn()
  const lightness = vi.fn()
  const NativeInstance = WebAssembly.Instance
  let instances = 0
  WebAssembly.Instance = new Proxy(NativeInstance, {
    construct(target, args) {
      const instance = Reflect.construct(target, args)
      if (++instances !== 1) return instance
      return {
        exports: {
          ...instance.exports,
          convert() {
            throw original
          },
          blood_free: free,
          lightness_percent: lightness,
        },
      }
    },
  })
  try {
    const { toColor, gamutMap } = await import('../color')
    const { lightnessPercent } = await import('../conversion')
    const blue = toColor('#3366ff')
    expect(() => gamutMap(blue, 'oklch')).toThrow(original)
    expect(free).not.toHaveBeenCalled()
    expect(lightnessPercent(0.5)).toBe(50)
    expect(lightness).not.toHaveBeenCalled()
    expect(gamutMap(blue, 'oklch')).toBe('oklch(57.259% 0.23375 265.28)')
    expect(gamutMap(toColor('color(display-p3 1 0.25 0)'), 'srgb')).toBe(
      'rgb(100% 25.054% 1.4515%)',
    )
    expect(instances).toBe(2)
  } finally {
    WebAssembly.Instance = NativeInstance
  }
})
