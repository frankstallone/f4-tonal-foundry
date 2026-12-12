const productionOrigin = 'https://tonal.frankstall.one'
const frameOrigin = 'https://f4-tonal-foundry.vercel.app'
export type AnalyticsPage = 'dashboard' | 'editor'
type EventName =
  | 'page_view'
  | 'palette_started'
  | 'palette_saved'
  | 'share_link_copied'
type Hit = { name: EventName; page: AnalyticsPage }

let frame: HTMLIFrameElement | undefined
let ready = false
const pending: Hit[] = []

export function measure(name: EventName, page: AnalyticsPage) {
  try {
    send({ name, page })
  } catch {
    // Measurement can be disabled by a browser or extension mid-interaction.
  }
}

function send(hit: Hit) {
  if (
    typeof window === 'undefined' ||
    window.location.origin !== productionOrigin ||
    window.self !== window.top ||
    !('credentialless' in HTMLIFrameElement.prototype) ||
    Reflect.get(window, 'ga-disable-G-NJMVWJT1D7') === true
  )
    return

  if (!frame) {
    frame = document.createElement('iframe')
    // Keep a one-pixel viewport so the tag can compute scroll depth.
    frame.className = 'sr-only pointer-events-none'
    frame.tabIndex = -1
    frame.setAttribute('aria-hidden', 'true')
    frame.title = 'Site measurement'
    // The alias is a separate origin. Its ephemeral storage also isolates any
    // palettes saved by someone visiting the alias directly.
    frame.setAttribute('credentialless', '')
    frame.sandbox.add('allow-scripts', 'allow-same-origin')
    frame.referrerPolicy = 'no-referrer'
    frame.src = frameOrigin + '/measurement.html'
    frame.addEventListener(
      'load',
      () => {
        ready = true
        for (const hit of pending.splice(0)) {
          frame?.contentWindow?.postMessage(hit, frameOrigin)
        }
      },
      { once: true },
    )
    document.body.append(frame)
  }

  if (ready) frame.contentWindow?.postMessage(hit, frameOrigin)
  else if (pending.length < 32) pending.push(hit)
}
