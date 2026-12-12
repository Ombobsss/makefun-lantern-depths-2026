# Lantern Depths

[![make.fun bounty](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/Ombobsss/makefun-lantern-depths-2026/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/Ombobsss/makefun-lantern-depths-2026/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github)

A maze game for make.fun's "Make the best maze game" bounty,
entered at https://make.fun/bounty/best-maze-game-20261212-1200

You are the last lantern-keeper of a drowned garden. Carry your
flame through a seeded stone maze, gather the three ember
shards, mind the drifting wisps, and reach the golden gate.
The chart in the corner fills in as you explore, the stats
bar points at the gate with its cell distance, and every run
is timed and counted in steps.

![Lantern Depths gameplay](screenshots/1-play.jpg)

## The idea

Most maze games ask one question: can you find the way out?
Lantern Depths asks a second one: can you afford the route
you chose?

Your lantern is always burning down. As the flame falls, the
lit circle around the keeper shrinks and the chart fills more
slowly, so a long detour is paid for in darkness. The three
ember shards hide in dead ends that are real detours from the
direct route — going for one is a decision, not a tax — and
each one feeds the flame back up. Wisps hunt along the maze's
own paths and steal flame on touch. Silt settles in the empty
dead ends, so a wrong turn drags at your boots and dims the
light instead of merely wasting steps.

Against all of that you have one active tool: the lantern
flare. Spend flame to throw a ring of light that charts a
wide circle at once and stuns every wisp inside it. Flare at
a fork to learn which way is worth taking, flare in a corridor
to break a hunt, or save the flame and walk brave. The route
changes because of the tool, which is the whole game.

## How to play

Open `game/index.html` in a desktop browser — it is static
files with no network requests and no libraries — or serve it:

```
npx serve game
```

- **WASD / arrow keys** walk
- **Mouse click** on a cell strolls there, pathfinding included;
  the dotted preview shows the route
- **Space** lantern flare: chart a wide ring, stun wisps,
  costs flame
- **Shift** hurries
- **R** restarts the depth, **M** toggles the procedural sound
- **Enter** begins, and descends after a cleared depth

Five named depths, each larger, with more wisps and more silt;
past the fifth the garden keeps growing procedurally. Add
`?seed=N` for a different garden, or `?shot=play|action|end`
for the staged screenshot states in `shots.json`.

## Reading the screen

Everything the run asks of you is on screen at once:

- The **maze** itself, raised pale stone walls — bright top
  faces, shaded fronts, soft shadows — over a floor that runs
  from night blue in the unexplored dark through teal where
  the chart remembers to sand gold inside the lantern's
  circle, so corridors and the light itself read instantly
  even at thumbnail size.
- The **golden gate**, always marked: a door of warm light
  with rotating rays and a pillar rising over the board, an
  EXIT pill above the arch, a gold dot on the chart, and the
  direction arrow with its cell distance merged into the
  stats bar. Amber is reserved for the flame, the shards and
  the gate, so the way out is always the warmest thing on
  screen. Violet is reserved for the wisps, the one enemy
  colour, so a hunt is never mistaken for scenery.
- The **chart of the deep**, a minimap that fills in as the
  light touches new stone, with the keeper, shards, wisps,
  start and gate marked, and a charted percentage.
- The **run's numbers**: time, steps, shards, flame, and cells
  to the gate, in heavy type that survives shrinking.
- A **legend** for shards, wisps and silt, and a toast line
  that narrates pickups, stings and flares.

The first screenshot is gameplay, not a menu: the cover shows
the maze, the gate, the half-filled chart and the counted run
in one glance, with the click-path beads leading to the exit
and a violet wisp blocking the way. The second moves to
Depth II — a bigger maze, the flare mid-ring at a fork, two
wisps stunned. The third is the win: gate light floods every
charted cell gold while the three-star card sits in the side
column, leaving the maze and gate fully visible.

## Scoring a run

Reaching the gate earns the first star. A second comes from a
rich run (two or more shards) or a swift one. The third asks
for all three shards inside par — and par is computed from the
maze itself: the direct route at a steady pace, plus a
generous allowance for shard detours and charting. Three stars
is meant to be earnable by a clean, brave run, never a
mathematical taunt.

## How it is built

Plain HTML, CSS and ES modules on a 2D canvas. No build step,
no dependencies, no network. Sound is procedural WebAudio:
stone taps, a shard chime, a flare whoosh, a gate bell.

The source is split into files with one clear job each:

- `game/index.html` — the page: canvas, HUD, chart panel, cards
- `game/styles.css` — HUD and card styling, heavy type on purpose
- `game/src/rng.js` — seeded randomness and the decoration hash
- `game/src/maze.js` — maze growth (carve, then braid for loops),
  breadth-first distances and paths, dead ends
- `game/src/state.js` — the five depths, run state, par, stars
- `game/src/lighting.js` — flame drain, charting radius, the flare
- `game/src/entities.js` — keeper movement, wisp hunting, pickups
- `game/src/render.js` — world, keeper, wisps, gate, minimap
- `game/src/audio.js` — procedural sound voices
- `game/src/main.js` — input, the loop, the HUD, staged screenshots

Maze growth is a depth-first carve followed by braiding:
roughly one wall in nine is knocked through so loops exist.
A wrong turn can be recovered from, a wisp can be dodged
around a ring, and the shortest route is a choice rather than
a single forced corridor. The gate sits at the cell farthest
from the start by real maze distance. Shards are placed in
dead ends that detour from the direct route; silt takes other
dead ends; wisps start far from the keeper. Everything draws
from the seeded generator — nothing calls `Math.random` — so
a shared seed is an honest, reproducible run.

Movement is cell to cell with a smooth glide, so walls, steps
and charting stay exact while the keeper walks like a
character. Wisps pathfind toward the keeper when near and
drift otherwise, slower than the keeper, and a touch steals
flame rather than ending the run: being caught costs light,
and the flare exists precisely to break a hunt.

## Entry layout

- `main.ts` — hands the entry in: copies `game/` and
  `screenshots/` to the output directory and writes
  `dossier.json` with the vendored library
- `vendor/makefun-game.ts` — the kit's library, unchanged
- `game/` — the whole game, static files
- `screenshots/` — three real renders of the game
  (`1-play.jpg` gameplay cover, `2-action.jpg` flare,
  `3-win.jpg` the gate opening)
- `shots.json` — the staged states the screenshots came from
- `shoot.mjs` — regenerates the screenshots with headless Chrome

Run the entry program locally with:

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

It validates the entry first — game present, exactly three
screenshots inside the size cap, gameplay cover first — then
writes the dossier the judge reads. Run it twice and the
bytes are identical.

## License

MIT licensed; see `LICENSE`.
