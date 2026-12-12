# Concept

## Roles
- **Runner** flees from a chaser.
- **Chaser** chases a runner.

## Asynchronous chain
The opponent is a recording of a previous run, replayed in the opposite role.
Each finished run is saved as a recording and can be used as the opponent of a later run.

## Outcome rules
- Chaser wins when it touches the runner: same lane and either |z distance| < `CATCH_DISTANCE` on the same tick, or the two pass each other during that tick (the sign of runner z - chaser z changes).
- Runner wins when the timer (default 60 s) ends untouched.

## Characters
- Runner: man in a hoodie and a pink cap.
- Chaser: man in a pixel-pattern uniform (stylised, no real insignia).
- The small blue-yellow flag patch on the chaser's sleeve is intentional (owner decision, patch v1). It is not counted as insignia.

## Camera
For the runner, a cinematic 360-degree orbit with slow motion fires on:
1. a special obstacle cleared,
2. a sharp drop in distance to the chaser,
3. the chaser catching up.

Cooldown 8 s, duration 0.6-1.2 s, time scale about 0.25. Input stays active.
A "reduce camera motion" setting disables it.

## Setting
Streets of Ukrainian cities: Lviv (cobblestones, trams), Kyiv (chestnuts, Khreshchatyk),
Kharkiv (Derzhprom, wide avenues), Odesa (plane trees, boulevards).

## Roadmap (not in MVP, architecture must allow it)
- Cosmetics: caps, hoodies, shoes, escape reactions, victory dance.
- City maps: a recording carries its author's city; the map theme comes from it.
- Remote recording store, accounts, server-side validation, live PvP.
