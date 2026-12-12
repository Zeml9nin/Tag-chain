import './style.css'
import { Bus, type Role, type Action, type RunRecording } from './types'
import { config as c } from './config'
import { course, initial, step } from './simulation'
import { create, load, reader, LocalRecordingStore, type RecordingStore } from './recordings'
import { render } from './render'
import { CameraDirector } from './camera'
import { controls } from './input'
import { home } from './content'
import { loadLooks, loaded, progress, type Looks } from './photo'
import { detect, median, readSetting, writeSetting, type Setting } from './tier'
import { debug } from './debug'
import type { Tier } from './look'
import * as ui from './ui'

const store: RecordingStore = new LocalRecordingStore(localStorage)
let busy = false
let closeMenu = () => {}
let onTitle = false
let setting: Setting = readSetting(localStorage, location.search)
let detected: Tier | undefined
let failed = false
/** Tier in effect: the setting, or the detected tier (lite until the probe finishes). */
function tier(): Tier {
  return setting === 'auto' ? (detected ?? 'lite') : setting
}
function gpu(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2')
  if (!gl) return ''
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  return String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER))
}
function graphics(): ui.Graphics {
  return {
    setting,
    tier: tier(),
    failed,
    change(next) {
      setting = next
      writeSetting(localStorage, next)
      if (onTitle) title()
    },
  }
}
/** Start downloading the home city's photo looks if the tier wants them; redraw the title when they arrive. */
function prepare() {
  if (tier() === 'lite' || failed || loaded.has(home.theme)) return
  const pending = loadLooks(home.theme)
  const poll = () => {
    if (loaded.has(home.theme) || failed) return
    ui.progress(progress())
    requestAnimationFrame(poll)
  }
  poll()
  pending.then(
    () => onTitle && title(),
    (error) => {
      console.warn('Photo look unavailable, using lite', error)
      failed = true
      if (onTitle) title()
    },
  )
}
function title() {
  closeMenu()
  const designs = { runner: load(create('runner')), chaser: load(create('chaser')) }
  const looks = loaded.get(home.theme)
  const view = render(designs, [], designs.runner.theme, looks ? tier() : 'lite', looks)
  const samples: number[] = []
  let id = 0,
    previous = 0
  function loop(now: number) {
    if (previous && setting === 'auto' && !detected) {
      samples.push(now - previous)
      if (samples.length === 50) {
        const nav = navigator as Navigator & { deviceMemory?: number }
        const coarse = matchMedia('(pointer:coarse)').matches
        detected = detect(median(samples.slice(10)), {
          memory: nav.deviceMemory,
          cores: nav.hardwareConcurrency,
          coarse,
          gpu: gpu(view.canvas),
        })
        ui.menu(start, false, graphics())
        prepare()
      }
    }
    previous = now
    view.title(now / 1000)
    id = requestAnimationFrame(loop)
  }
  loop(performance.now())
  onTitle = true
  closeMenu = () => {
    onTitle = false
    cancelAnimationFrame(id)
    view.dispose()
  }
  ui.menu(start, false, graphics())
  prepare()
}
/** Photo looks for a run's theme, showing the loading screen while they download. Undefined means lite. */
async function photoFor(themeId: string): Promise<Looks | undefined> {
  if (tier() === 'lite') return undefined
  const ready = loaded.get(themeId)
  if (ready || failed) return ready
  let done = false
  const pending = loadLooks(themeId).finally(() => (done = true))
  const poll = () => {
    if (done) return
    ui.loading(progress())
    requestAnimationFrame(poll)
  }
  poll()
  try {
    return await pending
  } catch (error) {
    console.warn('Photo look unavailable, using lite', error)
    failed = true
    return undefined
  }
}
async function start(role: Role) {
  if (busy) return
  busy = true
  try {
    const opponent = await store.pickOpponent(role, c.rating)
    const recording = create(role, opponent)
    const balance = Number(localStorage.getItem('tag-chain.wallet.v2'))
    recording.startWallet = Number.isSafeInteger(balance) && balance >= 0 ? balance : 0
    const author = load(recording),
      other = load(opponent)
    const designs = role === 'runner' ? { runner: author, chaser: other } : { runner: other, chaser: author }
    const items = course(opponent.seed)
    const looks = await photoFor(other.theme.id)
    closeMenu()
    closeMenu = () => {}
    play(recording, opponent, render(designs, items, other.theme, looks ? tier() : 'lite', looks), items)
  } catch (error) {
    console.error(error)
    ui.menu(start, true, graphics())
  } finally {
    busy = false
  }
}
function play(
  recording: RunRecording,
  opponent: RunRecording,
  view: ReturnType<typeof render>,
  items: ReturnType<typeof course>,
) {
  const { role } = recording
  const bus = new Bus()
  const director = new CameraDirector(bus, role, ui.reduceMotion())
  ui.hud(bus, role)
  const pending: Action[] = []
  const detach = controls(view.canvas, (action) => pending.push(action))
  const read = reader(opponent)
  const accounts = role === 'runner' ? [recording, opponent] : [opponent, recording]
  let state = initial(accounts[0].startWallet, accounts[1].startWallet),
    last = performance.now(),
    accumulator = 0
  let saving: Promise<boolean> | undefined
  function tick() {
    const actions = pending.splice(0)
    for (const action of actions) recording.inputs.push([state.tick, action])
    const other = read(state.tick)
    const inputs = role === 'runner' ? { runner: actions, chaser: other } : { runner: other, chaser: actions }
    const next = step(state, items, inputs, role)
    state = next.state
    for (const dispatch of next.events) dispatch(bus.emit.bind(bus))
    if (state.result) {
      detach()
      recording.durationTicks = state.tick
      recording.result = state.result
      saving = store
        .save(recording)
        .then(() => {
          localStorage.setItem('tag-chain.wallet.v2', String(state[role].wallet))
        })
        .then(
          () => true,
          () => false,
        )
    }
  }
  function frame(now: number) {
    const real = Math.max(0, Math.min(c.frameLimit, (now - last) / 1000))
    const dt = debug.paused ? 0 : real * debug.timeScale
    last = now
    director.update(dt)
    accumulator += dt * c.hz * director.scale
    while (accumulator >= 1 && !state.result) {
      tick()
      accumulator--
    }
    if (debug.on) {
      debug.stats.tick = state.tick
      debug.stats.angle = director.angle
      debug.stats.scale = director.scale
      debug.stats.active = director.active
    }
    view.frame(state, role, director.angle, dt)
    if (!state.result || director.active) requestAnimationFrame(frame)
    else {
      view.dispose()
      const a = state[role]
      saving!.then((saved) =>
        ui.result(
          role,
          recording.result,
          a.wallet,
          a.z - (role === 'runner' ? c.lead : 0),
          recording.meta.depth,
          saved,
          () => start(role),
          title,
        ),
      )
    }
  }
  requestAnimationFrame(frame)
}
title()
