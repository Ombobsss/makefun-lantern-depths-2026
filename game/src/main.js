// Lantern Depths — entry point: input, the game loop, the HUD
// and the staged screenshot states.
//
// The keeper walks with WASD or arrows, strolls to a clicked
// cell along a real path, and spends flame on a lantern flare
// with Space. Every run is timed and counted in steps, the
// chart fills as the light touches new stone, and the gate is
// always marked — by its beam in the world, its gold dot on
// the chart, and the compass arrow in the stats bar.

import { createRun, chartedPercent, starsFor, formatTime } from './state.js';
import {
  computeDistances, findShortestPath, cellKey, openNeighbours,
} from './maze.js';
import {
  revealAround, chartRadius, updateFlame,
  triggerLanternFlare, updateFlare,
} from './lighting.js';
import { updateKeeper, updateWisps } from './entities.js';
import { drawWorld, drawMinimap, layoutFor } from './render.js';
import {
  initAudio, toggleSound, playStepTone, playBumpTone,
  playShardChime, playFlareWhoosh, playWispSting, playGateBell,
} from './audio.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 29);
const shot = params.get('shot');

const canvas = document.getElementById('world');
const ctx = canvas.getContext('2d');
const minimapCtx = document.getElementById('minimap').getContext('2d');
const el = (id) => document.getElementById(id);

let run = createRun(0, seed);
let lastGateDistance = null;
const input = { direction: null, hurry: false, bumpCooling: false };
const heldKeys = [];

function beginDepth(depthIndex) {
  run = createRun(depthIndex, seed);
  lastGateDistance = null;
  revealAround(run, run.keeper.x, run.keeper.y, chartRadius(run));
  el('depth-name').textContent = run.config.name;
  el('winscreen').classList.add('hidden');
  el('stats').style.visibility = 'visible';
  document.body.dataset.mode = 'play';
  run.wonAt = null; // render.js floods the maze with gate light once set
  showToast(run.config.name + ' — find the golden gate');
}

function showToast(text) {
  const toast = el('toast');
  toast.textContent = text;
  toast.classList.add('show');
  run.toastUntil = performance.now() + 2600;
}

function startPlaying() {
  initAudio();
  if (run.mode === 'ready') {
    run.mode = 'playing';
    el('startscreen').classList.add('hidden');
    showToast('The flame is lit — chart the deep');
  }
}

function handleEvents(events) {
  for (const event of events) {
    if (event === 'step') {
      playStepTone(run.silt.has(cellKey(run.keeper.x, run.keeper.y)));
    } else if (event === 'bump') {
      playBumpTone();
    } else if (event === 'shard') {
      playShardChime();
      showToast('Ember shard ' + run.shardsTaken + ' of 3 — flame restored');
    } else if (event === 'silt') {
      showToast('Silt drags at your boots and dims the flame');
    } else if (event === 'sting') {
      playWispSting();
      showToast('A wisp stole your flame — flare it with Space');
    } else if (event === 'gate') {
      playGateBell();
      showWinCard();
    }
  }
}

function showWinCard() {
  el('win-eyebrow').textContent = run.config.name.toUpperCase() + ' CLEARED';
  el('win-time').textContent = formatTime(run.time);
  el('win-steps').textContent = String(run.steps);
  el('win-shards').textContent = run.shardsTaken + ' / 3';
  el('win-charted').textContent = chartedPercent(run) + '%';
  const stars = starsFor(run);
  el('win-stars').innerHTML =
    '★'.repeat(stars) + '<span class="dim">' + '★'.repeat(3 - stars) + '</span>';
  el('winscreen').classList.remove('hidden');
  el('startscreen').classList.add('hidden');
  // The card carries the numbers now; the top bar would only
  // repeat them, so it steps aside and the chart stays.
  el('stats').style.visibility = 'hidden';
  el('toast').classList.remove('show');
  document.body.dataset.mode = 'won';
  // The gate's light spreads back through the charted maze.
  run.wonAt = performance.now() / 1000;
}

function gateDistance() {
  const dist = computeDistances(run.maze, run.keeper.x, run.keeper.y);
  return dist.get(cellKey(run.gate.x, run.gate.y)) ?? 0;
}

