// Drawing Lantern Depths: the world, the keeper, the wisps
// and the chart.
//
// Value plan for thumbnails: the lantern's circle is the
// brightest, warmest place on screen (sand-gold floor, cream
// stone), charted stone is a calm mid teal, and only uncharted
// stone sinks toward night blue — so a shrunk screenshot still
// shows a lit maze with one hero in it, not a dark rectangle.
// Walls are raised blocks (front face + lit top face + shadow)
// so corridors read as corridors at any size. Amber belongs to
// the flame, the shards and the gate; violet belongs to the
// wisps, so the threat never blends into pale stone.

import { hash2 } from './rng.js';
import { lanternRadius } from './lighting.js';

const VIEW_W = 1280;
const VIEW_H = 720;

// How strongly the opened gate floods the charted maze (0..1),
// refreshed once per frame in drawWorld.
let flood = 0;

export function layoutFor(run) {
  // The maze fills everything left of the side panel and below
  // the top bar; the controls strip now lives in the side panel,
  // so the board gets the full height.
  const area = { x: 22, y: 104, w: 928, h: 600 };
  const cell = Math.min(area.w / run.maze.cols, area.h / run.maze.rows);
  const w = cell * run.maze.cols;
  const h = cell * run.maze.rows;
  return {
    cell,
    ox: area.x + (area.w - w) / 2,
    oy: area.y + (area.h - h) / 2,
    w,
    h,
  };
}

function cellCentre(layout, x, y) {
  return {
    x: layout.ox + (x + 0.5) * layout.cell,
    y: layout.oy + (y + 0.5) * layout.cell,
  };
}

function lightAt(run, x, y) {
  // 0 in the dark, 1 in the lantern's heart. Once the gate has
  // opened, its light spreads back through the charted maze.
  const radius = lanternRadius(run);
  const dx = x - run.keeper.px;
  const dy = y - run.keeper.py;
  let light = Math.max(0, Math.min(1, 1.15 - Math.sqrt(dx * dx + dy * dy) / radius));
  if (flood > 0) {
    const gx = x - run.gate.x;
    const gy = y - run.gate.y;
    const fromGate = Math.max(0.94, 1.2 - Math.sqrt(gx * gx + gy * gy) / 14);
    light = Math.max(light, flood * fromGate);
  }
  return light;
}

