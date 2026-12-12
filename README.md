# LANTERNDEEP — a maze descent in twelve depths

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/nocteaquilaeking/makefun-maze-game-20261212/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/nocteaquilaeking/makefun-maze-game-20261212/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

An original maze game built for the make.fun bounty
["Make the best maze game"](https://make.fun/bounty/best-maze-game-20261212-1200).
You are the lantern keeper, descending twelve named procedural depths —
from The Threshold to LANTERNDEEP itself. Brass keys hide in the dead
ends; the chained EXIT arch only opens when every one is found. Silver
keys open portcullis shortcuts, cracked amber walls can be smashed with
limited charges, chalk marks your wrong turns, and lantern oil widens
your light. Three kinds of warden patrol the corridors: a dead end
stirs them, a catch costs a heart and ten seconds. Every run is timed
and step-counted against par, the side map fills in as you explore,
and finishing fast earns gold.

## Play

Open `game/index.html` in a desktop browser (or `node serve.ts` and
visit the printed address). No network, no build step, no dependencies.

- **WASD / arrow keys** move, **click a corridor** to walk there
- **SPACE** smashes a cracked wall, **C** drops a chalk mark
- **P** pause, **R** retry, **H** help, **M** mute

## Structure

- `game/src/config.js` — the twelve depths and the palette
- `game/src/maze-gen.js` — recursive-backtracker carving, braiding, placement
- `game/src/world.js` — keeper, wardens, tools, clock and count
- `game/src/render.js` — all canvas art: stone, fog, HUD, filling map
- `game/src/input.js`, `game/src/audio.js`, `game/src/shots.js`, `game/src/main.js`
- `main.ts` — hands the game in: copies `game/` + `screenshots/` to
  `/output` and writes `dossier.json` via `vendor/makefun-game.ts`

MIT licensed. All art, names and sounds are original and procedural.
