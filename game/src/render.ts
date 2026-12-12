import * as T from 'three'
import { character } from './models'
import { street } from './street'
import { config } from './config'
import type { load } from './recordings'
import type { initial, Item } from './simulation'
import type { Role } from './types'
type Design = ReturnType<typeof load>
/** A single scene owner for the title screen or a run. */
export function render(designs: Record<Role, Design>, items: Item[], theme = designs.runner.theme) {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true })
  const canvas = renderer.domElement
  document.body.prepend(canvas)
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(54, 1, 0.05, 110)
  scene.fog = new T.Fog(0xfff4db, 13, 62)
  scene.add(new T.HemisphereLight(0xfffaff, 0xffe6dc, 1.98))
  const sun = new T.DirectionalLight(0xfff3d9, 2.1)
  sun.position.set(-5, 9, 5)
  scene.add(sun)
  document.body.style.setProperty('--sky', '#' + theme.palette.sky.toString(16).padStart(6, '0'))
  const drawStreet = street(scene, theme, items)
  const models = { runner: character(scene, designs.runner), chaser: character(scene, designs.chaser) }
  function resize() {
    camera.aspect = innerWidth / innerHeight
    camera.fov = camera.aspect < 0.7 ? 65 : 54
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(devicePixelRatio, config.maxPixelRatio))
    renderer.setSize(innerWidth, innerHeight)
  }
  resize()
  window.addEventListener('resize', resize)
  function title(time: number) {
    drawStreet(0, 0, time)
    for (const role of ['runner', 'chaser'] as const) {
      const s = role === 'runner' ? -1 : 1
      const model = models[role]
      model.root.position.set(0.82 * s, 0, 0)
      model.root.rotation.y = Math.PI + s * 0.34
      model.animate('run', time * 3 + s * 1.35, 0)
    }
    camera.position.set(0, 1.27, Math.max(4.65, 2.85 / camera.aspect))
    camera.lookAt(0, 1.18, 0)
    renderer.render(scene, camera)
  }
  function frame(state: ReturnType<typeof initial>, role: Role, angle: number, dt: number) {
    const player = state[role]
    drawStreet(player.z, player.next, state.tick / config.hz)
    for (const r of ['runner', 'chaser'] as const) {
      models[r].update(state[r], state.tick * 0.23, 1 - Math.exp(-22 * dt), state.result)
    }
    const x = models[role].root.position.x
    const other = role === 'runner' ? 'chaser' : 'runner'
    const behind = player.z - state[other].z
    models[other].root.visible = angle !== 0 || behind < 0.25 || state[other].lane !== player.lane
    const arc = Math.sin(angle / 2)
    const radius = 5.7 - 2.2 * arc
    camera.position.set(x * 0.74 + Math.sin(angle) * radius, 3.05 + arc, -player.z + Math.cos(angle) * radius)
    camera.lookAt(x * 0.78, 1.03, -player.z - 3.7 * (1 - arc))
    renderer.render(scene, camera)
  }
  function dispose() {
    window.removeEventListener('resize', resize)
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
