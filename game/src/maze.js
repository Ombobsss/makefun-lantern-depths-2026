// Maze growth and pathfinding for Lantern Depths.
//
// A depth is a grid of cells. Each cell remembers which of its
// four walls still stand. Growth is a depth-first carve, then a
// few extra walls are knocked through ("braiding") so the maze
// has loops: a wrong turn can be recovered from, a wisp can be
// dodged around a ring, and the shortest route is a choice
// rather than a single forced corridor.

import { shuffle } from './rng.js';

export const DIRS = [
  { name: 'north', dx: 0, dy: -1, wall: 0, opposite: 2 },
  { name: 'east', dx: 1, dy: 0, wall: 1, opposite: 3 },
  { name: 'south', dx: 0, dy: 1, wall: 2, opposite: 0 },
  { name: 'west', dx: -1, dy: 0, wall: 3, opposite: 1 },
];

export function cellKey(x, y) {
  return x + ',' + y;
}

export function generateMaze(cols, rows, rng) {
  const cells = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      cells.push({ x, y, walls: [true, true, true, true] });
    }
  }
  const at = (x, y) => cells[y * cols + x];

  // Depth-first carve from the entrance corner.
  const visited = new Set([cellKey(0, 0)]);
  const stack = [at(0, 0)];
  while (stack.length) {
    const cell = stack[stack.length - 1];
    const options = DIRS.filter((dir) => {
      const nx = cell.x + dir.dx;
      const ny = cell.y + dir.dy;
      return nx >= 0 && ny >= 0 && nx < cols && ny < rows
        && !visited.has(cellKey(nx, ny));
    });
    if (!options.length) {
      stack.pop();
      continue;
    }
    const dir = options[Math.floor(rng() * options.length)];
    const next = at(cell.x + dir.dx, cell.y + dir.dy);
    cell.walls[dir.wall] = false;
    next.walls[dir.opposite] = false;
    visited.add(cellKey(next.x, next.y));
    stack.push(next);
  }

  // Braid: open a few extra walls so loops exist, but keep
  // the stone dense — a maze should look like a maze, with
  // corridors one cell wide and dead ends worth fearing.
  // Border walls are never touched.
  for (const cell of cells) {
    for (const dir of DIRS) {
      const nx = cell.x + dir.dx;
      const ny = cell.y + dir.dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (cell.walls[dir.wall] && rng() < 0.055) {
        cell.walls[dir.wall] = false;
        at(nx, ny).walls[dir.opposite] = false;
      }
    }
  }

  return { cols, rows, cells, at };
}

export function openNeighbours(maze, x, y) {
  const cell = maze.at(x, y);
  const result = [];
  for (const dir of DIRS) {
    if (cell.walls[dir.wall]) continue;
    const nx = x + dir.dx;
    const ny = y + dir.dy;
    if (nx < 0 || ny < 0 || nx >= maze.cols || ny >= maze.rows) continue;
    result.push({ x: nx, y: ny, dir });
  }
  return result;
}

export function computeDistances(maze, fromX, fromY) {
  // Breadth-first distances from one cell to everywhere.
  // Used for the gate distance readout, wisp hunting and
  // choosing where shards and silt are worth placing.
  const dist = new Map([[cellKey(fromX, fromY), 0]]);
  const queue = [{ x: fromX, y: fromY }];
  for (let head = 0; head < queue.length; head++) {
    const here = queue[head];
    const d = dist.get(cellKey(here.x, here.y));
    for (const next of openNeighbours(maze, here.x, here.y)) {
      const key = cellKey(next.x, next.y);
      if (!dist.has(key)) {
        dist.set(key, d + 1);
        queue.push(next);
      }
    }
  }
  return dist;
}

export function findShortestPath(maze, fromX, fromY, toX, toY) {
  // Breadth-first path, returned as the cells to walk through
  // (excluding the start, including the destination).
  if (fromX === toX && fromY === toY) return [];
  const parent = new Map([[cellKey(fromX, fromY), null]]);
  const queue = [{ x: fromX, y: fromY }];
  for (let head = 0; head < queue.length; head++) {
    const here = queue[head];
    if (here.x === toX && here.y === toY) break;
    for (const next of openNeighbours(maze, here.x, here.y)) {
      const key = cellKey(next.x, next.y);
      if (!parent.has(key)) {
        parent.set(key, here);
        queue.push(next);
      }
    }
  }
  if (!parent.has(cellKey(toX, toY))) return null;
  const path = [];
  let cursor = { x: toX, y: toY };
  while (cursor && !(cursor.x === fromX && cursor.y === fromY)) {
    path.push(cursor);
    cursor = parent.get(cellKey(cursor.x, cursor.y));
  }
  return path.reverse();
}

export function deadEnds(maze) {
  // Cells with three walls standing: the natural hiding places
  // for ember shards, and the places a wrong turn should cost
  // something, so silt settles in some of the empty ones.
  return maze.cells.filter(
    (cell) => cell.walls.filter(Boolean).length === 3,
  );
}

export function farthestCell(maze, fromX, fromY) {
  const dist = computeDistances(maze, fromX, fromY);
  let best = { x: fromX, y: fromY };
  let bestDist = -1;
  for (const cell of maze.cells) {
    const d = dist.get(cellKey(cell.x, cell.y)) ?? 0;
    if (d > bestDist) {
      bestDist = d;
      best = cell;
    }
  }
  return { x: best.x, y: best.y, distance: bestDist };
}

export function pickSpreadCells(candidates, count, rng, minGap) {
  // Pick cells that are not huddled together, so the three
  // shards pull the keeper across the whole depth.
  const pool = shuffle([...candidates], rng);
  const picked = [];
  for (const cell of pool) {
    if (picked.length >= count) break;
    const farEnough = picked.every(
      (other) => Math.abs(other.x - cell.x) + Math.abs(other.y - cell.y) >= minGap,
    );
    if (farEnough) picked.push(cell);
  }
  for (const cell of pool) {
    if (picked.length >= count) break;
    if (!picked.includes(cell)) picked.push(cell);
  }
  return picked;
}
