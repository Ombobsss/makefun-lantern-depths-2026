// The lantern: flame, charting and the flare tool.
//
// The flame is the run's clock-with-teeth. It drains as the
// keeper walks, so the lit radius shrinks and the chart fills
// more slowly; ember shards feed it back. The flare is the
// active tool that changes a route: spend flame to chart a
// wide ring at once and stun every wisp inside it, buying a
// safe corridor or a look at which fork is worth taking.

export const FLAME_MAX = 100;
export const FLARE_COST = 12;
export const SHARD_FLAME = 38;

export function lanternRadius(run) {
  // A full flame lights six and a half cells; a dying one
  // barely three. The keeper is never fully blind: the game
  // gets tense, not impossible.
  const t = Math.max(0, Math.min(1, run.flame / FLAME_MAX));
  return 3.1 + t * 3.4;
}

export function chartRadius(run) {
  // The chart only records stone the keeper can make out
  // clearly, a smaller circle than the glow itself — so the
  // map fills honestly as the route is walked, and a flare
  // (which charts at 4.2) is a real leap in knowledge.
  const t = Math.max(0, Math.min(1, run.flame / FLAME_MAX));
  return 1.9 + t * 1.1;
}

export function revealAround(run, cx, cy, radius) {
  // Chart every cell the light touches. Charting is by cell,
  // so the minimap fills in honest squares as you explore.
  const r = Math.ceil(radius);
  for (let y = cy - r; y <= cy + r; y++) {
    for (let x = cx - r; x <= cx + r; x++) {
      if (x < 0 || y < 0 || x >= run.maze.cols || y >= run.maze.rows) continue;
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy <= radius * radius + 0.5) {
        run.charted.add(x + ',' + y);
      }
    }
  }
}

export function updateFlame(run, dt) {
  if (run.mode !== 'playing') return;
  // Walking burns faster than standing and thinking, but
  // standing still is not free either: dithering costs light.
  const walking = run.keeper.glide < 1;
  const inSilt = run.silt.has(run.keeper.x + ',' + run.keeper.y);
  let drain = walking ? 0.85 : 0.38;
  if (inSilt) drain += 1.5;
  run.flame = Math.max(0, run.flame - drain * dt);
}

export function triggerLanternFlare(run) {
  // Returns true when the flare actually fired, so the caller
  // can play the sound and show the toast.
  if (run.mode !== 'playing' || run.flare) return false;
  if (run.flame < FLARE_COST + 4) return false;
  run.flame -= FLARE_COST;
  run.flare = { x: run.keeper.px, y: run.keeper.py, age: 0 };
  revealAround(run, run.keeper.x, run.keeper.y, 4.2);
  for (const wisp of run.wisps) {
    const dx = wisp.px - run.keeper.px;
    const dy = wisp.py - run.keeper.py;
    if (dx * dx + dy * dy <= 4.6 * 4.6) wisp.stun = 3;
  }
  return true;
}

export function updateFlare(run, dt) {
  if (!run.flare) return;
  run.flare.age += dt;
  if (run.flare.age > 0.85) run.flare = null;
}

export function feedFlame(run, amount) {
  run.flame = Math.min(FLAME_MAX, run.flame + amount);
}
