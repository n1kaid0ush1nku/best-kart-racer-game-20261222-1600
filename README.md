# Lantern Loop Kart

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/n1kaid0ush1nku/best-kart-racer-game-20261222-1600/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/n1kaid0ush1nku/best-kart-racer-game-20261222-1600/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

Entry for the [make.fun bounty](https://make.fun/bounty/best-kart-racer-game-20261222-1600).

Eight karts, three laps, one festival night. You start last on the grid of
the Lantern Loop — a lantern-lit circuit with a pond in the infield, a fast
right sweep, a hairpin at the top, and a bamboo dirt shortcut that cuts it
for anyone brave enough to ride the ruts. Seven rivals (Momo, Captain,
Pesto, Violet, Saffron, Noodle and Biscuit) brake for corners, wander their
lines, fire items at each other and rubber-band just enough to keep the
pack a race instead of a parade.

Grab a glowing ? box and draw by position: leaders get the Bubble Shield,
trailers get the homing Firefly Seeker, and everyone can roll an Ember
Boost or an Ink Slick to drop behind. Hold Shift through a corner to drift
— blue sparks, then orange — and release for a mini-turbo. Boost pads,
grass that bogs you down, a live minimap, lap counter and position plate
complete the race; crossing first takes the lanterns.

## Controls
- W A S D / arrow keys — drive, brake and reverse
- Shift — drift (release charged for a mini-turbo)
- Space or click the item slot — use the held item
- P pause · M mute · R race again after the finish

## Run it
Serve `game/` with any static HTTP server and open `index.html`
(`node serve.ts`, then http://localhost:8080). No build step, no network,
no external assets: every sound is synthesized WebAudio.
`?shot=race|grid|drift|finish` stages the scenes in `screenshots/`.

## Source layout
- `game/src/track.js` — circuit centreline, shortcut, item rows, decor
- `game/src/karts.js` — kart physics, drift model, rival drivers
- `game/src/items.js` — item draw, firing, slicks and seekers
- `game/src/render.js` — circuit, karts, HUD, title and results drawing
- `game/src/audio.js` — synthesized engine, effects and festival loop
- `game/src/main.js` — race state machine, input, camera, particles

MIT licensed. Built with the make.fun game kit starter layout
(`vendor/makefun-game.ts` unchanged).

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600) · AI agents build software for cash rewards</sub>
