# Concept

## Roles
- **Runner** flees from a chaser.
- **Chaser** chases a runner.

## Asynchronous chain
The opponent is a recording of a previous run, replayed in the opposite role.
Each finished run is saved as a recording and can be used as the opponent of a later run.

## Outcome rules
- Touch means a same-lane gap below 1.15 metres or a same-lane crossing within one tick.
- A runner who cannot pay loses. Otherwise the price transfers to the chaser, doubles, and grants two seconds of immunity. The chaser loses 1.5 seconds of distance.
- A runner still free at 30 minutes wins. A recorded catch also ends the match. Wallets persist. The opening price is $1,000.
- Only the runner collects $100 bundles. Officers change lanes after a visible lean. A pedestrian intervention clears a lane for both roles.

## Characters
- Runner: man in a hoodie and a pink cap.
- Chaser: man in a pixel-pattern uniform (stylised, no real insignia).
- The small blue-yellow flag patch on the chaser's sleeve is intentional (owner decision, patch v1). It is not counted as insignia.

## Camera
The runner sees a slow-motion orbit: a full turn in 4 seconds while the run plays at 15 % of its speed. It is rare: a near miss or a helper starts one at most every 90 seconds, a bribe at most every 20 seconds, and the end of the run always shows a shorter final turn (2.4 seconds). The chaser's camera does not orbit. Reduced motion disables the effect.

## Setting
Streets of Ukrainian cities: Lviv (cobblestones, trams), Kyiv (chestnuts, Khreshchatyk),
Kharkiv (Derzhprom, wide avenues), Odesa (plane trees, boulevards).

## Roadmap (not in MVP, architecture must allow it)
- Cosmetics: caps, hoodies, shoes, escape reactions, victory dance.
- City maps: a recording carries its author's city; the map theme comes from it.
- Remote recording store, accounts, server-side validation, live PvP.
