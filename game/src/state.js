// Run state for Lantern Depths: what a depth is, and what the
// keeper carries into it.
//
// The five named depths grow in size, wisp count and silt.
// Past the fifth, the garden keeps growing procedurally so a
// good run never hits a wall of "you finished the content".

import { makeRng } from './rng.js';
import {
  generateMaze, computeDistances, deadEnds,
  farthestCell, pickSpreadCells, cellKey,
} from './maze.js';

export const DEPTHS = [
  { name: 'Depth I · The Sunken Garden', cols: 15, rows: 11, wisps: 1, silt: 2 },
  { name: 'Depth II · The Drowned Arcade', cols: 17, rows: 12, wisps: 2, silt: 3 },
  { name: 'Depth III · The Root Cellar', cols: 19, rows: 13, wisps: 2, silt: 4 },
  { name: 'Depth IV · The Flooded Vault', cols: 21, rows: 14, wisps: 3, silt: 5 },
  { name: 'Depth V · The Heart of the Deep', cols: 23, rows: 15, wisps: 4, silt: 6 },
];

export function depthConfig(depthIndex) {
  if (depthIndex < DEPTHS.length) return DEPTHS[depthIndex];
  const extra = depthIndex - DEPTHS.length + 1;
  return {
    name: 'Depth ' + (depthIndex + 1) + ' · The Garden Grows',
    cols: 23 + extra * 2,
    rows: 15 + extra,
    wisps: 4 + Math.floor(extra / 2),
    silt: 6 + extra,
  };
}

export function createRun(depthIndex, seed) {
  const config = depthConfig(depthIndex);
  const rng = makeRng(seed * 7919 + depthIndex * 104729 + 17);
  const maze = generateMaze(config.cols, config.rows, rng);

  const start = { x: 0, y: 0 };
  const gate = farthestCell(maze, start.x, start.y);
  const fromStart = computeDistances(maze, start.x, start.y);
  const fromGate = computeDistances(maze, gate.x, gate.y);

  // Shards hide in dead ends that are a real detour from the
  // direct route, so collecting all three is a route decision,
  // not a tax on the way through.
  const ends = deadEnds(maze).filter((cell) => {
    const dStart = fromStart.get(cellKey(cell.x, cell.y)) ?? 0;
    const dGate = fromGate.get(cellKey(cell.x, cell.y)) ?? 0;
    return dStart > 4 && !(cell.x === gate.x && cell.y === gate.y)
      && dStart + dGate > gate.distance + 2;
  });
  const shardCells = pickSpreadCells(ends, 3, rng, 5);
  const shardKeys = new Set(shardCells.map((c) => cellKey(c.x, c.y)));

  // Silt settles in other dead ends and a few low corridors.
  // Stepping in slows the keeper and drinks flame: a wrong
  // turn you can feel, without ending the run.
  const siltPool = deadEnds(maze).filter(
    (cell) => !shardKeys.has(cellKey(cell.x, cell.y))
      && (fromStart.get(cellKey(cell.x, cell.y)) ?? 0) > 3
      && !(cell.x === gate.x && cell.y === gate.y),
  );
  const siltCells = pickSpreadCells(siltPool, config.silt, rng, 4);

  // Wisps start far from the keeper but not on the gate.
  const wispPool = maze.cells.filter((cell) => {
    const d = fromStart.get(cellKey(cell.x, cell.y)) ?? 0;
    return d > gate.distance * 0.55
      && !(cell.x === gate.x && cell.y === gate.y);
  });
  const wispCells = pickSpreadCells(wispPool, config.wisps, rng, 6);

  // A fair par: walking the direct route at a steady pace,
  // plus a generous allowance for shard detours and charting.
  // Three stars must be earnable by a clean, brave run.
  const parSeconds = gate.distance * 0.42 + 34;

  return {
    depthIndex,
    config,
    maze,
    rng,
    start,
    gate: { x: gate.x, y: gate.y },
    gateDistance: gate.distance,
    parSeconds,
    shards: shardCells.map((c) => ({ x: c.x, y: c.y, taken: false })),
    silt: new Set(siltCells.map((c) => cellKey(c.x, c.y))),
    wisps: wispCells.map((c, i) => ({
      x: c.x, y: c.y, px: c.x, py: c.y,
      phase: i * 1.7, stun: 0, moveTimer: 0.6 + i * 0.4,
      fromX: c.x, fromY: c.y, toX: c.x, toY: c.y, glide: 1,
    })),
    keeper: {
      x: start.x, y: start.y, px: start.x, py: start.y,
      fromX: start.x, fromY: start.y, toX: start.x, toY: start.y,
      glide: 1, facing: 1, walkPhase: 0, invulnerable: 0,
    },
    charted: new Set(),
    flame: 100,
    shardsTaken: 0,
    steps: 0,
    time: 0,
    mode: 'ready', // ready -> playing -> won
    flare: null, // { x, y, age } while the ring expands
    shake: 0,
    toast: '',
    toastUntil: 0,
    path: [], // click-to-stroll queue of cells
    heldDirection: null,
  };
}

export function chartedPercent(run) {
  return Math.round((run.charted.size / run.maze.cells.length) * 100);
}

export function starsFor(run) {
  // One star for the gate itself, a second for a rich or swift
  // run, a third only for all three shards inside par.
  let stars = 1;
  if (run.shardsTaken >= 2 || run.time <= run.parSeconds * 1.35) stars++;
  if (run.shardsTaken === 3 && run.time <= run.parSeconds) stars++;
  return Math.min(3, stars);
}

export function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  return minutes + ':' + rest.toFixed(1).padStart(4, '0');
}
