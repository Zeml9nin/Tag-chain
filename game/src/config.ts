/** Simulation values are part of the v2 recording contract. Distances in metres. */
export const config = {
  hz: 60,
  seconds: 40,
  lead: 6.5,
  lane: 2.4,
  speed: { runner: 11, chaser: 11.15 },
  catchDistance: 1.15,
  penalty: 3,
  row: 17,
  firstRow: 32,
  hitTicks: 18,
  bundle: 100,
  bribe: 1000,
  grace: 2,
  setback: 1.5,
  stun: 3,
  warning: 0.45,
  botLead: 4,
  botSkip: 4,
  frameLimit: 0.1,
  camera: { cooldown: 5, duration: 1.6, slow: 0.25 },
  rating: 1000,
  swipe: 22,
  maxPixelRatio: 1.6,
} as const
/** Fixed run limit. */
export const limit = config.hz * config.seconds
