import './style.css'
import { Bus, type Role, type Action, type RunRecording } from './types'
import { config as c } from './config'
import { course, initial, step } from './simulation'
import { create, load, reader, LocalRecordingStore, type RecordingStore } from './recordings'
import { render } from './render'
import { CameraDirector } from './camera'
import { controls } from './input'
import * as ui from './ui'

const store: RecordingStore = new LocalRecordingStore(localStorage)
let busy = false
let closeMenu = () => {}
function title() {
  const view = render({ runner: load(create('runner')), chaser: load(create('chaser')) }, [])
  let id = 0
  function loop(now: number) {
    view.title(now / 1000)
    id = requestAnimationFrame(loop)
  }
  loop(performance.now())
  closeMenu = () => {
    cancelAnimationFrame(id)
    view.dispose()
  }
  ui.menu(start)
}
async function start(role: Role) {
  if (busy) return
  busy = true
  try {
    const opponent = await store.pickOpponent(role, c.rating)
    const recording = create(role, opponent)
    const author = load(recording),
      other = load(opponent)
    const designs = role === 'runner' ? { runner: author, chaser: other } : { runner: other, chaser: author }
    const items = course(opponent.seed, other.theme)
    closeMenu()
    closeMenu = () => {}
    play(recording, opponent, render(designs, items, other.theme), items)
  } catch (error) {
    console.error(error)
    ui.menu(start, true)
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
  let state = initial(),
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
      saving = store.save(recording).then(
        () => true,
        () => false,
      )
    }
  }
  function frame(now: number) {
    const dt = Math.min(c.frameLimit, (now - last) / 1000)
    last = now
    director.update(dt)
    accumulator += dt * c.hz * director.scale
    while (accumulator >= 1 && !state.result) {
      tick()
      accumulator--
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
          a.coins,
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
