import { length } from '../routes'
import { places, stairs } from '../places'

/** Route types below street level that `scenery` builds with its underground builder (the underpass keeps its own). */
export const undergroundKinds = ['arcade', 'underpass-turn', 'concourse']
/** Half-width of the stairs down at both ends of an underground variant (the hall can be wider). */
export function stairWidth(kind: string) {
  return Math.min(places.get(kind).walls[0], kind === 'concourse' ? 4.6 : 3.4)
}
/**
 * A standing fixture of an underground hall, in the section's own frame: x across the path, d metres into the
 * section, w across, l along, h high. Scenery only: the simulation never sees it.
 */
export interface Fixture {
  kind: 'column' | 'stall' | 'news' | 'booth' | 'bench'
  x: number
  d: number
  w: number
  l: number
  h: number
}
/** Distance of the arcade's column rows from the path centre. */
export const arcadeColumns = 4.0
/** Distance of the concourse's column rows from the path centre. */
export const concourseColumns = 4.2
/** Length of one arcade shop unit (shop front and pilaster) along the wall, and where the first one starts. */
export const shopUnit = 4
export const shopStart = stairs + 0.6
/** Spacing of the concourse's columns along the path, and the first column. */
export const concourseBay = 9
export const concourseFirst = stairs + 5
/**
 * Fixtures of a section of an underground variant: columns beside the lanes, stalls and kiosks against the walls,
 * benches. Deterministic from the section index; nothing stands in a lane or on the walkers' lines.
 */
export function undergroundFixtures(kind: string, index: number): Fixture[] {
  const list: Fixture[] = []
  const place = places.get(kind),
    w = place.walls[0],
    height = place.ceiling
  if (kind === 'arcade') {
    // Square columns on the pilasters between every second pair of shop fronts.
    for (let d = shopStart + 2 * shopUnit - 0.3; d < length - stairs - 2; d += 2 * shopUnit)
      for (const e of [-1, 1]) list.push({ kind: 'column', x: e * arcadeColumns, d, w: 0.4, l: 0.4, h: height })
    // A flower stall or a newspaper stand against the shop fronts every 16 m, on alternating sides.
    for (let k = 0, d = shopStart + shopUnit + 1.7; d < length - stairs - 4; d += 4 * shopUnit, k++) {
      const e = (index + k) % 2 ? 1 : -1
      list.push({ kind: (index + k) % 3 === 1 ? 'news' : 'stall', x: e * (w - 0.3), d, w: 0.6, l: 1.8, h: 1.3 })
    }
  }
  if (kind === 'concourse') {
    for (let d = concourseFirst; d < length - stairs - 3; d += concourseBay)
      for (const e of [-1, 1]) list.push({ kind: 'column', x: e * concourseColumns, d, w: 0.55, l: 0.55, h: height })
    // Two closed ticket-office-like booths and benches against the walls, in the side aisles.
    for (const [k, d] of [30, 66].entries()) list.push({ kind: 'booth', x: ((index + k) % 2 ? 1 : -1) * (w - 0.55), d, w: 1.0, l: 2.4, h: 2.4 })
    for (let d = stairs + 14; d < length - stairs - 6; d += 18)
      for (const e of [-1, 1]) if (Math.abs(d - 30) > 4 && Math.abs(d - 66) > 4) list.push({ kind: 'bench', x: e * (w - 0.3), d, w: 0.5, l: 1.8, h: 0.5 })
  }
  return list
}
