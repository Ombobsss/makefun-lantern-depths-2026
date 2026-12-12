// The living things: keeper movement, wisp hunting, pickups.
//
// Movement is cell to cell with a smooth glide between cells,
// so the maze logic stays exact (walls, steps, charting) while
// the keeper still walks like a character, not a chess piece.
// Wisps hunt along real maze paths, slower than the keeper,
// and a touch steals flame rather than ending the run: being
// caught costs light and position, and the flare exists
// precisely to break a hunt.

import { DIRS, openNeighbours, findShortestPath, cellKey } from './maze.js';
import { revealAround, chartRadius, feedFlame, SHARD_FLAME } from './lighting.js';

const WALK_CELLS_PER_SECOND = 4.3;
const HURRY_MULTIPLIER = 1.55;
const SILT_MULTIPLIER = 0.55;

export function keeperSpeed(run, hurrying) {
  let speed = WALK_CELLS_PER_SECOND;
  if (hurrying) speed *= HURRY_MULTIPLIER;
  if (run.silt.has(cellKey(run.keeper.x, run.keeper.y))) {
    speed *= SILT_MULTIPLIER;
  }
  return speed;
}

function beginStep(run, nextX, nextY, events) {
  const keeper = run.keeper;
  keeper.fromX = keeper.x;
  keeper.fromY = keeper.y;
  keeper.toX = nextX;
  keeper.toY = nextY;
  keeper.glide = 0;
  if (nextX !== keeper.x) keeper.facing = nextX > keeper.x ? 1 : -1;
  keeper.x = nextX;
  keeper.y = nextY;
  run.steps++;
  events.push('step');
  revealAround(run, keeper.x, keeper.y, chartRadius(run));
}

export function updateKeeper(run, dt, input, events) {
  const keeper = run.keeper;
  if (keeper.invulnerable > 0) keeper.invulnerable -= dt;

  if (keeper.glide < 1) {
    keeper.glide = Math.min(1, keeper.glide + dt * keeperSpeed(run, input.hurry));
    const t = keeper.glide;
    // Ease the ends of each cell so walking feels weighted.
    const eased = t * t * (3 - 2 * t);
    keeper.px = keeper.fromX + (keeper.toX - keeper.fromX) * eased;
    keeper.py = keeper.fromY + (keeper.toY - keeper.fromY) * eased;
    keeper.walkPhase += dt * 11;
    if (keeper.glide >= 1) arriveAtCell(run, events);
    return;
  }
  keeper.px = keeper.x;
  keeper.py = keeper.y;

  // A click-to-stroll path yields to any held direction.
  if (input.direction) run.path = [];
  if (input.direction) {
    const dir = DIRS.find((d) => d.name === input.direction);
    const cell = run.maze.at(keeper.x, keeper.y);
    if (dir && !cell.walls[dir.wall]) {
      beginStep(run, keeper.x + dir.dx, keeper.y + dir.dy, events);
    } else if (dir && !input.bumpCooling) {
      events.push('bump');
      input.bumpCooling = true;
    }
    return;
  }
  input.bumpCooling = false;

  if (run.path.length) {
    const next = run.path.shift();
    const neighbours = openNeighbours(run.maze, keeper.x, keeper.y);
    if (neighbours.some((n) => n.x === next.x && n.y === next.y)) {
      beginStep(run, next.x, next.y, events);
    } else {
      run.path = [];
    }
  }
}

function arriveAtCell(run, events) {
  const keeper = run.keeper;
  for (const shard of run.shards) {
    if (!shard.taken && shard.x === keeper.x && shard.y === keeper.y) {
      shard.taken = true;
      run.shardsTaken++;
      feedFlame(run, SHARD_FLAME);
      events.push('shard');
    }
  }
  if (run.silt.has(cellKey(keeper.x, keeper.y))) events.push('silt');
  if (keeper.x === run.gate.x && keeper.y === run.gate.y) {
    run.mode = 'won';
    events.push('gate');
  }
}

export function collectEmberShard(run) {
  // Kept as a named step for the staged screenshots, which
  // place the keeper beside a shard already gathered.
  const shard = run.shards.find((s) => !s.taken);
  if (!shard) return false;
  shard.taken = true;
  run.shardsTaken++;
  return true;
}

export function updateWisps(run, dt, events) {
  for (const wisp of run.wisps) {
    wisp.phase += dt * 2.4;
    if (wisp.stun > 0) {
      wisp.stun -= dt;
      continue;
    }
    if (wisp.glide < 1) {
      wisp.glide = Math.min(1, wisp.glide + dt * 1.9);
      const t = wisp.glide;
      wisp.px = wisp.fromX + (wisp.toX - wisp.fromX) * t;
      wisp.py = wisp.fromY + (wisp.toY - wisp.fromY) * t;
      continue;
    }
    wisp.px = wisp.x;
    wisp.py = wisp.y;
    wisp.moveTimer -= dt;
    if (wisp.moveTimer > 0) continue;
    wisp.moveTimer = 0.22;

    // Hunt when the keeper is charted-near, drift otherwise.
    // The seeded rng keeps a shared seed honest.
    const distToKeeper = Math.abs(wisp.x - run.keeper.x)
      + Math.abs(wisp.y - run.keeper.y);
    let next = null;
    if (run.mode === 'playing' && distToKeeper <= 7) {
      const path = findShortestPath(
        run.maze, wisp.x, wisp.y, run.keeper.x, run.keeper.y,
      );
      if (path && path.length) next = path[0];
    }
    if (!next) {
      const options = openNeighbours(run.maze, wisp.x, wisp.y);
      if (options.length) {
        next = options[Math.floor(run.rng() * options.length)];
      }
    }
    if (next) {
      wisp.fromX = wisp.x;
      wisp.fromY = wisp.y;
      wisp.toX = next.x;
      wisp.toY = next.y;
      wisp.glide = 0;
      wisp.x = next.x;
      wisp.y = next.y;
    }
  }

  // A touch steals flame and knocks the keeper's nerve:
  // brief invulnerability, a shake, and the wisp recoils.
  if (run.mode !== 'playing' || run.keeper.invulnerable > 0) return;
  for (const wisp of run.wisps) {
    if (wisp.stun > 0) continue;
    const dx = wisp.px - run.keeper.px;
    const dy = wisp.py - run.keeper.py;
    if (dx * dx + dy * dy < 0.32) {
      run.flame = Math.max(0, run.flame - 16);
      run.keeper.invulnerable = 1.6;
      run.shake = 0.45;
      wisp.stun = 1.1;
      events.push('sting');
      break;
    }
  }
}