function mix(a, b, t) {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

// Three-stop ramp so dark teal warms through moss-sage to gold
// instead of passing through muddy grey-khaki.
function ramp(a, b, c, t) {
  return t < 0.5 ? mix(a, b, t * 2) : mix(b, c, t * 2 - 1);
}

function rgb(c, alpha = 1) {
  return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + alpha + ')';
}

export function drawWorld(ctx, run, time) {
  flood = run.wonAt === undefined || run.wonAt === null
    ? 0
    : Math.max(0, Math.min(1, (time - run.wonAt) / 1.2));
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  drawBackdrop(ctx, time);
  const layout = layoutFor(run);
  ctx.save();
  if (run.shake > 0) {
    const s = run.shake * 9;
    ctx.translate(Math.sin(time * 71) * s, Math.cos(time * 63) * s * 0.7);
  }
  drawFloor(ctx, run, layout);
  drawSilt(ctx, run, layout);
  drawPathPreview(ctx, run, layout);
  drawWalls(ctx, run, layout);
  drawShards(ctx, run, layout, time); // floats above the stone
  // Light goes down before the characters, so the bloom warms
  // the stone without bleaching the keeper and the wisps.
  drawLanternGlow(ctx, run, layout);
  drawFlareRing(ctx, run, layout);
  // Signs sit on top of the stone: the START pill and the
  // EXIT pill must never be covered by a wall segment.
  drawStartMarker(ctx, run, layout);
  drawGate(ctx, run, layout, time);
  drawWisps(ctx, run, layout, time);
  drawKeeper(ctx, run, layout, time);
  ctx.restore();
}

function drawBackdrop(ctx, time) {
  const grad = ctx.createRadialGradient(470, 380, 80, 470, 380, 860);
  grad.addColorStop(0, '#1a3354');
  grad.addColorStop(0.55, '#0e1d33');
  grad.addColorStop(1, '#070c18');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Drifting motes in the water-dark air.
  ctx.fillStyle = 'rgba(190, 220, 215, 0.35)';
  for (let i = 0; i < 70; i++) {
    const x = (hash2(i, 7) * VIEW_W + time * (4 + hash2(i, 8) * 7)) % VIEW_W;
    const y = hash2(i, 9) * VIEW_H + Math.sin(time * 0.7 + i) * 6;
    const r = 0.8 + hash2(i, 10) * 1.5;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawFloor(ctx, run, layout) {
  const { cell } = layout;
  // A plinth under the whole depth with a thin amber rim.
  ctx.fillStyle = 'rgba(4, 9, 18, 0.8)';
  roundRect(ctx, layout.ox - 12, layout.oy - 16, layout.w + 24, layout.h + 26, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 201, 110, 0.28)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  for (const c of run.maze.cells) {
    const charted = run.charted.has(c.x + ',' + c.y);
    const light = lightAt(run, c.x, c.y);
    let colour;
    if (!charted && light <= 0.02) {
      // Uncharted: night blue, not black, so the board stays a board.
      colour = [12, 22, 38];
    } else if (!charted) {
      colour = mix([14, 26, 42], [58, 70, 76], light);
    } else {
      // Charted: calm teal slate that warms to lantern-gold sand.
      const checker = (c.x + c.y) % 2 ? 4 : 0;
      colour = ramp([34 + checker, 62 + checker, 80 + checker], [92, 132, 112],
        [222, 172, 98], Math.pow(light, 1.1));
    }
    ctx.fillStyle = rgb(colour);
    ctx.fillRect(layout.ox + c.x * cell, layout.oy + c.y * cell, cell + 1, cell + 1);

    if (!charted) continue;
    const h = hash2(c.x * 3 + 11, c.y * 5 + 7);
    const cx = layout.ox + (c.x + 0.5) * cell;
    const cy = layout.oy + (c.y + 0.5) * cell;
    if (h > 0.7) {
      // Moss flecks: the sunken garden reclaiming the stone.
      ctx.fillStyle = 'rgba(86, 170, 116, 0.5)';
      for (let i = 0; i < 3; i++) {
        const mx = cx + (hash2(c.x, c.y * 3 + i) - 0.5) * cell * 0.62;
        const my = cy + (hash2(c.x * 3 + i, c.y) - 0.5) * cell * 0.62;
        ctx.beginPath();
        ctx.ellipse(mx, my, cell * 0.09, cell * 0.045, h * 3 + i, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (h < 0.08) {
      // A rare carved ring, faint enough to stay decoration.
      ctx.strokeStyle = 'rgba(255, 240, 210, 0.13)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx, cy, cell * 0.27, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

function drawSilt(ctx, run, layout) {
  for (const key of run.silt) {
    const [x, y] = key.split(',').map(Number);
    if (!run.charted.has(key)) continue;
    const c = cellCentre(layout, x, y);
    ctx.fillStyle = 'rgba(96, 74, 46, 0.85)';
    ctx.beginPath();
    ctx.ellipse(c.x, c.y + layout.cell * 0.1, layout.cell * 0.38, layout.cell * 0.22, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(140, 112, 72, 0.9)';
    ctx.beginPath();
    ctx.ellipse(c.x - layout.cell * 0.12, c.y + layout.cell * 0.02, layout.cell * 0.18, layout.cell * 0.1, -0.3, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawStartMarker(ctx, run, layout) {
  const c = cellCentre(layout, run.start.x, run.start.y);
  ctx.strokeStyle = 'rgba(159, 216, 210, 0.85)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(c.x, c.y, layout.cell * 0.28, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(6, 20, 24, 0.9)';
  roundRect(ctx, c.x - 31, c.y + layout.cell * 0.26, 62, 21, 10);
  ctx.fill();
  ctx.fillStyle = '#9fe6dd';
  ctx.font = '800 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('START', c.x, c.y + layout.cell * 0.26 + 15);
}

function drawPathPreview(ctx, run, layout) {
  // The click-to-stroll route as a trail of fat gold beads that
  // fade with distance, ending in a target ring.
  if (!run.path.length) return;
  const r = Math.max(4.5, layout.cell * 0.09);
  run.path.forEach((step, i) => {
    const c = cellCentre(layout, step.x, step.y);
    ctx.globalAlpha = Math.max(0.35, 1 - i * 0.07);
    ctx.fillStyle = '#ffd98a';
    ctx.strokeStyle = 'rgba(42, 23, 3, 0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  });
  const end = run.path[run.path.length - 1];
  const e = cellCentre(layout, end.x, end.y);
  ctx.globalAlpha = 0.85;
  ctx.strokeStyle = '#ffd98a';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(e.x, e.y, layout.cell * 0.3, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

function drawShards(ctx, run, layout, time) {
  for (const shard of run.shards) {
    if (shard.taken) continue;
    const c = cellCentre(layout, shard.x, shard.y);
    const bob = Math.sin(time * 2.6 + shard.x) * 3;
    const r = layout.cell * 0.25;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const glow = ctx.createRadialGradient(c.x, c.y + bob, 2, c.x, c.y + bob, r * 3.4);
    glow.addColorStop(0, 'rgba(255, 170, 60, 0.7)');
    glow.addColorStop(1, 'rgba(255, 140, 40, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(c.x, c.y + bob, r * 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    const body = ctx.createLinearGradient(c.x, c.y + bob - r * 1.35, c.x, c.y + bob + r * 1.35);
    body.addColorStop(0, '#fff0b8');
    body.addColorStop(0.5, '#ffb03a');
    body.addColorStop(1, '#e0661a');
    ctx.fillStyle = body;
    ctx.strokeStyle = '#3a1c04';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(c.x, c.y + bob - r * 1.35);
    ctx.lineTo(c.x + r * 0.8, c.y + bob);
    ctx.lineTo(c.x, c.y + bob + r * 1.35);
    ctx.lineTo(c.x - r * 0.8, c.y + bob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
}

function drawGate(ctx, run, layout, time) {
  const c = cellCentre(layout, run.gate.x, run.gate.y);
  const cell = layout.cell;
  const pulse = 1 + Math.sin(time * 2.2) * 0.05 + flood * 0.12;
  const r = cell * 0.44 * pulse;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  // A pillar of warm light from the gate to the top of the
  // board: the exit is findable from anywhere, charted or not.
  const top = layout.oy - 10;
  const beam = ctx.createLinearGradient(c.x, top, c.x, c.y);
  beam.addColorStop(0, 'rgba(255, 190, 90, 0)');
  beam.addColorStop(1, 'rgba(255, 190, 90, ' + (0.42 + flood * 0.2) + ')');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(c.x - cell * 0.75, top);
  ctx.lineTo(c.x + cell * 0.75, top);
  ctx.lineTo(c.x + cell * 0.36, c.y + cell * 0.2);
  ctx.lineTo(c.x - cell * 0.36, c.y + cell * 0.2);
  ctx.closePath();
  ctx.fill();
  // Halo and slowly turning rays.
  const haloR = r * (3.4 + flood * 2.2);
  const halo = ctx.createRadialGradient(c.x, c.y, 2, c.x, c.y, haloR);
  halo.addColorStop(0, 'rgba(255, 200, 100, 0.6)');
  halo.addColorStop(1, 'rgba(255, 170, 60, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(c.x, c.y, haloR, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 210, 120, ' + (0.14 + flood * 0.12) + ')';
  const rays = 12;
  const rayLen = r * (3.3 + flood * 2.5);
  for (let i = 0; i < rays; i++) {
    const a = time * 0.25 + (i / rays) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(c.x, c.y);
    ctx.lineTo(c.x + Math.cos(a - 0.07) * rayLen, c.y + Math.sin(a - 0.07) * rayLen);
    ctx.lineTo(c.x + Math.cos(a + 0.07) * rayLen, c.y + Math.sin(a + 0.07) * rayLen);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // The arch: an open doorway full of light, gold frame with a
  // dark outline so it holds its shape on bright floor too.
  const archTop = c.y - r * 0.55;
  const archBottom = c.y + r * 0.85;
  const archPath = () => {
    ctx.beginPath();
    ctx.moveTo(c.x - r, archBottom);
    ctx.lineTo(c.x - r, archTop);
    ctx.arc(c.x, archTop, r, Math.PI, 0);
    ctx.lineTo(c.x + r, archBottom);
  };
  const portal = ctx.createRadialGradient(c.x, c.y, 1, c.x, c.y, r * 1.3);
  portal.addColorStop(0, '#fffbe8');
  portal.addColorStop(0.5, '#ffe08a');
  portal.addColorStop(1, '#ff9d2e');
  archPath();
  ctx.closePath();
  ctx.fillStyle = portal;
  ctx.fill();
  archPath();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(42, 20, 2, 0.9)';
  ctx.lineWidth = Math.max(7, cell * 0.17);
  ctx.stroke();
  ctx.strokeStyle = '#ffc95e';
  ctx.lineWidth = Math.max(4, cell * 0.1);
  ctx.stroke();

  // EXIT pill: solid gold with dark type, the strongest
  // label on the board, clamped inside the maze.
  const fontSize = Math.max(15, Math.round(cell * 0.3));
  ctx.font = '900 ' + fontSize + 'px system-ui, sans-serif';
  const label = 'EXIT';
  const w = ctx.measureText(label).width + 22;
  const ph = fontSize + 10;
  const pillX = Math.max(
    layout.ox + 4,
    Math.min(layout.ox + layout.w - w - 4, c.x - w / 2),
  );
  let pillY = archTop - r - ph - 6;
  if (pillY < layout.oy + 2) pillY = archBottom + 6;
  ctx.fillStyle = '#ffc95e';
  roundRect(ctx, pillX, pillY, w, ph, ph / 2);
  ctx.fill();
  ctx.strokeStyle = '#2a1703';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.fillStyle = '#2a1703';
  ctx.textAlign = 'center';
  ctx.fillText(label, pillX + w / 2, pillY + ph / 2 + fontSize * 0.36);
}

function drawWalls(ctx, run, layout) {
  const { cell, ox, oy } = layout;
  const thick = Math.max(8, cell * 0.24);
  const rise = cell * 0.16;
  const segments = [];
  for (const c of run.maze.cells) {
    const x0 = ox + c.x * cell;
    const y0 = oy + c.y * cell;
    // North and west walls per cell, plus the far borders,
    // draws every wall exactly once.
    if (c.walls[0]) segments.push([x0, y0, x0 + cell, y0, c]);
    if (c.walls[3]) segments.push([x0, y0, x0, y0 + cell, c]);
    if (c.y === run.maze.rows - 1 && c.walls[2]) {
      segments.push([x0, y0 + cell, x0 + cell, y0 + cell, c]);
    }
    if (c.x === run.maze.cols - 1 && c.walls[1]) {
      segments.push([x0 + cell, y0, x0 + cell, y0 + cell, c]);
    }
  }
  // Colour each segment once: lit top face and darker front face.
  const coloured = segments.map(([x1, y1, x2, y2, c]) => {
    const charted = run.charted.has(c.x + ',' + c.y);
    const light = lightAt(run, c.x, c.y);
    let top;
    let front;
    if (!charted && light <= 0.02) {
      top = [58, 82, 110];
      front = [20, 30, 46];
    } else if (!charted) {
      top = mix([58, 82, 110], [150, 162, 156], light);
      front = mix([20, 30, 46], [62, 56, 48], light);
    } else {
      top = ramp([156, 194, 200], [214, 228, 208], [255, 240, 204], light);
      front = ramp([34, 56, 74], [52, 70, 62], [104, 68, 34], light);
    }
    return [x1, y1, x2, y2, top, front, charted];
  });

  ctx.lineCap = 'round';
  ctx.lineWidth = thick;
  // Pass 1: drop shadow on the floor, south-east.
  ctx.strokeStyle = 'rgba(2, 5, 10, 0.55)';
  ctx.beginPath();
  for (const [x1, y1, x2, y2] of coloured) {
    ctx.moveTo(x1 + cell * 0.06, y1 + cell * 0.08);
    ctx.lineTo(x2 + cell * 0.06, y2 + cell * 0.08);
  }
  ctx.stroke();
  // Pass 2: front faces, the block's height swept upward.
  const sweeps = Math.max(3, Math.ceil(rise / 2.5));
  for (const [x1, y1, x2, y2, , front] of coloured) {
    ctx.strokeStyle = rgb(front);
    ctx.beginPath();
    for (let i = 0; i < sweeps; i++) {
      const dy = (rise * i) / sweeps;
      ctx.moveTo(x1, y1 - dy);
      ctx.lineTo(x2, y2 - dy);
    }
    ctx.stroke();
  }
  // Pass 3: top faces, with a bright rim the eye follows.
  for (const [x1, y1, x2, y2, top, , charted] of coloured) {
    ctx.strokeStyle = rgb(top);
    ctx.lineWidth = thick;
    ctx.beginPath();
    ctx.moveTo(x1, y1 - rise);
    ctx.lineTo(x2, y2 - rise);
    ctx.stroke();
    if (!charted) continue;
    ctx.strokeStyle = rgb(mix(top, [255, 255, 245], 0.6), 0.9);
    ctx.lineWidth = Math.max(2, cell * 0.045);
    ctx.beginPath();
    ctx.moveTo(x1, y1 - rise - thick * 0.22);
    ctx.lineTo(x2, y2 - rise - thick * 0.22);
    ctx.stroke();
  }
}

function drawStar(ctx, x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.45 : r;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
}

function drawWisps(ctx, run, layout, time) {
  for (const wisp of run.wisps) {
    const c = cellCentre(layout, wisp.px, wisp.py);
    const bob = Math.sin(wisp.phase) * 3.5;
    const r = layout.cell * 0.36;
    const stunned = wisp.stun > 0;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const glow = ctx.createRadialGradient(c.x, c.y + bob, 2, c.x, c.y + bob, r * 2.6);
    glow.addColorStop(0, stunned ? 'rgba(200, 180, 230, 0.4)' : 'rgba(205, 110, 255, 0.6)');
    glow.addColorStop(1, 'rgba(160, 80, 255, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(c.x, c.y + bob, r * 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Body: a violet ghost with a dark outline — the one cold,
    // hostile colour on the board.
    ctx.fillStyle = stunned ? '#c99be6' : '#d98cff';
    ctx.strokeStyle = '#25082f';
    ctx.lineWidth = Math.max(2.4, layout.cell * 0.05);
    ctx.beginPath();
    ctx.arc(c.x, c.y + bob - r * 0.25, r * 0.82, Math.PI, 0);
    const wave = 4;
    for (let i = 0; i <= wave; i++) {
      const x = c.x + r * 0.82 - (i / wave) * r * 1.64;
      const y = c.y + bob + r * 0.72 + Math.sin(time * 6 + i * 1.6 + wisp.phase) * r * 0.14;
      ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#25082f';
    ctx.strokeStyle = '#25082f';
    if (stunned) {
      // Dizzy spiral eyes and a ring of little stars.
      ctx.lineWidth = 2.2;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(c.x + side * r * 0.32, c.y + bob - r * 0.3, r * 0.17, 0, Math.PI * 1.7);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(c.x + side * r * 0.32, c.y + bob - r * 0.3, r * 0.07, 0, Math.PI * 1.5);
        ctx.stroke();
      }
      ctx.fillStyle = '#ffe28a';
      for (let i = 0; i < 3; i++) {
        const a = time * 3 + (i / 3) * Math.PI * 2;
        drawStar(ctx, c.x + Math.cos(a) * r * 0.95,
          c.y + bob - r * 1.25 + Math.sin(a) * r * 0.28, r * 0.22);
      }
    } else {
      // Angry slanted eyes.
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(c.x + side * r * 0.32, c.y + bob - r * 0.28, r * 0.12, r * 0.16, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = Math.max(2, r * 0.09);
        ctx.beginPath();
        ctx.moveTo(c.x + side * r * 0.52, c.y + bob - r * 0.6);
        ctx.lineTo(c.x + side * r * 0.14, c.y + bob - r * 0.46);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.ellipse(c.x, c.y + bob + r * 0.12, r * 0.14, r * 0.12, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawKeeper(ctx, run, layout, time) {
  const keeper = run.keeper;
  const c = cellCentre(layout, keeper.px, keeper.py);
  const cell = layout.cell;
  const walking = keeper.glide < 1;
  const bob = walking ? Math.abs(Math.sin(keeper.walkPhase)) * cell * 0.05 : Math.sin(time * 2) * 1.2;
  const face = keeper.facing;

  ctx.save();
  // The keeper is the hero of every screenshot: drawn larger
  // than a cell so cloak, scarf and lantern read at thumbnail
  // size.
  ctx.translate(c.x, c.y);
  ctx.scale(1.45, 1.45);
  ctx.translate(-c.x, -c.y);
  if (keeper.invulnerable > 0 && Math.floor(time * 10) % 2 === 0) {
    ctx.globalAlpha = 0.45;
  }
  // Lantern glow first, under the body, so the cloak keeps its colour.
  const swing = Math.sin(walking ? keeper.walkPhase : time * 2.2) * cell * 0.05;
  const lx = c.x + face * cell * 0.42;
  const ly = c.y + cell * 0.16 - bob + swing;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const glow = ctx.createRadialGradient(lx, ly, 2, lx, ly, cell * 1.2);
  glow.addColorStop(0, 'rgba(255, 210, 120, 0.85)');
  glow.addColorStop(0.4, 'rgba(255, 170, 70, 0.3)');
  glow.addColorStop(1, 'rgba(255, 160, 50, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(lx, ly, cell * 1.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Shadow.
  ctx.fillStyle = 'rgba(2, 5, 10, 0.55)';
  ctx.beginPath();
  ctx.ellipse(c.x, c.y + cell * 0.42, cell * 0.3, cell * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();

  // Cloak: a teal bell with a darker hem and a firm outline,
  // so the silhouette survives the lantern's own glow.
  const topY = c.y - cell * 0.34 - bob;
  ctx.fillStyle = '#16756d';
  ctx.strokeStyle = '#04181a';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(c.x, topY);
  ctx.quadraticCurveTo(c.x + cell * 0.34, topY + cell * 0.3, c.x + cell * 0.3, c.y + cell * 0.42 - bob);
  ctx.quadraticCurveTo(c.x, c.y + cell * 0.52 - bob, c.x - cell * 0.3, c.y + cell * 0.42 - bob);
  ctx.quadraticCurveTo(c.x - cell * 0.34, topY + cell * 0.3, c.x, topY);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#12504c';
  ctx.beginPath();
  ctx.ellipse(c.x, c.y + cell * 0.4 - bob, cell * 0.3, cell * 0.09, 0, 0, Math.PI);
  ctx.fill();

  // Hood and face.
  ctx.fillStyle = '#2a9a90';
  ctx.beginPath();
  ctx.arc(c.x, topY + cell * 0.1, cell * 0.24, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#f6ddba';
  ctx.beginPath();
  ctx.arc(c.x + face * cell * 0.05, topY + cell * 0.13, cell * 0.165, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#20303a';
  ctx.beginPath();
  ctx.arc(c.x + face * cell * 0.12, topY + cell * 0.11, cell * 0.034, 0, Math.PI * 2);
  ctx.fill();
  // Amber scarf, the keeper's one bright stitch of colour.
  ctx.fillStyle = '#ffb03a';
  ctx.beginPath();
  ctx.ellipse(c.x, topY + cell * 0.31, cell * 0.2, cell * 0.075, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(c.x - face * cell * 0.24, topY + cell * 0.3, cell * 0.1, cell * 0.24);

  // The lantern, swinging from the leading hand.
  ctx.strokeStyle = '#3a2a16';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(c.x + face * cell * 0.2, c.y - bob);
  ctx.lineTo(lx, ly - cell * 0.16);
  ctx.stroke();
  ctx.fillStyle = '#ffe9b0';
  roundRect(ctx, lx - cell * 0.11, ly - cell * 0.14, cell * 0.22, cell * 0.28, 4);
  ctx.fill();
  ctx.strokeStyle = '#4a300e';
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(lx, ly, cell * 0.06, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawLanternGlow(ctx, run, layout) {
  // Additive bloom: the lit circle is the brightest place on screen.
  const c = cellCentre(layout, run.keeper.px, run.keeper.py);
  const radius = lanternRadius(run) * layout.cell;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const warm = ctx.createRadialGradient(c.x, c.y, 10, c.x, c.y, radius);
  warm.addColorStop(0, 'rgba(255, 180, 80, 0.24)');
  warm.addColorStop(0.45, 'rgba(255, 150, 60, 0.09)');
  warm.addColorStop(1, 'rgba(255, 140, 50, 0)');
  ctx.fillStyle = warm;
  ctx.beginPath();
  ctx.arc(c.x, c.y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawFlareRing(ctx, run, layout) {
  if (!run.flare) return;
  const c = cellCentre(layout, run.flare.x, run.flare.y);
  const t = run.flare.age / 0.85;
  const fade = 1 - t;
  const radius = (0.4 + t * 5.2) * layout.cell;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  // A disc of light filling the ring, brightest at its edge.
  const disc = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, radius);
  disc.addColorStop(0, 'rgba(255, 225, 160, ' + 0.08 * fade + ')');
  disc.addColorStop(0.8, 'rgba(255, 190, 100, ' + 0.2 * fade + ')');
  disc.addColorStop(1, 'rgba(255, 170, 70, 0)');
  ctx.fillStyle = disc;
  ctx.beginPath();
  ctx.arc(c.x, c.y, radius, 0, Math.PI * 2);
  ctx.fill();
  // Sparks thrown outward along sixteen rays.
  ctx.fillStyle = 'rgba(255, 236, 180, ' + 0.9 * fade + ')';
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(c.x + Math.cos(a) * radius * 1.04, c.y + Math.sin(a) * radius * 1.04,
      Math.max(2.5, layout.cell * 0.06), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(255, 170, 70, ' + 0.55 * fade + ')';
  ctx.lineWidth = layout.cell * 0.34 * fade + 4;
  ctx.beginPath();
  ctx.arc(c.x, c.y, radius * 0.95, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 244, 200, ' + 0.95 * fade + ')';
  ctx.lineWidth = layout.cell * 0.12 * fade + 2.5;
  ctx.beginPath();
  ctx.arc(c.x, c.y, radius, 0, Math.PI * 2);
  ctx.stroke();
}

export function drawMinimap(ctx, run) {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  ctx.clearRect(0, 0, w, h);
  const cell = Math.min((w - 12) / run.maze.cols, (h - 12) / run.maze.rows);
  const ox = (w - cell * run.maze.cols) / 2;
  const oy = (h - cell * run.maze.rows) / 2;

  for (const c of run.maze.cells) {
    const charted = run.charted.has(c.x + ',' + c.y);
    ctx.fillStyle = charted ? '#2f5876' : '#0c1a2c';
    ctx.fillRect(ox + c.x * cell, oy + c.y * cell, cell + 0.5, cell + 0.5);
  }
  // Charted walls in pale ink, thick enough to survive shrinking.
  ctx.strokeStyle = '#d6ecea';
  ctx.lineWidth = Math.max(2, cell * 0.17);
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const c of run.maze.cells) {
    if (!run.charted.has(c.x + ',' + c.y)) continue;
    const x0 = ox + c.x * cell;
    const y0 = oy + c.y * cell;
    if (c.walls[0]) { ctx.moveTo(x0, y0); ctx.lineTo(x0 + cell, y0); }
    if (c.walls[3]) { ctx.moveTo(x0, y0); ctx.lineTo(x0, y0 + cell); }
    if (c.y === run.maze.rows - 1 && c.walls[2]) {
      ctx.moveTo(x0, y0 + cell); ctx.lineTo(x0 + cell, y0 + cell);
    }
    if (c.x === run.maze.cols - 1 && c.walls[1]) {
      ctx.moveTo(x0 + cell, y0); ctx.lineTo(x0 + cell, y0 + cell);
    }
  }
  ctx.stroke();

  const dot = (x, y, r, colour) => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(ox + (x + 0.5) * cell, oy + (y + 0.5) * cell, r, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const shard of run.shards) {
    if (!shard.taken && run.charted.has(shard.x + ',' + shard.y)) {
      dot(shard.x, shard.y, Math.max(3.5, cell * 0.26), '#ff9d2e');
    }
  }
  for (const wisp of run.wisps) {
    if (run.charted.has(wisp.x + ',' + wisp.y)) {
      dot(wisp.x, wisp.y, Math.max(3.5, cell * 0.26), '#d98cff');
    }
  }
  // The gate is always marked, charted or not.
  dot(run.gate.x, run.gate.y, Math.max(5, cell * 0.38), '#ffc95e');
  ctx.strokeStyle = '#ffe2a0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(
    ox + (run.gate.x + 0.5) * cell, oy + (run.gate.y + 0.5) * cell,
    Math.max(8, cell * 0.58), 0, Math.PI * 2,
  );
  ctx.stroke();
  dot(run.start.x, run.start.y, Math.max(3, cell * 0.22), '#9fd8d2');
  dot(run.keeper.px, run.keeper.py, Math.max(4, cell * 0.32), '#ffffff');
  ctx.strokeStyle = '#ffb03a';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(
    ox + (run.keeper.px + 0.5) * cell, oy + (run.keeper.py + 0.5) * cell,
    Math.max(6.5, cell * 0.5), 0, Math.PI * 2,
  );
  ctx.stroke();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}
