# Phone results from the `?perf=1` overlay

Numbers below are read from the owner's screenshots of the overlay's result panel (the screenshots are not committed: the phone's status bar is in them). Each row names its build, tier and how the tier was chosen. All sessions were short (under one minute of play), so they say nothing about heat or throttling: the 30-minute soak in the [runbook](README.md) is not done.

Device: Pixel 6 Pro, Android 17, Chrome 158, 8 cores, 8 GB, GPU string `ANGLE (ARM, Mali-G78, OpenGL ES 3.2)`, screen 412x892, pixel ratio drawn 1.50 (canvas 535x972), display at 60 Hz. Set `city-6`, role runner, Wi-Fi. 2026-12-15.

| Build (head) | Tier, chosen by | Frames in runs | p50 / p95 / worst ms | Over 16.7 / 33.3 ms | Calls / triangles (last frame) | Load menu / run ms | Governor |
|---|---|---:|---|---|---|---|---|
| 66300a5 | lite, auto (reason `weak`) | last 600 | 16.7 / 16.8 / 33.3 | 3.5 % / 0.0 % | 12 / 14.4k | not read | no change |
| 66300a5 | max, `?tier=max`, run 1 | 1,534 | 16.8 / 17.0 / 74.9 | 2.7 % / 0.1 % | 25 / 53.4k | 3,512 / 2,713 | no change |
| 66300a5 | max, `?tier=max`, runs 1-2 | 2,186 | 16.8 / 17.0 / 74.9 | 2.8 % / 0.0 % | 30 / 65.0k | 3,512 / 1,034 (second run) | no change |
| a9c458a (`index-B5EyRw0j.js`) | max, auto (rule `none`) | 2,525 | 16.8 / 17.0 / 33.5 | 3.2 % / 0.0 % | 25 / 58.4k | 2,198 / 948 (repeat visit) | no change |

What they show:

- Max holds 60 frames a second on this phone in short sessions, with 25 to 30 draw calls and 53k to 65k triangles in view.
- On 66300a5 auto chose lite although the device passes every device check. The overlay on a9c458a printed `downlink 1.75`: the browser's downlink estimate was under the old 2 Mbit/s rule. That rule is removed (`game/src/tier.ts` `baseReason`, `game/tests/tier-network.test.ts`); auto now starts on max on this phone.
- The heap line read a flat 9.5 MB in every screenshot: a coarse figure, not usable as a memory measurement.

Not measured: 30 minutes of play (heat, throttling, governor drops), a 120 Hz display mode, medium tier on this phone, the chaser role, any other phone.
