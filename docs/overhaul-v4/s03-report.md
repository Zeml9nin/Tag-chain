# S3 report: recording v4 plus city-9 shell

Branch `v4/s3-recording-v4`. Rollback point: main 39956bd. `current` stays city-8; no behaviour change for players.

What changed
- `routes.ts`: city-9 registered = city-8 data + `rules: 9`.
- `types.ts` / `wire.ts`: recording `v` 2|3|4; `S` reserved as wire code 3; `unpack` decodes v3 and v4.
- `recordings.ts`: `versionFor(setId)`; `migrate` accepts 2|3|4; `validate` rejects v4 on rules <= 8, v3 on rules 9, v5, unknown sets; `create()` stamps 4 only on rules >= 9; `saved()` keeps v >= 3 and skips unknown entries without deleting; `scriptedRecordings(legacy, set)`.

Gate as printed (local, on the branch merged with main): see the merge gate in progress.md; worker run on 519d55c: tsc clean, `Test Files 37 passed (37)`, `Tests 267 passed (267)`, build ok, `Image hygiene passes`, `Privacy gate passes`, static budget `All budgets pass.`

Tests added: `tests/rules9.test.ts` (6): version matrix city-1..9, v5 and mismatched entries skipped and kept in storage, wire round-trip v4 with S, v4 pair playback on city-9, sha256 pins of fixtures city-1..4.
Changed tests (one reason each)
- `game.test.ts:97`: migrate now accepts v4 by design; the test asserts v4 passes and v5 is rejected.
- `routes.test.ts:74`: was tied to `current`; now names city-8 (v3) and city-9 (v4) so city-8 stays covered after S12.
- `underground.test.ts:61` (not in the plan's list): city-9 is registered with city-8 weights, so it joins the expected list; city-1..8 assertions unchanged.

Budget: no change (static rows as S1).

Assumptions
- `validate` still accepts `S` inside a v3 recording (already so before; the simulation ignores it on rules <= 8).
- `?debug&set=city-9` now reaches city-9 on the public site (debug only, stores nothing).
- Name clash with draft PR #41 (city-9 / rules 9 / recording v4): this plan takes the names; #41 would be renumbered.

Not verified
- city-1..8 digests are covered by the untouched metro/rules6/7/8 tests (green); no browser run for this step.
- Review suggestion not done here: assert v3 wire bytes against the released fixtures (carried to S4).
