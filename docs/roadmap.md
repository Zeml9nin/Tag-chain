# Roadmap

Plain list of what is planned. Status is updated when pull requests merge.

| Item | Status | Where |
|---|---|---|
| Gameplay v2, v3, route feel v3.1 | merged | `docs/v2/`, `docs/v3/` |
| Gameplay v5: vehicles stop both roles, officers only the runner, passers-by block the chaser, runs end by a catch or at 30 minutes | merged, published | `docs/v5/report.md` |
| Visual overhaul, part 1: heroes on Medium and Max, street light tiles on straight sections, memory fix, load ladder, tier limits | merged, published; owner phone test passed | `docs/visual/` |
| Music: MIDI pieces on a built-in synth, seven CC0 pieces, menu switch | merged, published | `game/ASSETS.md`, `game/assets-src/music/README.md` |
| Vehicles in the real game: look-dev car and van, type registry, four to eight types from the owner's sheets | in progress on `feat/vehicles-in-game` | `prompts/vehicles-in-game.md`, `game/assets-src/vehicles/` |
| Crowd from the look-dev slice in the real game | next | `docs/visual/` |
| Street light for turn, courtyard, park and underpass sections | planned | `docs/visual/street-lighting-report.md` |
| Remaining vehicle sheets (26 of 38 types), lite sheets for three types | owner | `prompts/vehicle-skins-image-prompts.md` |
| Max tier on a strong phone: measure the load ladder, then set the triangle limit and pixel ratio | planned, needs the owner's second phone | `docs/visual/decision.md` |
| Thirty minutes that stay dynamic: pacing and variety design | planned | `docs/concept.md` |
| Music follow-ups: loop points for two long pieces, a sound button during a run, more pieces from two blocked hosts | planned, owner choice | `game/assets-src/music/README.md` |
| Licence and rights: owner review of image generator terms, lawyer check of `LICENSE`, `CLA.md`, `ASSETS-LICENSE.md`, trademark | owner | `LICENSE`, `ASSETS-LICENSE.md`, `CLA.md` |
| Server for chain recordings (needed to go beyond local recordings) | not started | `docs/concept.md` |

Rule: an item moves to "in progress" only when a branch or draft pull request exists for it.
