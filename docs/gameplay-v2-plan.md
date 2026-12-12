# Gameplay v2: plan

Status: plan only. Implementation is not started and not scheduled. Prompt for the implementer: `prompts/gameplay-v2-opus-5.5.md`. Image prompts and sources: `prompts/gameplay-v2-image-prompts.md`, `game/assets-src/gameplay-v2/`.

## Goal
Make the run about reading people, not clearing objects: pick up cash, dodge plain-clothes officers who block the street, get help from grandmothers, and buy a second chance when caught. Make the 360-degree slow-motion orbit show up reliably.

## Rules of the new game
| Topic | Rule |
|---|---|
| Cash | Bundle = $100. About 20 per course (max $2,000), in the safe lane, every second row |
| Bribe | Touch with wallet >= $1,000: pay, chaser gets the money, runner is immune ~2 s, chaser loses ~1.5 s. Repeatable. Not enough money: the run ends |
| Officers | Sidestep across three lanes. Lane = function of (seed, officer, tick). A lean of 0.35 s or more before each move. Contact costs distance as today |
| Grandmothers, women | Walk on the pavements. About one hit per four officers: a bag swing knocks an officer off the road, the lane is open for ~3 s. Visible from 20 m |
| Controls | Left and right only. Jump and slide leave the game, stay in the recording alphabet |
| Orbit | Both roles. Triggers: bribe, near miss, grandmother's hit, final result. 1.4 to 1.8 s, real slow motion, cooldown ~5 s |
| Recordings | Format v2, storage key changes, v1 records skipped without a crash, bots regenerated |

Open number: bribe price. $1,000 is assumed (10 bundles); one constant in `config.ts`.

## Steps
1. **Wait for the skin.** Merge PR #8 first. Both change the render code.
2. **World model.** Add cash, officer and pedestrian entries to the registries. World state is a pure function of (seed, tick). Update the course generator, recording version and storage key.
3. **Simulation.** Cash pickup, wallet, bribe with immunity and chaser delay, officer lanes with telegraph, knock-down and open lane, events for the camera and HUD. Tests first: perfect-reaction bot never hit on 200 seeds, idle player hit often, same inputs give same state on 50 recordings.
4. **Bots.** Regenerate the five recordings. One pays a bribe, one passes a grandmother's hit.
5. **Camera.** Find why the orbit was not seen (runner only, 1 s, rare triggers, reduced motion), then add both roles, new triggers and the notice for reduced motion. Evidence: a browser run recording angle and time scale, four screenshots.
6. **Art.** Models and textures from `assets-src/gameplay-v2/`: cash box, three officers, two grandmothers, two women, HUD icons. Procedural placeholders where a file is missing. Brighter hoodie for the runner (dark on dark asphalt today). Instance the crowd.
7. **UI and strings.** Wallet, bribe messages, grandmother message, reduced-motion notice, in Ukrainian and English. Controls help without jump and slide.
8. **Optional: caught cut-scene.** The `seq-caught-*` frames as a short sprite sequence on the result screen. Only if budgets allow.
9. **Balance and budgets.** Script that reports bundles per seed (min, median, max), the share of seeds where a perfect bot reaches $1,000, and how often an idle player is hit. `npm run budget` stays green: critical path <= 220 KB, +300 KB for new art, site <= 10 MB, <= 120 draw calls.
10. **Delivery.** Draft PR against `main`, no merge by the implementer. Unverified items listed: 60 fps on a real phone.

## Risks
| Risk | Answer |
|---|---|
| Officers unavoidable on some seeds | Telegraph rule plus a test over many seeds |
| Orbit becomes noise | Cooldown, only on four triggers |
| Old recordings break | Version 2, v1 skipped, nothing deleted |
| Budget overrun by people art | Atlas the characters, instance crowds, lite tier gets flat shapes |
| Two Opus tasks conflict | Strict order: skin merged first |

## Order of work
Skin PR #8 merged, then gameplay v2 PR, then a phone test by the owner.