function updateHud() {
  el('stat-time').textContent = formatTime(run.time);
  el('stat-steps').textContent = String(run.steps);
  el('stat-shards').textContent = run.shardsTaken + ' / 3';
  const flame = Math.round(run.flame);
  el('flame-fill').style.width = flame + '%';
  el('stat-flame').textContent = 'FLAME ' + flame + '%';

  const distance = gateDistance();
  if (distance !== lastGateDistance) {
    lastGateDistance = distance;
    el('stat-gate').textContent = String(distance);
  }
  const angle = Math.atan2(
    run.gate.y - run.keeper.py, run.gate.x - run.keeper.px,
  );
  el('compass-arrow').style.transform = 'rotate(' + angle + 'rad)';
  el('chart-note').innerHTML =
    chartedPercent(run) + '% charted · <span class="gold">● exit</span>';
  if (performance.now() > run.toastUntil) {
    el('toast').classList.remove('show');
  }
}

// ---------- input ----------

const KEY_DIRECTIONS = {
  KeyW: 'north', ArrowUp: 'north',
  KeyD: 'east', ArrowRight: 'east',
  KeyS: 'south', ArrowDown: 'south',
  KeyA: 'west', ArrowLeft: 'west',
};

window.addEventListener('keydown', (event) => {
  if (KEY_DIRECTIONS[event.code]) {
    event.preventDefault();
    if (!heldKeys.includes(event.code)) heldKeys.push(event.code);
    input.direction = KEY_DIRECTIONS[event.code];
    startPlaying();
  } else if (event.code === 'Space') {
    event.preventDefault();
    startPlaying();
    if (triggerLanternFlare(run)) {
      playFlareWhoosh();
      showToast('Lantern flare — wisps stunned, chart revealed');
    } else if (run.mode === 'playing') {
      showToast('Not enough flame to flare — find an ember shard');
    }
  } else if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') {
    input.hurry = true;
  } else if (event.code === 'KeyR') {
    const depth = run.depthIndex;
    beginDepth(depth);
    run.mode = 'playing';
    el('startscreen').classList.add('hidden');
  } else if (event.code === 'KeyM') {
    showToast(toggleSound() ? 'Sound on' : 'Sound off');
  } else if (event.code === 'Enter') {
    if (run.mode === 'won') nextDepth();
    else startPlaying();
  }
});

window.addEventListener('keyup', (event) => {
  const index = heldKeys.indexOf(event.code);
  if (index >= 0) heldKeys.splice(index, 1);
  if (KEY_DIRECTIONS[event.code]) {
    const last = heldKeys[heldKeys.length - 1];
    input.direction = last ? KEY_DIRECTIONS[last] : null;
    input.bumpCooling = false;
  }
  if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') {
    input.hurry = false;
  }
});

canvas.addEventListener('pointerdown', (event) => {
  startPlaying();
  if (run.mode !== 'playing') return;
  const rect = canvas.getBoundingClientRect();
  const px = (event.clientX - rect.left) * (1280 / rect.width);
  const py = (event.clientY - rect.top) * (720 / rect.height);
  const layout = layoutFor(run);
  const cellX = Math.floor((px - layout.ox) / layout.cell);
  const cellY = Math.floor((py - layout.oy) / layout.cell);
  if (cellX < 0 || cellY < 0 || cellX >= run.maze.cols || cellY >= run.maze.rows) {
    return;
  }
  const path = findShortestPath(
    run.maze, run.keeper.x, run.keeper.y, cellX, cellY,
  );
  if (path && path.length) {
    run.path = path;
    showToast('Strolling there — ' + path.length + ' steps');
  }
});

function nextDepth() {
  beginDepth(run.depthIndex + 1);
  run.mode = 'playing';
  el('startscreen').classList.add('hidden');
}

el('begin-button').addEventListener('click', startPlaying);
el('next-button').addEventListener('click', nextDepth);

// ---------- staged screenshots ----------
// ?shot=play|action|end places the keeper mid-run with the
// chart partly filled, so the screenshots are real renders of
// the game's own states: gameplay first, never a menu cover.
// Each shot tells a different beat so no thumbnail is wasted:
//   play   — Depth I: route to the gate, a wisp on the path
//   action — Depth II: a flare stunning two wisps at a fork
//   end    — Depth I: the gate opens and light floods the chart

function placeAt(entity, cell) {
  entity.x = cell.x; entity.y = cell.y;
  entity.px = cell.x; entity.py = cell.y;
  entity.fromX = cell.x; entity.fromY = cell.y;
  entity.toX = cell.x; entity.toY = cell.y;
  entity.glide = 1;
}

