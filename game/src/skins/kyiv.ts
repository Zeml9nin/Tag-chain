import * as T from 'three'
import { options } from '../tier'
import { texture } from './kit'
import { environment, installGrade, skyColor, skyDome, skyline } from './atmosphere'
import { chunk, facades, props, road, sidewalks } from './kyiv-geometry'
import type { StreetLook } from '../look'

/** Horizon haze; the fog colour and the base of the skyline paintings. */
const haze = 0xc4d0db
const sunAt = new T.Vector3(7, 12, 5)

/** Download the Kyiv day textures and return the street look built from them. */
export async function load(): Promise<StreetLook> {
  const [asphalt, asphaltN, paving, pavingN, facadeMap, propMap, skyMap, cash, cast] = await Promise.all([
    texture('asphalt', true, true),
    texture('asphalt_n', false, true),
    texture('paving', true, true),
    texture('paving_n', false, true),
    texture('facades'),
    texture('props'),
    texture('skyline'),
    texture('cash'),
    texture('cast'),
  ])
  const all = [asphalt, asphaltN, paving, pavingN, facadeMap, propMap, skyMap, cash, cast]
  return { cash, cast,
    build(scene, renderer, _theme, items, tier) {
      installGrade()
      const anisotropy = Math.min(options(tier, 1).anisotropy, renderer.capabilities.getMaxAnisotropy())
      for (const t of all) t.anisotropy = t === skyMap ? 1 : anisotropy
      renderer.toneMapping = T.CustomToneMapping
      renderer.toneMappingExposure = 1.12
      const sky = skyColor(haze, 0x5a8fd6)
      const env = environment(renderer, sky, sunAt)
      scene.environment = env.texture
      scene.environmentIntensity = 0.8
      scene.fog = new T.Fog(haze, 22, 88)
      const sun = new T.DirectionalLight(0xfff0da, 2.6)
      sun.position.copy(sunAt)
      scene.add(sun)
      const dome = skyDome(sky)
      const paintings = skyline(skyMap)
      scene.add(dome, paintings)
      const lit = (p: T.MeshStandardMaterialParameters) => new T.MeshStandardMaterial({ vertexColors: true, ...p })
      const propMaterial = lit({ map: propMap, roughness: 0.8, alphaTest: 0.5, side: T.DoubleSide })
      const group = new T.Group()
      group.add(
        new T.Mesh(road(), lit({ map: asphalt, normalMap: asphaltN, roughness: 0.92, normalScale: new T.Vector2(0.9, 0.9) })),
        new T.Mesh(sidewalks(), lit({ map: paving, normalMap: pavingN, roughness: 0.82 })),
        new T.Mesh(facades(), lit({ map: facadeMap, roughness: 0.9 })),
        new T.Mesh(props(), propMaterial),
      )
      const second = group.clone()
      scene.add(group, second)
      return {
        update(z, next, time, camera) {
          group.position.z = -chunk * Math.round(z / chunk)
          second.position.z = group.position.z + (z + group.position.z > 0 ? -chunk : chunk)
          dome.position.copy(camera.position)
          paintings.position.set(0, 0, camera.position.z)
        },
        dispose() {
          env.dispose()
          for (const t of all) t.dispose()
        },
      }
    },
  }
}
