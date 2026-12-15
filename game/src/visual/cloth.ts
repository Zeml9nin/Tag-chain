import type { Rect } from './shape'

/** Plain pixel-pattern area of the `cloth` sheet (the chaser's sleeve and trouser cloth). */
export const camoRect: Rect = [0.1, 0.08, 0.3, 0.3]
/** A wider piece of the back panel for sleeves and trousers, so the pattern does not band when it repeats. */
export const trouserRect: Rect = [0.05, 0.05, 0.45, 0.4]
