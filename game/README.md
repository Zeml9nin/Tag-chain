# Tag Chain · Доганялки / У квача

Use Node.js 22.12+ or 24, npm and a WebGL 2 browser. From the directory containing the extracted project, run

    cd game
    npm install
    npm run dev

Open the URL Vite prints. Run `npm test` for Vitest or `npm run build` for strict type checking and static production output. Only three.js ships as a runtime dependency.

The build is served below `/Tag-chain/` (GitHub Pages). For another host or path set `BASE`, for example `BASE=./ npm run build`. `npm run budget` checks the size, texture and scene budgets on `dist/` (its runtime part needs Playwright with Chromium; `-- --static-only` skips it). `npm run assets` regenerates the photo textures and `npm run shots` writes screenshots to `docs/skin/`; both need Playwright too.

## Play

Choose Runner to escape for 40 simulation seconds or Chaser to tag the runner. Switch lanes with left/right arrows, A/D, or a sideways swipe. Watch the officer's lean and amber chevron before a sidestep. A hit costs 3 m. Pedestrians sometimes swing a bag, clearing a lane for both players for 3 seconds.

The runner can collect two to four $100 bundles per course (three on most courses). On the first touch, a runner with $1,000 automatically pays the chaser, gains two seconds of immunity and sets the chaser back by 1.5 seconds of travel. Each payment doubles the next price. Insufficient funds end the run. The local wallet carries over, while the price resets. A touch requires matching lanes and a gap below 1.15 m or a same-tick crossing.

Both roles see an eased 1.6 s orbit for close passes, payments, pedestrian help and the result. Events share five seconds of cooldown. A final turn can bypass that cooldown. Reduce camera motion disables turns and time scaling.

Run `npm run balance -- --all` for per-seed data. After building, `npm run orbit` uses Playwright and Chromium like the budget tool. It records both roles and captures four views under `docs/v2/`. See [the report](../docs/v2/report.md).

## Graphics tiers

| Tier | Look | Downloads |
| --- | --- | --- |
| Lite | The original flat look: coloured boxes, no textures | Nothing beyond the page itself |
| Photo (medium) | Photo look of the city and characters: textured street, one sun plus a small environment map, ACES tone mapping and a colour grade, blob shadows. Pixel ratio up to 1.5 | The city's photo look and both character looks, once per session |
| Photo HD (high) | Same as medium with pixel ratio up to 2 and stronger texture filtering | Same as medium |

No tier uses real-time shadow maps, SSAO or bloom. The game starts in lite, so the menu appears before any photo asset. With **Graphics: Auto** it measures the first frames of the menu and reads the device hints (memory, cores, GPU name, touch screen): software rendering, under 3 GB, under 4 cores or a median frame over 24 ms gives lite; phones get at most medium; high needs 8 GB, 8 cores, a mouse and fast frames. The menu's Graphics control overrides this and the choice is stored under `tag-chain.tier`; `?tier=lite|medium|high` in the URL overrides it for one load. A photo tier downloads the looks in the background with a bar under the title; starting a run before they arrive shows a loading screen with progress. If a download fails the game stays lite and says so next to the control. Tiers change art only: the simulation, courses and recordings are the same in every tier.

## Code map

- `game/src/main.ts` owns the run, recording store, fixed-step accumulator and teardown.
- `game/src/simulation.ts` generates a seeded course and returns the next state with ordered event dispatches. Each actor has an independent item cursor. The public step never mutates its inputs.
- `game/src/types.ts` defines events and the v2 JSON contract. `game/src/recordings.ts` resolves content, builds five scripted recordings, reads ordered action pairs and implements storage.
- `game/src/config.ts` contains gameplay tunables. Preserve v2 physics, content IDs, course generation and action semantics for reproducibility.
- `game/src/render.ts`, `game/src/models.ts` and `game/src/street.ts` own graphics. Head, torso, feet and fx slots belong to each character. Flee-react and win-dance currently use run motion.
- `game/src/tier.ts` detects and stores the tier; `game/src/photo.ts` loads a theme's and both characters' photo looks and tracks download progress; `game/src/look.ts` holds the look contracts. `game/src/skins/` contains the Kyiv photo look (`kyiv.ts`, `kyiv-geometry.ts`, `atmosphere.ts`), the photo characters (`people.ts`, `poses.ts`), texture loading and mesh helpers (`kit.ts`), the atlas layout (`layout.json`) and the generated images (`assets/`, see `game/ASSETS.md`). `game/tools/` holds the texture painter, budget and screenshot scripts.
- `game/src/camera.ts` and `game/src/ui.ts` subscribe to the run bus. Input and translated strings are separate.
- `game/tests/game.test.ts` exercises both roles, simulation, storage, content resolution and camera timing. `game/tests/patch.test.ts` holds the patch-v1 regression tests, including a check that every export and public member has JSDoc.

