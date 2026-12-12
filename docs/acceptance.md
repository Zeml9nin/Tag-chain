# Acceptance checklist

- [ ] `cd game && npm install && npm run dev` starts the game
- [ ] `cd game && npm test` passes
- [ ] Playable as runner on first launch (bot recordings available)
- [ ] Playable as chaser on first launch
- [ ] A finished run is saved and can be used as an opponent in a later run
- [ ] Slow-motion 360 effect fires on all three triggers and respects the 8 s cooldown
- [ ] "Reduce camera motion" disables the effect
- [ ] All UI text comes from the uk and en string tables
- [ ] Adding a cosmetic item follows the README steps (max 3) and touches no core file
- [ ] Adding a city map theme follows the README steps (max 4) and touches no core file
- [ ] Swapping in a remote recording store follows the README steps (max 3)
- [ ] Recording format has `v`, `cityId`, `mapThemeId`, `cosmetics` from day one
- [ ] Simulation is deterministic: same seed and inputs give the same state
