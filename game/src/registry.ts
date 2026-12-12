import type { Role, Slot } from './types'
/** Stable identifiers are persisted. */
export class Registry<T extends { id: string }> {
  private entries = new Map<string, T>()
  register(def: T) {
    if (this.entries.has(def.id)) throw Error(def.id)
    this.entries.set(def.id, def)
  }
  get(id: string) {
    const def = this.entries.get(id)
    if (!def) throw Error(id)
    return def
  }
}
/** An omitted tint keeps the role's colours. */
export interface Cosmetic {
  id: string
  slot: Slot
  tint?: number
  animation?: 'flee-react' | 'win-dance'
}
/** A weighted course and its street art direction. */
export interface MapTheme {
  id: string
  cityId: string
  palette: { sky: number; road: number; leaves: number }
  buildings: number[]
  props: ('flags' | 'trees' | 'lights')[]
  weights: Record<string, number>
}
/** A block can only be avoided by changing lanes. */
export interface Obstacle {
  id: string
  requires: 'J' | 'S' | 'block'
  special: boolean
  color: number
}
/** Primitive character design. */
export interface Character {
  id: Role
  jacket: number
  pants: number
  hat: number
  pixel: boolean
}
