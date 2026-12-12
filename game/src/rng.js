// Deterministic randomness for Lantern Depths.
//
// Every depth is grown from a seed, so a run can be shared with
// ?seed=N and the staged screenshots always show the same garden.
// Nothing in the game calls Math.random: wisps, decoration and
// maze growth all draw from these two helpers, which keeps a
// seeded run reproducible from the first step to the gate.

export function makeRng(seed) {
  // mulberry32: a tiny, fast generator with a full 32-bit state.
  let state = (seed >>> 0) || 1;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash2(x, y) {
  // A stable 0..1 hash of a cell coordinate, used only for
  // decoration: moss, stone flecks and hanging vines.
  // Math.imul keeps the multiplication inside 32 bits and the
  // unsigned shifts keep the sign bit in play, so the result
  // really does span the whole 0..1 range.
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) ^ 0x5bf03635;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function shuffle(list, rng) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}
