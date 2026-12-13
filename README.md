# Tidewall Gambit — turn-based tactics vs the rising tide

[![make.fun competition](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/erzav31/tidewall-gambit-tactics/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/erzav31/tidewall-gambit-tactics/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

Entry for the make.fun bounty [Make the best turn-based tactics game](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600).

**The twist:** every 2 rounds the tide floods one more row of the 12×9 grid from the south.
Flooded tiles deal 4 damage a round and cost double movement, so your 5-hero banner
(Tideblade, Longbow, Stormcaller, Lanternbearer, Pikewarden — 5 cooldown abilities) is
pushed north into 7 foe kinds across 3 campaign maps, ending at THE TIDEWARDEN and his
Siege Crabs at the seawall gate.

- Speed-based turn order shown as chips, fastest first; blue move range with per-tile costs,
  red strike range with exact damage numbers (`☠` = lethal) before you commit.
- One honest damage formula: ATK − DEF, −3 in reedwood cover, +2 for a true flank,
  halved against a guarding Tideblade who ripostes for 6. Hills grant +1 range.
- Enemy AI scores every reachable tile: kills first, then damage, flees floodwater,
  takes cover and hills, ranged foes refuse melee. Seeded and deterministic.
- Keyboard + mouse, WebAudio synth sounds, zero network requests, zero dependencies.

## Play

Serve `game/` with any static server and open `index.html`, e.g. `npx serve game`.
Click a blue tile to move, a red-ringed foe to attack, `Q` for ability, `Space` to wait,
arrows/WASD + `Enter` for full keyboard play, `R` to restart.

## Layout

- `game/src/config.js` — 5 hero classes, 7 foe kinds, terrain, 3 maps
- `game/src/state.js` — pure battle rules (initiative, Dijkstra movement, damage, tide, abilities)
- `game/src/ai.js` — foe planning and execution
- `game/src/render.js` — canvas board, silhouettes, range overlays
- `game/src/main.js` — input, panels, turn pacing
- `game/src/shots.js` — screenshot staging through the real rules
- `main.ts` — make.fun hand-in program (Node 22) writing the dossier via `vendor/makefun-game.ts`

MIT licensed. Original names, art and code; no assets, no libraries.
