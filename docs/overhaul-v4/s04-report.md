# S4 report: dash meter, sprint, lunge, close-call combo (rules 9 only)

Branch `v4/s4-dash` (code commit 596fb04). Rollback point: main feef541. `current` stays city-8: players see no change yet (city-9 only via `?debug&set=city-9`, and no input maps to S before S6).

What changed
- `simulation.ts`: on rules >= 9 with a `dash` law, inside `advance` only (F2): meter fill, sprint, lunge, close-call combo, combo cash. Flat optional integer actor fields (`dashE`, `dashT`, `dashRec`, `combo`, `comboUntil`, `moved`), created on the first rules-9 tick, never present on city-1..8 (F6).
- Lunge legality uses an optional `other` argument (the runner after its move); scripted generation omits it. A lunge outside the runner's lane or with gap > 2.7 m is a free no-op (F3). While lanes differ the lunge never carries the chaser past `runner.z - catchDistance` (F4).
- `config.ts`: `dash9` law; `routes.ts`: `RouteSet.dash` carried to `Route` on rules >= 9; `types.ts`: `dash` event, optional `energy`/`combo`/`dashing` on `distanceChanged`.

Gate as printed: worker run on 596fb04: tsc clean, `Test Files 37 passed (37)`, `Tests 278 passed (278)`, build ok, `Image hygiene passes`, `Privacy gate passes`, static budget `All budgets pass.` The merge gate on main is in progress.md.

Tests added (rules9.test.ts): meter math by tick; S ignored on city-1..8; free no-op presses; sprint +3 m and ended by a hit; lunge +1.6 m then -1.2 m; F4 no overtaking; combo values and resets; tick-by-tick replay of scripted city-9 runners (F2); recorded pair replays identically (also from the wire); pinned city-9 digest; fixture `tests/fixtures/city-9.json`.
Changed tests (reason each)
- "city-9 is city-8 data plus rules 9": city-9 now also carries `dash`, compared without it; new check that no earlier set has one.
- "a v4 pair plays back on city-9": S now has behaviour, so equality with the stripped city-8 pair no longer holds; it now checks that early chaser S presses are free no-ops and that city-8 ends carry no dash fields.
metro, rules6/7/8 tests and fixtures city-1..4 untouched and green (city-1..8 digests unchanged).

Assumptions (design values, tuned in S5)
- Meter 0..1000, +1 every 6th tick; +250 per bundle (runner), +100 per close call. Sprint cost 1000, +2.5 m/s for 72 ticks. Lunge cost 600, +4 m/s for 24 ticks, then 36 ticks at -2 m/s. Bundle value $100/$150/$150/$200 at combo 0/1/2/>=3.
- A hit ends a sprint or lunge, its recovery and the combo. A touch (bribe) ends the lunge and its recovery.

Review (separate agent): no blockers. Carried into S5 (same files): a sprint-pressing F2 replay test, a stricter F4 property test, the recovery-cancel rule documented and tested, integer check of the dash law.

Not verified
- No balance numbers (S5). City-9 digest and fixture will be re-pinned by S5 and S8; city-9 is unreleased until S12.
- No browser run for this step.
