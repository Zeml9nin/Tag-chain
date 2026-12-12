import { config as c } from './config'
import type { Actor, Item } from './simulation'
import type { Action, Role } from './types'
import { pose } from './world'
/** React within the visible warning interval, moving at most one lane per tick. */
export function steer(a: Actor, role: Role, items: Item[], tick: number): Action[] {
  const item = items[a.next]
  if (!item || item.z - a.z > c.botLead) return []
  const { lane, lean, open } = pose(item, tick)
  if (item.obstacle.kind === 'cash') {
    if (role === 'chaser' || lane === a.lane) return []
    return [lane > a.lane ? 'R' : 'L']
  }
  if (open) return []
  const blocked = [lane, lane + lean]
  if (!blocked.includes(a.lane) || (a.lane !== lane && item.z - a.z <= (2 * c.speed[role]) / c.hz)) return []
  const safe = [0, -1, 1].find((n) => !blocked.includes(n))!
  return [safe > a.lane ? 'R' : 'L']
}
