import type * as T from 'three'
import type { Pose } from '../look'

/** Pivots of a rigid-segment character. Positive x rotation swings a hanging limb forward (-Z). */
export interface Rig {
  body: T.Group
  torso: T.Group
  head: T.Group
  arms: { shoulder: T.Group; elbow: T.Group }[]
  legs: { hip: T.Group; knee: T.Group; ankle: T.Group }[]
}
/** Hip height of the photo characters when standing. */
const hip = 0.94
/** Set every pivot for a pose. Phase drives cycles; t runs 0..1 through a jump or slide. */
export function pose(r: Rig, p: Pose, phase: number, t: number) {
  const { body, torso, head, arms, legs } = r
  body.position.y = hip
  body.rotation.x = 0
  torso.rotation.set(0, 0, 0)
  head.rotation.set(0, 0, 0)
  arms.forEach(({ shoulder, elbow }, i) => {
    shoulder.rotation.set(0, 0, (i ? 1 : -1) * 0.06)
    elbow.rotation.set(0, 0, 0)
  })
  legs.forEach(({ hip: h, knee, ankle }) => {
    h.rotation.set(0, 0, 0)
    knee.rotation.set(0, 0, 0)
    ankle.rotation.set(0, 0, 0)
  })
  if (p === 'run') {
    body.position.y = hip - 0.03 + 0.06 * Math.abs(Math.cos(phase))
    torso.rotation.x = -0.2
    torso.rotation.y = 0.12 * Math.sin(phase)
    head.rotation.x = 0.16
    head.rotation.y = -0.1 * Math.sin(phase)
    legs.forEach(({ hip: h, knee, ankle }, i) => {
      const q = phase + (i ? Math.PI : 0)
      h.rotation.x = 0.62 * Math.sin(q) + 0.08
      knee.rotation.x = -(0.25 + 1.25 * Math.max(0, Math.cos(q - 0.35)))
      ankle.rotation.x = 0.3 * Math.max(0, -Math.sin(q))
    })
    arms.forEach(({ shoulder, elbow }, i) => {
      const q = phase + (i ? 0 : Math.PI)
      shoulder.rotation.x = 0.7 * Math.sin(q) + 0.1
      elbow.rotation.x = 1.35 + 0.3 * Math.sin(q)
    })
  } else if (p === 'jump') {
    const k = Math.sin(Math.PI * t)
    body.position.y = hip + 1.65 * k
    torso.rotation.x = -0.15 * k
    legs.forEach(({ hip: h, knee }, i) => {
      h.rotation.x = (i ? 0.5 : 0.95) * k + 0.1
      knee.rotation.x = -(i ? 1.4 : 0.9) * k
    })
    arms.forEach(({ shoulder, elbow }, i) => {
      shoulder.rotation.x = 0.4 + 1.9 * k
      shoulder.rotation.z = (i ? 1 : -1) * 0.25 * k
      elbow.rotation.x = 0.5
    })
  } else if (p === 'slide') {
    const k = Math.min(1, Math.sin(Math.PI * Math.min(1, t * 1.15)) * 2)
    body.position.y = hip - 0.52 * k
    torso.rotation.x = 1.0 * k
    head.rotation.x = -0.6 * k
    legs.forEach(({ hip: h, knee }, i) => {
      h.rotation.x = (i ? 1.45 : 0.85) * k
      knee.rotation.x = -(i ? 0.15 : 1.25) * k
    })
    arms.forEach(({ shoulder, elbow }, i) => {
      shoulder.rotation.x = -0.5 * k
      shoulder.rotation.z = (i ? 1 : -1) * 0.7 * k
      elbow.rotation.x = 0.3
    })
  } else if (p === 'win-dance') {
    const b = Math.abs(Math.sin(phase * 0.8))
    body.position.y = hip + 0.07 * b
    torso.rotation.y = 0.25 * Math.sin(phase * 0.4)
    arms.forEach(({ shoulder, elbow }, i) => {
      shoulder.rotation.x = 2.75 + 0.25 * Math.sin(phase * 0.8 + i)
      shoulder.rotation.z = (i ? 1 : -1) * 0.35
      elbow.rotation.x = 0.25
    })
    legs.forEach(({ hip: h, knee }) => {
      h.rotation.x = 0.15 * b
      knee.rotation.x = -0.3 * b
    })
  } else {
    // flee-react: winded, hands on knees.
    body.position.y = hip - 0.12
    torso.rotation.x = -0.75 + 0.04 * Math.sin(phase * 0.5)
    head.rotation.x = 0.55
    arms.forEach(({ shoulder, elbow }) => {
      shoulder.rotation.x = 0.85
      elbow.rotation.x = 0.15
    })
    legs.forEach(({ hip: h, knee }) => {
      h.rotation.x = 0.55
      knee.rotation.x = -0.75
    })
  }
}
