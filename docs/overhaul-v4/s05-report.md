# S5 step report (overhaul v4)

Branch `v4/s5-bots`, merged to `main` by hand on the owner's word while the orchestrator was paused.

## What changed (branch commits)
- S4 review tests: F2 runner with every sprint press replayed against a lunging, bribed chaser (both local roles); F4 clamp property with a reference chaser (chaser leaves mid-lunge, runner hit, sweep); touch or hit cancels a recovery; dash law shape and set registry check; dash9 frozen
- S5 bot dash and city-9 tuning: pure dash() in autopilot (runner sprint from own state and route, chaser lunge in range), scripted city-9 chasers lunge at replay, balance counts rules 9 moves, city-9 own tables with edge9 and tuned dash9; city-9 pins and fixture re-made

## Gate (fresh run on 8d9f339, branch with current main merged in)
tsc clean, `Test Files 40 passed (40)`, `Tests 306 passed (306)` (local run flag --testTimeout=60000), build ok, static budget `All budgets pass.`, `Image hygiene passes`, `Privacy gate passes`.

## Not verified
- No owner phone playtest (owner rule: no phone tests; agents check themselves). Automated headless mobile smoke is run once on the final main build, not per step; headless SwiftShader numbers are not phone numbers.
- No separate review agent on this merge (orchestrator paused: API credits ran out).
