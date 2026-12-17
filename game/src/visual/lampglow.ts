import * as T from 'three'
import type { Tier } from '../look'

/** Glowing lamp heads per tier (G4): none on lite, the nearest 12 on medium, 24 on max. */
export const lampCap = (tier: Tier) => (tier === 'max' ? 24 : tier === 'medium' ? 12 : 0)
/** Width of a glow billboard (metres). */
const size = 1.7
/**
 * Night glow over the street lamp heads: one instanced draw of camera-facing quads (2 triangles each), additive, no
 * depth write, no texture (the radial falloff is computed per fragment), fading out with the fog. Hidden, so no draw
 * call, while the lamps are off. Heads are collected in scenery rebuild(); `fade` runs every frame without allocating.
 */
export function lampGlow(cap: number) {
  const geometry = new T.PlaneGeometry(1, 1)
  const strength = { value: 0 }
  const material = new T.ShaderMaterial({
    uniforms: T.UniformsUtils.merge([T.UniformsLib.fog, { strength: { value: 0 } }]),
    vertexShader: `varying vec2 vUv;varying float vFogDepth;
void main(){vUv=uv*2.-1.;vec4 mv=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);mv.xy+=position.xy*${size.toFixed(2)};
vFogDepth=-mv.z;gl_Position=projectionMatrix*mv;}`,
    fragmentShader: `uniform float strength;varying vec2 vUv;varying float vFogDepth;
#ifdef USE_FOG
uniform float fogNear;uniform float fogFar;
#endif
void main(){float r=max(0.,1.-length(vUv));float a=r*r*strength;
#ifdef USE_FOG
a*=1.-smoothstep(fogNear,fogFar,vFogDepth);
#endif
gl_FragColor=vec4(vec3(1.,.74,.42)*a,1.);}`,
    fog: true,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
  })
  material.uniforms.strength = strength
  const mesh = new T.InstancedMesh(geometry, material, Math.max(1, cap))
  mesh.count = 0
  mesh.visible = false
  mesh.frustumCulled = false
  mesh.renderOrder = 2
  mesh.name = 'lamp-glow'
  const found: number[] = [],
    at = new T.Matrix4()
  return {
    mesh,
    /** Forget the heads of the previous section window. */
    clear() {
      found.length = 0
    },
    /** A lamp head at path distance d and world position (x, y, z). */
    add(d: number, x: number, y: number, z: number) {
      if (cap > 0) found.push(d, x, y, z)
    },
    /** Light the `cap` heads nearest ahead of the camera at path distance z (those behind it are never seen). */
    commit(z: number) {
      const order: number[] = []
      for (let i = 0; i < found.length; i += 4) if (found[i] > z - 6) order.push(i)
      order.sort((a, b) => found[a] - found[b])
      mesh.count = Math.min(cap, order.length)
      for (let k = 0; k < mesh.count; k++) {
        const i = order[k]
        mesh.setMatrixAt(k, at.makeTranslation(found[i + 1], found[i + 2], found[i + 3]))
      }
      mesh.instanceMatrix.needsUpdate = true
      mesh.visible = strength.value > 0 && mesh.count > 0
    },
    /** Night factor 0..1 (daytime lamp level); 0 hides the mesh, so it costs no draw call by day. */
    fade(k: number) {
      strength.value = Math.max(0, Math.min(1, k)) * 0.85
      mesh.visible = strength.value > 0 && mesh.count > 0
    },
    dispose() {
      geometry.dispose()
      material.dispose()
      mesh.dispose()
    },
  }
}
