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
/** Counts `resetLooks` calls: a load started before one does not fill `loaded` for the next run. */
let generation = 0
/**
 * The run's view is gone: forget its looks. Their textures were made for that view's renderer and their decoded
 * images closed after upload (skins/kit.ts), so the next view builds new looks from the downloads kept by kit.ts.
 */
export function resetLooks() {
  cache.clear()
  loaded.clear()
  generation++
}
/** Load the photo looks for a theme and both characters, once per theme and run. Rejects if any download fails. */
export function loadLooks(themeId: string): Promise<Looks> {
  let pending = cache.get(themeId)
  if (!pending) {
    const theme = content.themes.get(themeId)
    const role = (r: Role) => content.characters.get(r).photo?.()
    const at = generation
    const made = Promise.all([theme.photo?.(), role('runner'), role('chaser')]).then(([street, runner, chaser]) => {
      const looks = { street, runner, chaser }
      if (at === generation) loaded.set(themeId, looks)
      return looks
    })
    made.catch(() => cache.get(themeId) === made && cache.delete(themeId))
    cache.set(themeId, (pending = made))
  }
  return pending
}
