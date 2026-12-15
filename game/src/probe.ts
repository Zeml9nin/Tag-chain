/**
 * Hooks for the phone performance overlay, active only with `?perf` in the URL (src/perf.ts, loaded lazily).
 * Without the parameter nothing here is read in a frame and nothing is kept.
 */
export const probe = {
  on: typeof location !== 'undefined' && new URLSearchParams(location.search).has('perf'),
  /** Screen in front of the player: only menu and run frames are measured. */
  phase: 'loading' as 'loading' | 'menu' | 'run' | 'result',
  /** The live renderer (render.ts), read by the overlay's own frame callback; null once disposed. */
  renderer: null as null | import('three').WebGLRenderer,
  /** Last loading screen of each kind: tier drawn, milliseconds per step and in total (main.ts `loadScreen`). */
  loaded: {} as Record<string, { tier: string; ms: Record<string, number>; total: number; timedOut: boolean; skipped: string[] }>,
}
