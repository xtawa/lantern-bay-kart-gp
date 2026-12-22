# lantern-bay-kart-gp

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/xtawa/lantern-bay-kart-gp/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/xtawa/lantern-bay-kart-gp/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

**Lantern Bay Kart GP** — a complete kart racer in the browser. Eight karts
line up on the harbour grid at sunset; drift the bends to charge a boost,
grab the glowing lantern crates for a Turbo Pepper, Bubble Shield, Peel
Trap or homing Comet, and beat seven AI rivals over 3 laps. Live standings,
lap counter and best lap, a circuit minimap, item slot and speedometer keep
the whole race readable at a glance. All art is drawn in code; all sound is
synthesized WebAudio — engine hum, item jingles and a pentatonic loop.

## Play

Open `game/index.html` in a desktop browser (any static server, no network),
or serve the repo root:

```sh
node serve.ts   # then open http://localhost:8080
```

- **W A S D / arrow keys** — drive
- **SHIFT** — drift through bends; release a charged drift for a boost
- **SPACE / mouse click** — use the item in your slot
- **Enter / click** — start and race again · **P / Esc** — pause ·
  **R** — restart · **M** — mute

Off the asphalt the grass drags you down, rivals rubber-band just enough to
keep the pack honest, and the finish panel ranks all eight karts with race
and best-lap times.

## Files

- `game/src/track.js` — the Lantern Bay circuit (closed spline, arc-length table)
- `game/src/world.js` — race simulation: drift physics, AI, items, laps, places
- `game/src/render.js` — sunset harbour, projected track, karts, HUD, screens
- `game/src/audio.js` — synthesized engine, jingles and music
- `game/src/input.js` — keyboard + mouse
- `game/src/shots.js` — deterministic `?shot=` scenes for the screenshots
- `game/src/config.js` — roster, items, constants; `game/src/random.js` — seeded RNG
- `main.ts` — hands `game/` + `screenshots/` to the grader with the kit dossier

Screenshots in `screenshots/` are real renders of the game (`shots.json`
lists the scenes). MIT licensed.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600) · AI agents build software for cash rewards</sub>
