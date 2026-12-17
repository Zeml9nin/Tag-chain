# S8 step report (overhaul v4)

Branch `v4/s8-pickups`, merged to `main` by hand on the owner's word while the orchestrator was paused.

## What changed (branch commits)
- S8 pickups on city-9: seeded shield, magnet and radio items (stages9 chances, +3 m from half slots, salts 900-904), effects in advance (shield absorbs one hit within 900 ticks and resets free, magnet takes next-lane bundles for 600 ticks, radio +500 energy), bots take their own pickups, one instanced token mesh, balance counts pickups per role; city-9 pin and fixture re-made

## Gate (fresh run on 9b06962, branch with current main merged in)
tsc clean, `Test Files 42 passed (42)`, `Tests 319 passed (319)` (local run flag --testTimeout=60000), build ok, static budget `All budgets pass.`, `Image hygiene passes`, `Privacy gate passes`.

## Not verified
- No owner phone playtest (owner rule: no phone tests; agents check themselves). Automated headless mobile smoke is run once on the final main build, not per step; headless SwiftShader numbers are not phone numbers.
- No separate review agent on this merge (orchestrator paused: API credits ran out).
