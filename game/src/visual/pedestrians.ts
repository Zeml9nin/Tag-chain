import * as T from 'three'
import { faceMaterial } from '../skins/anatomy'
import type { Rig } from '../skins/poses'
import { gaze, runStride } from './gait'
import { chaserOutfit, grandmotherOutfit, human, runnerOutfit, womanOutfit, type Outfit } from './human'
import type { streetTiles } from './tiles'

type Kind = 'walker' | 'officer' | 'grandmother' | 'woman' | 'runner'
/** A background jogger is never the hero runner: grey hoodie with the hood up, dark joggers, no cap. */
export const joggerOutfit: Outfit = {
  ...runnerOutfit,
  coat: { color: 0x4a5566 },
  coatBack: { color: 0x4a5566 },
  sleeve: { color: 0x4a5566 },
  hood: { color: 0x424c5c },
  legs: { color: 0x23262d },
  shoes: { color: 0x2b2d33, rough: 0.6 },
  sole: 0xd8d8da,
  hair: 0x1f1a17,
  face: [1, 1],
  cap: undefined,
}
const outfits = [womanOutfit, { ...chaserOutfit, patch: undefined }, grandmotherOutfit, joggerOutfit]
const jogStride = runStride(3.3)

/** Solve the two rigid links of human() in the forward plane. The ankle retreats exactly
 * one metre per metre of travel during stance, with a smooth return in the air. */
function step(r: Rig, distance: number, running: boolean, carry: boolean, stoop: number) {
  const moving = Number.isFinite(distance)
  const stride = running ? jogStride : 1.16
  const cycle = moving ? distance / stride : 0
  const duty = running ? 0.33 : 0.6
  const phase = (cycle - duty / 2) * Math.PI * 2
  const wave = moving ? Math.cos(phase) : 0
  const height = moving ? 0.869 - 0.02 * wave * wave : 0.935
  r.body.position.y = height
  r.torso.rotation.set(-0.05 - stoop, 0.06 * wave, 0)
  for (let i = 0; i < 2; i++) {
    const { hip, knee, ankle } = r.legs[i]
    const c = cycle + i * 0.5
    const t = c - Math.floor(c)
    const u = Math.max(0, (t - duty) / (1 - duty))
    const forward = moving ? stride * (duty / 2 - t + u * u * (3 - 2 * u)) : 0
    const down = height - 0.05 - (running ? 0.22 : 0.09) * Math.sin(Math.PI * u) ** 2
    const a = -knee.position.y, b = -ankle.position.y
    const bend = Math.acos(Math.min(1, (forward * forward + down * down - a * a - b * b) / (2 * a * b)))
    hip.rotation.x = Math.atan2(forward, down) + Math.atan2(b * Math.sin(bend), a + b * Math.cos(bend))
    knee.rotation.x = -bend
    ankle.rotation.x = bend - hip.rotation.x
    const { shoulder, elbow } = r.arms[i]
    const swing = (i ? 1 : -1) * wave
    const still = carry && i === 1
    shoulder.rotation.set(still ? 0.05 : (running ? 0.7 : 0.3) * swing, 0, (i ? 1 : -1) * 0.07)
    elbow.rotation.x = still ? 0.08 : (running ? 1 : 0.25) + 0.1 * swing
  }
}

/** Each instance selects a 13-matrix row. Keep the palette in a small texture
 * so the batch does not depend on large vertex uniform limits. */
