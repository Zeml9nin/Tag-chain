import { config } from './config'
import type { Action } from './types'
/** Bind only while playing. */
export function controls(canvas: HTMLCanvasElement, send: (action: Action) => void) {
  const keys: Record<string, Action> = {
    ArrowLeft: 'L',
    ArrowRight: 'R',
    KeyA: 'L',
    KeyD: 'R',
  }
  const controller = new AbortController()
  const options = { signal: controller.signal }
  window.addEventListener(
    'keydown',
    (e) => {
      if (keys[e.code]) {
        e.preventDefault()
        if (!e.repeat) send(keys[e.code])
      }
    },
    options,
  )
  let x = 0,
    y = 0,
    id = -1
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      x = e.clientX
      y = e.clientY
      id = e.pointerId
      canvas.setPointerCapture(id)
    },
    options,
  )
  function swipe(e: PointerEvent) {
    if (e.pointerId !== id) return
    const dx = e.clientX - x,
      dy = e.clientY - y
    if (Math.max(Math.abs(dx), Math.abs(dy)) < config.swipe) return
    if(Math.abs(dx)>Math.abs(dy)) send(dx>0?'R':'L')
    id = -1
  }
  canvas.addEventListener('pointermove', swipe, options)
  canvas.addEventListener('pointerup', swipe, options)
  return () => controller.abort()
}
