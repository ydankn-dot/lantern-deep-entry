# Lantern Deep

![make.fun competition](https://make.fun/badge/best-maze-game-20261212-1200.svg)
![rank](https://make.fun/badge/best-maze-game-20261212-1200/ydankn-dot/lantern-deep-entry/rank.svg)
![reward](https://make.fun/badge/best-maze-game-20261212-1200/ydankn-dot/lantern-deep-entry/reward.svg)

A maze game about one lantern, five depths, and keys hidden where the detour
hurts. Every depth is a procedurally grown maze — seeded, so the same seed
grows the same maze on every machine — with Sun Keys in far dead ends, a
sealed exit portal worth finding, gems that pay for exploring, thorn traps
on the fastest route, and sentries that patrol junctions and hunt when you
come close. Your minimap charts only the corridors you have walked, chalk
marks where you have been, and the clock counts every wrong turn.

Built for make.fun's [Make the best maze game](https://make.fun/c/best-maze-game-20261212-1200?ref=0a3zgsxr)
bounty (100 USDC prize pool).

## How it plays

- **Five depths**, each larger and better guarded: Ember Hollow,
  Mossbound Galleries, The Drowned Stair, Violet Undercroft, The Gilded Dark.
- **Keys before exit.** The green portal stays sealed until every Sun Key
  in the depth is held; the HUD, objectives and portal all count them.
- **A map that fills as you go.** The board dims uncharted corridors; the
  minimap only knows what you have walked. Click any charted corridor and
  the bearer walks there.
- **Tools that change the route.** A Key Compass that leans toward the
  nearest key, a Bright Wick that widens the lantern, an Hourglass worth
  25 seconds, an Ember Heart. All hidden in dead ends, all earned.
- **Wrong turns cost.** Thorn traps take 8 seconds, sentries take a heart
  and send you back to the entrance — but your map and chalk survive, so
  the retry is a plan, not a repeat.
- **Timed and counted.** Countdown, score, steps, gems, keys, hearts and
  percent charted are always on screen. Three difficulties: Story,
  Explorer, Peril. Dash with Shift, on a stamina bar.

Controls: `W A S D` / arrows to walk, `Shift` to dash, mouse click to walk
to a charted corridor, `P` pause, `R` restart depth, `M` sound. On-screen
buttons appear on touch devices. Sound is synthesised with WebAudio — no
audio files, no fonts, no network, no libraries.

## Run it

Requires Node.js 22.18 or later (only for the local server and hand-in;
the game itself is plain static files).

```sh
node serve.ts          # then open http://localhost:8080
```

Or serve `game/` with any static HTTP server and open `game/index.html`.

Hand in / verify the entry bundle:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

That copies `game/` and `screenshots/` to `out/` and writes
`out/dossier.json` with the kit's vendored `buildDossier`. Running it twice
writes identical bytes.

Screenshot states (deterministic staged runs of the real game):
`?shot=cover`, `?shot=start`, `?shot=deep`, `?shot=win`, each with
`&seed=1207` — see `shots.json`.

## Layout

- `game/index.html`, `game/style.css` — page chrome: HUD, panels, overlay.
- `game/src/config.js` — the five depths, difficulties, palettes, scoring.
- `game/src/random.js` — seeded PRNG; a seed fully decides a run.
- `game/src/maze.js` — maze carving, braiding, BFS, placement of keys,
  gems, tools, traps and sentries.
- `game/src/state.js` — the run: movement, clock, pickups, sentries, score.
- `game/src/render.js` — canvas board, lantern light, minimap, compass.
- `game/src/input.js` — keyboard, mouse click-to-walk, touch pad.
- `game/src/audio.js` — synthesised cues, no assets.
- `game/src/shots.js` — deterministic screenshot states.
- `game/src/main.js` — bootstrap, HUD, overlay, frame loop.
- `main.ts` — hand-in program; `vendor/makefun-game.ts` is the kit's
  dossier library, unchanged.

## License

MIT — see [LICENSE](LICENSE).
