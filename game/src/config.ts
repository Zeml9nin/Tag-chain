/** Simulation values are part of the v1 recording contract. Distances in metres. */
export const config = {
  hz: 60,
  authorTheme: 'kyiv-day',
  seconds: 60,
  lead: 8,
  lane: 2.4,
  speed: { runner: 11, chaser: 11.1 },
  catchDistance: 1.15,
  penalty: 3,
  moveTicks: 45,
  row: 17,
  firstRow: 32,
  hitTicks: 18,
  coinsPerRow: 4,
  coinSpacing: 2,
  botLead: 6,
  botSkip: 4,
  frameLimit: 0.1,
  /** Obstacle weights for every course. Part of the v1 contract: changing them changes published courses. */
  course: { rail: 3, gate: 3, box: 3, star: 2 },
  camera: { cooldown: 8, duration: 1, slow: 0.25, sharp: 1.5, close: 2.1 },
  rating: 1000,
  swipe: 22,
  maxPixelRatio: 1.6,
} as const
/** Fixed run limit. */
export const limit = config.hz * config.seconds
