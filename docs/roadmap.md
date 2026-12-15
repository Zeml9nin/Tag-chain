# Roadmap

Plain list of what is planned. Status is updated when pull requests merge.

| Item | Status | Where |
|---|---|---|
| Gameplay v2, v3, route feel v3.1 | merged | `docs/v2/`, `docs/v3/` |
| Gameplay v5: vehicles stop both roles, officers only the runner, passers-by block the chaser, runs end by a catch or at 30 minutes | merged, published | `docs/v5/report.md` |
| Visual overhaul, part 1: heroes on Medium and Max, street light tiles on straight sections, memory fix, load ladder, tier limits | merged, published; owner phone test passed | `docs/visual/` |
| Music: MIDI pieces on a built-in synth, seven CC0 pieces, menu switch | merged, published | `game/ASSETS.md`, `game/assets-src/music/README.md` |
| Visual overhaul, part 2: vehicles (four types, real proportions), street crowd, tile light on every route type, scenery, two more chase pieces and a sound button during a run | on `visual-overhaul` (draft PR #36), on the preview; not merged | `docs/visual/report.md` |
| Rules 6, set `city-6` (preview only, may still change): two-way irregular cross traffic, people stepping into the chaser's way, closer van timing, three underground types, stairs slow both roles | on `visual-overhaul`, on the preview; not merged | `docs/rules6/decision.md` |
| Loading screen before the menu and before each run; `auto` starts on Max where the device checks pass | on `visual-overhaul`, on the preview; owner phone test pending | `docs/visual/loading/decision.md` |

Target devices: Max must hold 60 fps on a Pixel 6 Pro class phone and is the default there; a Redmi 7 class phone stays supported on Lite and Medium. No phone number exists for the Pixel class yet: every limit change waits for phase 0.

| Phase | Item | Status | Where |
|---|---|---|---|
| 0 | Measuring on the phone: `?perf=1` overlay (frame time per minute over 30 minutes, tier and governor drops, calls, triangles, load times); the owner sends a screenshot | built, on the preview; waiting for the owner's Pixel 6 Pro screenshots ([runbook](visual/perf/README.md)) | `docs/visual/perf/` |
| 1 | UX quick wins: swipes clear of the system edge gestures, safe areas and thumb reach on a tall screen, haptics with a switch, first-run hints, one-tap retry | built, on the preview; phone feel not verified | `docs/visual/ux/` |
| 1 | Visual leftovers: walkers through the van, car body past its collision box, box cars on Lite, far officers without camo, sun patch in the concourse, faint park shade | built except the car body past its collision box (needs the owner's word: a blocking car shorter than 3.6 m changes a test); park shade to judge on a phone | `docs/visual/leftovers/` |
| 1 | Offline cache for repeat visits (service worker), so the loading screen is short the second time | built, on the preview ([decision](visual/offline/decision.md)); phone behaviour not verified | `docs/visual/offline/` |
| 2 | Thirty minutes that stay dynamic: difficulty curve by minute, balance targets as numbers from `balance.mjs`, closer load for runner and chaser, time of day and weather by light only | planned | `docs/concept.md` |
| 3 | Max on the Pixel class headroom: new Max limits proposed from phase 0 numbers (owner's word needed), denser crowd, longer view, cheap wet-road and baked-light effects | planned, blocked by phase 0 | `docs/visual/decision.md` |
| 4 | Metro chapter in a new set `city-7`: long escalator down, station, transfer tunnels between lines, back to the street; needs sections that stay at the lower level | planned | `docs/rules6/decision.md` |
| 5 | Server for chain recordings (needed to go beyond local recordings) | not started | `docs/concept.md` |

Owner items:

| Item | Status | Where |
|---|---|---|
| Phone playtest of the preview and the phase 0 screenshot from the Pixel class phone | owner | `docs/visual/perf/` |
| Retained-growth gate has 50 to 100 KB of headroom on Medium and Max (browser code and buffers, no game leak found): decide whether to count growth from run 10 instead of run 5, limit unchanged | owner decision | `docs/visual/report.md` |
| Remaining vehicle sheets (26 of 38 types) | owner | `prompts/vehicle-skins-image-prompts.md` |
| Licence and rights: owner review of image generator terms, lawyer check of `LICENSE`, `CLA.md`, `ASSETS-LICENSE.md`, trademark | owner | `LICENSE`, `ASSETS-LICENSE.md`, `CLA.md` |

Rule: an item moves to "in progress" only when a branch or draft pull request exists for it.