function stageScreenshot(kind) {
  beginDepth(kind === 'action' ? 1 : 0);
  el('startscreen').classList.add('hidden');
  run.mode = 'playing';
  const route = findShortestPath(
    run.maze, run.start.x, run.start.y, run.gate.x, run.gate.y,
  );
  const fraction = kind === 'play' ? 0.58 : 1;
  let travelled = route.slice(0, Math.max(1, Math.floor(route.length * fraction)));
  let fork = null;
  if (kind === 'action') {
    // The flare happens at the fork nearest the board's centre,
    // so the whole ring of light sits in frame.
    const mx = (run.maze.cols - 1) / 2;
    const my = (run.maze.rows - 1) / 2;
    // A real fork: three or more branches that each run on for
    // at least one more cell, so the wisps have room to stand.
    const longBranches = (c) => openNeighbours(run.maze, c.x, c.y)
      .filter((n) => openNeighbours(run.maze, n.x, n.y).length >= 2).length;
    fork = run.maze.cells
      .filter((c) => longBranches(c) >= 3)
      .sort((a, b) => Math.hypot(a.x - mx, a.y - my) - Math.hypot(b.x - mx, b.y - my))[0];
    // Fallback for odd seeds: two thirds of the way to the gate.
    if (!fork) fork = route[Math.floor(route.length * 0.66)];
    travelled = findShortestPath(run.maze, run.start.x, run.start.y, fork.x, fork.y);
  }
  const here = travelled[travelled.length - 1];

  // Chart the road actually walked, at charting radius.
  run.charted.clear();
  revealAround(run, run.start.x, run.start.y, 3.4);
  for (const step of travelled) revealAround(run, step.x, step.y, 2.7);
  // No charted islands: the gate is marked by its beam and
  // its gold dot, but the chart only knows walked stone.

  placeAt(run.keeper, here);
  run.keeper.facing = 1;

  // Two shards gathered, the third still glowing somewhere.
  run.shards[0].taken = true;
  run.shards[1].taken = true;
  run.shardsTaken = 2;

  const ahead = (n) => route[Math.min(route.length - 1, travelled.length - 1 + n)];

  if (kind === 'play') {
    // A wisp drifts onto the road ahead; the click-to-stroll
    // beads show the route to the gate running past it.
    if (run.wisps[0]) placeAt(run.wisps[0], ahead(3));
    run.path = route.slice(travelled.length);
    run.flame = 74;
    run.steps = travelled.length + 13;
    run.time = 24.8;
    showToast('Ember shard 2 of 3 — flame restored');
  } else if (kind === 'action') {
    // Two wisps close in down two branches of the fork; the
    // flare catches both.
    const cameFrom = travelled[travelled.length - 2];
    const branches = openNeighbours(run.maze, here.x, here.y)
      .filter((n) => !cameFrom || n.x !== cameFrom.x || n.y !== cameFrom.y);
    run.wisps.slice(0, 2).forEach((wisp, i) => {
      const first = branches[i];
      if (!first) return;
      // Two cells down the branch, so keeper and wisp never overlap.
      const second = openNeighbours(run.maze, first.x, first.y)
        .find((n) => n.x !== here.x || n.y !== here.y);
      placeAt(wisp, second || first);
    });
    for (const wisp of run.wisps) wisp.stun = 2.4;
    run.flame = 46;
    run.steps = travelled.length + 16;
    run.time = 33.6;
    run.flare = { x: here.x, y: here.y, age: 0.36 };
    revealAround(run, here.x, here.y, 4.2);
    showToast('Flare! Two wisps stunned, the fork revealed');
  } else {
    // Wisp out of the way of the celebration.
    // The wisp is left dazed by the gate's light.
    if (run.wisps[0]) {
      placeAt(run.wisps[0], travelled[Math.floor(travelled.length * 0.3)]);
      run.wisps[0].stun = 2;
    }
    run.shards[2].taken = true;
    run.shardsTaken = 3;
    run.flame = 58;
    run.steps = route.length + 21;
    run.time = Math.round(run.parSeconds * 0.82 * 10) / 10;
    run.mode = 'won';
    showWinCard();
    run.wonAt = -1000; // fully flooded with gate light
  }
  run.toastUntil = performance.now() + 60000;
}

// ---------- the loop ----------

let lastFrame = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  const time = now / 1000;
  if (!shot) {
    const events = [];
    if (run.mode === 'playing') {
      run.time += dt;
      updateKeeper(run, dt, input, events);
      updateWisps(run, dt, events);
      updateFlame(run, dt);
      updateFlare(run, dt);
      if (run.shake > 0) run.shake = Math.max(0, run.shake - dt);
      handleEvents(events);
    } else if (run.mode === 'ready') {
      updateWisps(run, dt, events);
    }
  }
  drawWorld(ctx, run, time);
  drawMinimap(minimapCtx, run);
  updateHud();
  requestAnimationFrame(frame);
}

beginDepth(0);
if (shot) stageScreenshot(shot);
requestAnimationFrame(frame);