## Recording contract

The store takes the local role and returns an opposite-role recording. It prefers unused player recordings, then nearest rating, then newest. If none exist it rotates scripted recordings. Local records are append-only under `tag-chain.v2`, with used indices in `tag-chain.v2.used`. Records that fail `validate()` (corrupt or from a newer version) are skipped but kept. Storage is per browser origin and subject to quota. A failed save is reported on the result screen.

Tick zero is the first step. L and R change lane. Legacy J and S are parsed and ignored. Equal-tick actions keep insertion order. After the final action the opponent continues without new inputs. The result is the winning role. Depth zero identifies a scripted recording. A new recording carries the course seed, the author's own city, theme and cosmetic IDs. The opponent selects the current street. The course depends only on the seed, so a recording replays the same in any city. Kyiv is the only included city.

Version 2 adds startWallet. The local author starts from `tag-chain.wallet.v2`, the opponent from its recording. The same pair of recordings on the same seed reproduces the same transfers. The store leaves v1 keys untouched and rejects v1 data in v2. For future versions, use an explicit version branch and version the simulation if rules change. Recordings also carry `course`, the course generator revision (`courseRevision` in `world.ts`, now 2). Stored recordings from another revision (none means 1) are skipped, not deleted, because their inputs would replay on a different course. Bump it whenever `generate()` changes.

## Add a cosmetic

1. Export a typed Cosmetic, with a one-line JSDoc comment, from a definition file such as `game/src/berry.ts` with `{ id: 'berry', slot: 'cap', tint: 0xb12c82 }`.
2. Import it in `game/src/content.ts` and register once with `content.cosmetics.register(berry)`.
3. Equip it through `defaults.cap = 'berry'` after registration or set the cap ID on a new recording before load. Keep old IDs registered.

## Add a city map theme

1. Export a MapTheme, with a one-line JSDoc comment, in a new definition file such as `game/src/lviv.ts`. Give it unique id and cityId values, a `name` in every language (`{ uk: 'Львів', en: 'Lviv' }`), a palette, nonempty building colours and supported props. A theme changes art only, never the course.
2. Import the definition in `game/src/content.ts` and call `content.themes.register(lviv)`.
3. To make it the local player's city, add `home.theme = 'lviv-day'` after that line in `game/src/content.ts`. New recordings then carry it, and the menu shows its name. Switch roles to see the author's theme.

## Add a city skin (photo look)

1. Add the city's MapTheme as in the guide above (lite always works with it).
2. Paint or add its images: copy the Kyiv painters in `game/tools/paint/street.js` to new painter names (or replace their output with CC0 photos, recorded in `game/ASSETS.md`), add the names to the `jobs` list in `game/tools/make-assets.mjs` and the `themeImages` list in `game/tools/budget.mjs`, then run `npm run assets`.
3. Add `game/src/skins/lviv.ts` exporting `load(): Promise<StreetLook>` (with a one-line JSDoc comment); the simplest start is a copy of `skins/kyiv.ts` that loads your image names.
4. In the theme definition add `photo: () => import('./skins/lviv').then((m) => m.load())`. It is downloaded only on the photo tiers; run `npm run build && npm run budget`.

Register officers, pedestrians and bundles with stable IDs in content.ts. The shared course and crowd are independent of street art. Keep authored maps compatible with the same seeded schedule.

## Swap in a remote store

1. Implement RecordingStore in `game/src/remote.ts`. Implement async save, list and pickOpponent with the same signatures, and give the class and each public member a JSDoc comment. Return the opposite role. When the remote list has none, fall back to `scriptedRecordings()` from `game/src/recordings.ts`.
2. Pass every incoming item through `validate()` from `game/src/recordings.ts`, which checks the shape and migrates supported versions; skip items it rejects. Preserve input order, author metadata and seed.
3. In `game/src/main.ts` import RemoteRecordingStore and replace the single store initializer. No changes to simulation, camera or UI are needed.