export function pedestrians(scene: T.Scene, max: boolean, tiles: Pick<ReturnType<typeof streetTiles>, 'attach'>, faces?: T.Texture) {
  // The shared 100,000 scene limit also applies to Max. Five replacements
  // add at most 12,960 triangles above the previous 84,488 peak.
  const capacity = max ? 5 : 7
  const group = new T.Group()
  scene.add(group)
  function batch(geometry: T.BufferGeometry, material: T.Material) {
    tiles.attach(material, 'actor')
    const mesh = new T.InstancedMesh(geometry, material, capacity)
    mesh.frustumCulled = false
    mesh.layers.set(1)
    mesh.count = 0
    group.add(mesh)
    return mesh
  }
  const bodies = outfits.map((outfit) => {
    const { root, rig, mesh: source, face, triangles } = human(outfit, false, max ? 1 : 0, { separateHead: true })
    root.scale.setScalar(1)
    const skeleton = source.skeleton
    const size = skeleton.bones.length
    const palette = new Float32Array(capacity * size * 16)
    const texture = new T.DataTexture(palette, size * 4, capacity, T.RGBAFormat, T.FloatType)
    texture.needsUpdate = true
    const mat = new T.MeshLambertMaterial({ vertexColors: true })
    mat.customProgramCacheKey = () => 'pedestrian-' + capacity
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.palette = { value: texture }
      shader.vertexShader = `
        attribute vec4 skinIndex;
        attribute vec4 skinWeight;
        uniform highp sampler2D palette;
        mat4 joint(int bone) {
          ivec2 at = ivec2(bone * 4, gl_InstanceID);
          return mat4(texelFetch(palette, at, 0), texelFetch(palette, at + ivec2(1,0), 0),
                      texelFetch(palette, at + ivec2(2,0), 0), texelFetch(palette, at + ivec2(3,0), 0));
        }
      ` + shader.vertexShader.replace('#include <beginnormal_vertex>', `
        #include <beginnormal_vertex>
        mat4 poseMatrix = joint(int(skinIndex.x)) * skinWeight.x +
                          joint(int(skinIndex.y)) * skinWeight.y;
        objectNormal = mat3(poseMatrix) * objectNormal;
      `).replace('#include <begin_vertex>', 'vec3 transformed = (poseMatrix * vec4(position, 1.)).xyz;')
    }
    const mesh = batch(source.geometry, mat)
    source.material.dispose()
    face.material.dispose()
    return { mesh, root, rig, skeleton, palette, texture, triangles, head: face.geometry }
  })
  const head = bodies[0].head
  for (let i = 1; i < bodies.length; i++) bodies[i].head.dispose()
  const cells = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4)
  head.setAttribute('cell', cells)
  const heads = batch(head, faces ? faceMaterial(faces) : new T.MeshLambertMaterial({ color: 0xe2a47e }))
  const size = new T.Vector3()
  const matrix = new T.Matrix4()
  const look = { yaw: 0, pitch: 0 }
  function put(kind: Kind, x: number, y: number, z: number, yaw: number, distance: number, toward: number,
    lean = 0, swing = 0, fall = 0, reach = 0, time = 0, seed = 0, interest = 1) {
    if (heads.count >= capacity) return false
    const index = kind === 'officer' ? 1 : kind === 'grandmother' ? 2 : kind === 'runner' ? 3 : 0
    const { mesh, rig, root, skeleton, palette } = bodies[index]
    const { scale, face, bag } = outfits[index]
    const stoop = index === 2 ? 0.16 : index === 3 ? 0.12 : 0
    step(rig, distance / scale, index === 3, !!bag, stoop)
    gaze(time, seed, toward, interest, look)
    rig.head.rotation.set(stoop * 0.6 + look.pitch, look.yaw, 0)
    rig.torso.rotation.z = -lean * 0.24 - fall * 0.55
    rig.arms[1].shoulder.rotation.x += swing * 1.3 + reach * 0.48
    rig.arms[0].shoulder.rotation.x += reach
    root.updateMatrixWorld(true)
    skeleton.update()
    palette.set(skeleton.boneMatrices, mesh.count * skeleton.bones.length * 16)
    matrix.makeRotationY(yaw).scale(size.setScalar(scale)).setPosition(x, y, z)
    mesh.setMatrixAt(mesh.count++, matrix)
    cells.setXY(heads.count, face[0], face[1])
    heads.setMatrixAt(heads.count++, matrix.multiply(rig.head.matrixWorld))
    return true
  }
  function begin() {
    heads.count = 0
    for (let i = 0; i < bodies.length; i++) bodies[i].mesh.count = 0
  }
  function end() {
    cells.needsUpdate = heads.instanceMatrix.needsUpdate = true
    for (let i = 0; i < bodies.length; i++) {
      if (!bodies[i].mesh.count) continue
      bodies[i].mesh.instanceMatrix.needsUpdate = true
      bodies[i].texture.needsUpdate = true
    }
  }
  function dispose() {
    group.removeFromParent()
    for (const body of bodies) {
      body.skeleton.dispose()
      body.texture.dispose()
    }
    for (const mesh of [...bodies.map(b => b.mesh), heads]) {
      mesh.geometry.dispose()
      mesh.material.dispose()
      mesh.dispose()
    }
  }
  return { group, begin, put, end, dispose, bodies, textures: bodies.map(b => b.texture), triangles: bodies.map(b => b.triangles) }
}
