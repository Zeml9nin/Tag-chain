# Patch v1 report

Filled in during Phase 1 of `prompts/patch-v1-opus-5.5.md`.

## Run

| Step | Command | Result |
|------|---------|--------|
| Install | `cd game && npm ci` | OK (pre-filled by a previous session, re-run to confirm) |
| Typecheck | `npx tsc --noEmit` | no errors (pre-filled) |
| Test | `npm test` | 12/12 passed (pre-filled) |
| Build | `npm run build` | OK, JS 497 kB, gzip 129 kB (pre-filled) |
| Browser check | Chromium 390x780, `vite preview`, Playwright, keyboard input | menu, runner run, chaser run and chain 1 -> 2 work in en and uk; recordings saved; no console errors (pre-filled; camera effect not observed) |

## Findings

| ID | Requirement (source) | Status | Evidence | Severity | Fix size |
|----|----------------------|--------|----------|----------|----------|
| F-01 | Camera triggers and 8 s cooldown (prompts/mvp-astra-6.3.md, MVP scope 6) | unverified | `game/tests/game.test.ts` has 8 tests, none covers `CameraDirector`. Code in `game/src/camera.ts` reads correctly: `obstacleCleared` with `special`, sharp gap drop or crossing `close`, and `caught`; cooldown decrements by real-time `dt` | major | S |
| F-02 | No real insignia or flags on characters (docs/concept.md) | fail (visual) | Menu screenshot shows a small blue-yellow patch on the chaser's sleeve. Decide on purpose: remove it or keep it | minor | S |
| F-03 | Three README guides work literally (prompts/mvp-astra-6.3.md, ACCEPTANCE) | unverified | Follow each guide in a scratch copy and note failing steps or core-file edits | major | M |
| F-04 | Slow motion slows simulation, cooldown does not (`main.ts`: accumulator scales with `director.scale`) | unverified | Check that effect length, cooldown and recording ticks stay consistent, especially when a catch happens during slow motion | minor | S |
| F-05 | 60 fps on a physical phone | unverified | Needs a device; headless Chromium numbers do not count | minor | L |

## Contradictions and better-than-spec choices

## Proposed patch plan

| Commit | Finding IDs | Notes |
|--------|-------------|-------|
| 1 | | |

## Phase 2 results

| ID | Status after patch | Test added | Before / after evidence |
|----|--------------------|------------|-------------------------|
