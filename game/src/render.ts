import {crowd} from './crowd'
import * as T from 'three'
import { character } from './models'
import { street } from './street'
import { config } from './config'
import { options } from './tier'
import { debug } from './debug'
import type { Design, Model, Street, Tier } from './look'
import type { Looks } from './photo'
import type { initial, Item } from './simulation'
import type { Role } from './types'
/**
 * A single scene owner for the title screen or a run. The lite tier, or a theme without a photo look,
 * draws the original flat street and characters; medium and high draw the downloaded photo looks.
 */
export function render(designs: Record<Role, Design>, items: Item[], theme = designs.runner.theme, tier: Tier = 'lite', looks: Looks = {}) {
  const photo = tier !== 'lite' && looks.street ? looks.street : undefined
  const opts = options(photo ? tier : 'lite', config.maxPixelRatio)
  const renderer = new T.WebGLRenderer({ antialias: opts.antialias, alpha: true, powerPreference: 'high-performance' })
  const canvas = renderer.domElement
  document.body.prepend(canvas)
  document.body.classList.toggle('photo', !!photo)
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(54, 1, 0.05, 110)
  let built: Street
  if (photo) built = photo.build(scene, renderer, theme, items, tier)
  else {
    scene.fog = new T.Fog(0xfff4db, 13, 62)
    scene.add(new T.HemisphereLight(0xfffaff, 0xffe6dc, 1.98))
    const sun = new T.DirectionalLight(0xfff3d9, 2.1)
    sun.position.set(-5, 9, 5)
    scene.add(sun)
    document.body.style.setProperty('--sky', '#' + theme.palette.sky.toString(16).padStart(6, '0'))
    built = { update: street(scene, theme, items), dispose() {} }
  }
  const model = (role: Role): Model => {
    const look = photo && looks[role]
    return look ? look.build(scene, designs[role], tier) : character(scene, designs[role])
  }
  const models = { runner: model('runner'), chaser: model('chaser') }
  const cast=crowd(scene, items, !!photo, photo?.cash, photo?.cast)
  function resize() {
    camera.aspect = innerWidth / innerHeight
    camera.fov = camera.aspect < 0.7 ? 65 : 54
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(devicePixelRatio, opts.pixelRatio))
    renderer.setSize(innerWidth, innerHeight)
  }
  resize()
  window.addEventListener('resize', resize)
  let last = 0
  function draw() {
    renderer.render(scene, camera)
    if (!debug.on) return
    const now = performance.now()
    const s = debug.stats
    s.calls = renderer.info.render.calls
    s.triangles = renderer.info.render.triangles
    s.textures = renderer.info.memory.textures
    s.tier = photo ? tier : 'lite'
    if (last) s.frames.push(now - last)
    if (s.frames.length > 240) s.frames.shift()
    last = now
  }
  function title(time: number) {
    for (const role of ['runner', 'chaser'] as const) {
      const s = role === 'runner' ? -1 : 1
      const model = models[role]
      model.root.position.set(0.82 * s, 0, 0)
      model.root.rotation.y = Math.PI + s * 0.34
      model.animate('run', time * 3 + s * 1.35, 0)
    }
    camera.position.set(0, 1.27, Math.max(4.65, 2.85 / camera.aspect))
    camera.lookAt(0, 1.18, 0)
    built.update(0, 0, time, camera)
    draw()
  }
  function frame(state: ReturnType<typeof initial>, role: Role, angle: number, dt: number) {
    angle = (debug.angle ?? angle) % (2 * Math.PI)
    const player = state[role]
    for (const r of ['runner', 'chaser'] as const) {
      models[r].update(state[r], state.tick * 0.23, 1 - Math.exp(-22 * dt), state.result)
    }
    const x = models[role].root.position.x
    const other = role === 'runner' ? 'chaser' : 'runner'
    const behind = player.z - state[other].z
    models[other].root.visible = angle !== 0 || behind < 0.25 || state[other].lane !== player.lane
    const arc = Math.sin(angle / 2)
    const radius = 5.7 - 2.55 * Math.min(1,arc*2)
    camera.position.set(x * 0.74 + Math.sin(angle) * radius, 3.05 - 1.18 * arc, -player.z + Math.cos(angle) * radius)
    camera.lookAt(x * 0.78, 1.03, -player.z - 3.7 * (1 - Math.min(1,arc*3)))
    cast(player.z,player.next,state.tick)
    built.update(player.z, player.next, state.tick / config.hz, camera)
    draw()
  }
  function dispose() {
    window.removeEventListener('resize', resize)
    built.dispose()
    const resources = new Set<T.BufferGeometry | T.Material>()
    scene.traverse((node) => {
      if (node instanceof T.InstancedMesh) node.dispose()
      if (node instanceof T.Mesh) {
        resources.add(node.geometry)
        for (const m of Array.isArray(node.material) ? node.material : [node.material]) resources.add(m)
      }
    })
    resources.forEach((r) => r.dispose())
    renderer.dispose()
    renderer.forceContextLoss()
    canvas.remove()
  }
  return { canvas, title, frame, dispose }
}
