# S2 step report (overhaul v4)

Branch `v4/s2-blob-cache`, merged to `main` by hand on the owner's word while the orchestrator was paused.

## What changed (branch commits)
- S2 review fixes: keep crowd faces on hero swap, old WebKit/Firefox keep the image path, one hero tier per figure, late decodes closed, pixel probe lazy with its own owner
- S2: page-lifetime Blob cache and per-run texture cache (ImageBitmap closed after upload)

## Gate (fresh run on 8af7227, branch with current main merged in)
tsc clean, `Test Files 39 passed (39)`, `Tests 296 passed (296)` (local run flag --testTimeout=60000), build ok, static budget `All budgets pass.`, `Image hygiene passes`, `Privacy gate passes`.

## Not verified
- No owner phone playtest (owner rule: no phone tests; agents check themselves). Automated headless mobile smoke is run once on the final main build, not per step; headless SwiftShader numbers are not phone numbers.
- No separate review agent on this merge (orchestrator paused: API credits ran out).
