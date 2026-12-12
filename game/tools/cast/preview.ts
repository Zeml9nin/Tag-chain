// Renders the seven people side by side with the game's own builder. Query: ?yaw=<deg>&swing=<0..1>&walk=<phase>&lite
import * as T from 'three'
import { people } from '../../src/crowd'
import { content } from '../../src/content'
import castUrl from '../../src/skins/assets/cast.webp?url'

const q = new URLSearchParams(location.search)
const yaw = (Number(q.get('yaw') ?? 0) * Math.PI) / 180
const swing = Number(q.get('swing') ?? 0)
const walk = Number(q.get('walk') ?? 0)
const lite = q.has('lite')
const renderer = new T.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(devicePixelRatio)
renderer.setSize(innerWidth, innerHeight)
renderer.toneMapping = T.ACESFilmicToneMapping
document.body.append(renderer.domElement)
const scene = new T.Scene()
scene.background = new T.Color(0xb9c6d2)
scene.add(new T.HemisphereLight(0xeef4ff, 0x6a6660, 2.2))
const sun = new T.DirectionalLight(0xfff0da, 2.4)
sun.position.set(4, 9, 6)
scene.add(sun)
const ground = new T.Mesh(new T.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), new T.MeshLambertMaterial({ color: 0x6b6f76 }))
scene.add(ground)
const cast = await new T.TextureLoader().loadAsync(castUrl)
cast.colorSpace = T.SRGBColorSpace
const p = people(scene, !lite, undefined, lite ? undefined : cast)
const ids = ['leather', 'cap', 'navy', 'scarf', 'beret', 'trench', 'puffer']
p.begin()
ids.forEach((id, i) => {
  const def = content.obstacles.get(id)
  p.person(def, (i - 3) * 1.35, 0, walk, 0, def.kind === 'pedestrian' ? swing : 0, 0, 1)
})
p.end()
const camera = new T.PerspectiveCamera(30, innerWidth / innerHeight, 0.1, 100)
const r = 9.5
camera.position.set(Math.sin(yaw) * r, 1.6, Math.cos(yaw) * r)
camera.lookAt(0, 0.95, 0)
renderer.render(scene, camera)
document.title = 'ready'
