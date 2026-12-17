# S11 step report (overhaul v4)

Branch `v4/s11-daily`, merged to `main` by hand on the owner's word while the orchestrator was paused.

## What changed (branch commits)
- S10 merge fix: particle pool renamed pfx beside S7 speed fx in render.ts
- S11 daily run and streak: local-day seed (100000..999999) in daily.ts, dailyOpponent on city-9 with its own length law (F1), menu button with streak and best (dailyOn flag), streak in tag-chain.daily.v1; tests and menu capture
- S10: one instanced particle pool (dust on a hit, sparks on a catch, dash trail, cash burst), render-side only

## Gate (fresh run on a469693, branch with current main merged in)
tsc clean, `Test Files 46 passed (46)`, `Tests 342 passed (342)` (local run flag --testTimeout=60000), build ok, static budget `All budgets pass.`, `Image hygiene passes`, `Privacy gate passes`.

## Not verified
- No owner phone playtest (owner rule: no phone tests; agents check themselves). Automated headless mobile smoke is run once on the final main build, not per step; headless SwiftShader numbers are not phone numbers.
- No separate review agent on this merge (orchestrator paused: API credits ran out).
