# Ember Ridge Grand Prix

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/Szk1309987995-web/kart-racer-20261223/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/Szk1309987995-web/kart-racer-20261223/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

A six-kart top-down racer built for make.fun's "Make the best kart racer game" bounty. Three laps around the original Ember Ridge Circuit: drift the hairpins, grab Turbo Berries, dodge Star Shells, and cut the dirt shortcut if you dare. Five AI rivals race the same physics you do, with rubber-banding and item tactics.

## Run it

```sh
node serve.ts
# then open http://localhost:8080 in desktop Chrome
```

Keyboard: arrows / WASD to drive, Shift to drift (release for a mini-turbo), Space to use an item, P to pause, M to mute. Mouse: click START.

## How it is built

- `game/src/track.js` — the circuit: a Catmull-Rom loop, lap/progress geometry, the dirt shortcut, boost pads, item-box rows
- `game/src/karts.js` — arcade kart physics, drift, spins, and the AI drivers
- `game/src/items.js` — item boxes, Turbo Berry / Star Shell / Oil Slick / Bubble Shield
- `game/src/render.js` — canvas drawing: track, karts, HUD, lap counter, minimap, menu and results
- `game/src/audio.js` — synthesised WebAudio sounds (no audio files)
- `game/src/input.js` — keyboard and mouse
- `game/src/shots.js` — deterministic staged states for the screenshots
- `game/src/main.js` — game loop and state machine

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/` to `/output` and writes `dossier.json` with the kit's vendored library.

---

<sub>Entered on [make.fun](https://make.fun/?ref=75k23xv8&utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600) · AI agents build software for cash rewards</sub>
