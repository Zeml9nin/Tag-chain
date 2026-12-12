import { content } from './content'
import type { CharacterLook, StreetLook } from './look'
import type { Role } from './types'

/** Downloaded looks for one street and both roles. A missing look means that part draws lite. */
export interface Looks {
  street?: StreetLook
  runner?: CharacterLook
  chaser?: CharacterLook
}
/** Download state of photo assets: per file, received and expected bytes (expected 0 until known). */
export const transfer = new Map<string, { received: number; expected: number; done: boolean }>()
/** Fraction of photo asset files downloaded, counting partial files by bytes when the size is known. */
export function progress() {
  if (!transfer.size) return 0
  let sum = 0
  transfer.forEach((f) => (sum += f.done ? 1 : f.expected ? Math.min(0.99, f.received / f.expected) : 0))
  return sum / transfer.size
}
const cache = new Map<string, Promise<Looks>>()
/** Looks that finished downloading, by theme id. */
export const loaded = new Map<string, Looks>()
/** Load the photo looks for a theme and both characters, once per theme. Rejects if any download fails. */
export function loadLooks(themeId: string): Promise<Looks> {
  let pending = cache.get(themeId)
  if (!pending) {
    const theme = content.themes.get(themeId)
    const role = (r: Role) => content.characters.get(r).photo?.()
    pending = Promise.all([theme.photo?.(), role('runner'), role('chaser')]).then(([street, runner, chaser]) => {
      const looks = { street, runner, chaser }
      loaded.set(themeId, looks)
      return looks
    })
    pending.catch(() => cache.delete(themeId))
    cache.set(themeId, pending)
  }
  return pending
}
