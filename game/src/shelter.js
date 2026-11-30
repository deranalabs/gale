// Shelter is the whole survival rule: a roof overhead or a breakweave square around you keeps
// the storm off. This module also owns the hearts and the test for whether a light block is
// anchored to something heavy (erosion asks).
import { BLOCK, GLASS, WINDBREAK, STONE, WINDMILL, GRASS, SAND, DEEP } from './world.js';

export const HEART_MAX = 5;

export function createHearts(max = HEART_MAX) {
  const h = { amount: max, max };

  h.reset = function reset(m = h.max) {
    h.max = m;
    h.amount = m;
  };

  h.addMax = function addMax(n) {
    h.max += n;
    h.amount = Math.min(h.max, h.amount + n);
  };

  h.drain = function drain(dt, rate) {
    if (!(rate > 0)) return 0;
    const before = h.amount;
    h.amount = Math.max(0, h.amount - rate * dt);
    return before - h.amount;
  };

  h.regen = function regen(dt, rate) {
    if (!(rate > 0)) return;
    h.amount = Math.min(h.max, h.amount + rate * dt);
  };

  h.hit = function hit(n = 1) {
    h.amount = Math.max(0, h.amount - n);
  };

  h.count = function count() {
    return Math.ceil(h.amount - 1e-6);
  };

  h.dead = function dead() {
    return h.amount <= 0.001;
  };

  return h;
}

function solidRoof(world, x, y, z) {
  const id = world.get(x, y, z);
  if (id === 0) return false;
  const def = BLOCK[id];
  return !!(def && def.solid && !def.water);
}

// Anything solid overhead within nine voxels counts, glass included: a glass roof is a roof.
export function roofed(world, player) {
  const x = Math.floor(player.x);
  const z = Math.floor(player.z);
  const from = Math.floor(player.y + player.eye);
  for (let y = from + 1; y <= from + 9; y++) {
    if (solidRoof(world, x, y, z)) return true;
    if (solidRoof(world, x + 1, y, z) || solidRoof(world, x - 1, y, z)) return true;
    if (solidRoof(world, x, y, z + 1) || solidRoof(world, x, y, z - 1)) return true;
  }
  return false;
}

// A breakweave square protects the 5x5 column around it, from one below the feet to three up.
export function windbreakCover(world, player) {
  const cx = Math.floor(player.x);
  const cy = Math.floor(player.y);
  const cz = Math.floor(player.z);
  let count = 0;
  for (let dx = -2; dx <= 2; dx++) {
    for (let dz = -2; dz <= 2; dz++) {
      for (let dy = -1; dy <= 3; dy++) {
        if (world.get(cx + dx, cy + dy, cz + dz) === WINDBREAK) count++;
      }
    }
  }
  return count;
}

export function exposure(world, player) {
  const roof = roofed(world, player);
  const cover = windbreakCover(world, player);
  return {
    roofed: roof,
    cover,
    coverCount: cover,
    sheltered: roof || cover > 0,
    label: roof ? 'roof' : cover > 0 ? 'breakweave' : 'open sky',
  };
}

const HEAVY = new Set([STONE, WINDBREAK, WINDMILL, GRASS, SAND, DEEP]);

// A light block stands while something solid holds it from below, or a heavy block touches it.
// The middle of a wide glass roof has neither, so the storm takes it first.
export function isAnchored(world, x, y, z) {
  const below = world.get(x, y - 1, z);
  if (below !== 0 && BLOCK[below]?.solid && !BLOCK[below].water) return true;
  if (HEAVY.has(world.get(x + 1, y, z))) return true;
  if (HEAVY.has(world.get(x - 1, y, z))) return true;
  if (HEAVY.has(world.get(x, y, z + 1))) return true;
  if (HEAVY.has(world.get(x, y, z - 1))) return true;
  if (HEAVY.has(world.get(x, y + 1, z))) return true;
  return false;
}

export function lightBlock(id) {
  const def = BLOCK[id];
  return !!def && def.solid === true && def.heavy !== true;
}
