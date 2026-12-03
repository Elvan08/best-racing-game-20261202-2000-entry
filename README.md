# EMBER RING — Volcano Circuit GP

[![make.fun bounty](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/Elvan08/best-racing-game-20261202-2000-entry/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/Elvan08/best-racing-game-20261202-2000-entry/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

An original top-down racing game for the make.fun bounty
[**Make the best racing game**](https://make.fun/bounty/best-racing-game-20261202-2000).

The whole circuit fits one screen: a ring of asphalt around a live volcano,
with a long bottom straight under the crater, a hairpin spiked into the east
shoulder that punishes anyone who arrives brave, a fast northern sweep and a
kink on the west descent. Six cars, three laps, one winner.

- **Real arcade physics** — acceleration, braking, speed-sensitive steering,
  and a handbrake that collapses rear grip so the car slides: brake early for
  the sweepers, drift the hairpin.
- **A field that stays close** — five AI rivals with their own pace and nerve,
  pure-pursuit steering, corner speeds read from the track's curvature, and a
  gentle rubber band, so the pack is still arguing with you on lap three.
- **Surfaces that matter** — asphalt grips, the lava-rock shoulder slows you,
  and the ash beyond it bogs you down to a crawl while the field leaves.
- **Feel** — drift smoke, scrape sparks, speed streaks, a micro-shaking
  camera, and a synthesized WebAudio engine, drift screech and jingles. No
  audio files, no images: everything is drawn and sounded by the code.

## Play

Serve `game/` with any static file server and open it in a desktop browser —
no build step, no network:

```sh
node serve.ts   # then open http://localhost:8080
```

| Action | Keys |
| --- | --- |
| Drive | Arrow keys / WASD, or hold the mouse to steer at the pointer |
| Handbrake (drift) | Space / Shift |
| Start / restart | Enter or click |
| Pause | P or Esc |
| Sound on/off | M |

## Layout

- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to the
  output and writes the dossier with the kit's vendored library.
- `game/` — the playable game, plain static files. Its source is split by job:
  `config.js` (tuning, entrants, palette), `random.js` (seeded deals),
  `track.js` (the circuit: spline, curvature, corner speed profile),
  `cars.js` (car physics, the AI driver, collisions), `race.js` (countdown,
  laps, positions, results), `effects.js` (smoke, sparks, streaks),
  `audio.js` (WebAudio synth — no audio files), `input.js`,
  `render.js` (the volcano, the road, the cars, the HUD and screens),
  `shots.js` (screenshot scenes), `main.js` (the loop and screens).
- `screenshots/` — real renders of the game, staged by `game/src/shots.js`.
- `vendor/makefun-game.ts` — the make.fun kit library, unchanged.

MIT licensed — see `LICENSE`.
