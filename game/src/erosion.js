// Storm erosion: during GALE FRONT and SQUALL the wind loosens light blocks the player placed
// that nothing heavy holds down, one at a time. Breakweave cover and the player's own footing
// stop it; an upgrade can make it rarer.
import { BLOCK } from './world.js';
import { isAnchored, lightBlock } from './shelter.js';

const KEY = /^(-?\d+),(-?\d+),(-?\d+)$/;

export function createErosion(world) {
  const e = {
    risk: 0,
    riskList: [],
    timer: 0,
    lastAt: 0,
  };

  e.reset = function reset() {
    e.risk = 0;
    e.riskList = [];
    e.timer = 0;
    e.lastAt = 0;
  };

  // Every placed light block with no heavy anchor and no breakweave over it is at risk.
  e.scan = function scan(placed, farms) {
    const out = [];
    for (const [key, id] of placed) {
      if (!lightBlock(id)) continue;
      const m = KEY.exec(key);
      if (!m) continue;
      const x = Number(m[1]);
      const y = Number(m[2]);
      const z = Number(m[3]);
      if (farms.protects(x, y, z)) continue;
      if (isAnchored(world, x, y, z)) continue;
      out.push({ key, x, y, z, id });
    }
    e.riskList = out;
    e.risk = out.length;
    return out;
  };

  e.update = function update(dt, { event, severity, placed, farms, mods, onErode }) {
    const rate = event?.erode ?? 0;
    if (!rate || placed.size === 0) {
      e.risk = 0;
      e.riskList = [];
      e.timer = 0;
      return null;
    }

    const list = e.scan(placed, farms);
    if (list.length === 0) {
      e.timer = 0;
      return null;
    }

    const interval = Math.max(0.55, 2.2 / (rate * severity));
    e.timer += dt;
    if (e.timer < interval) return null;
    e.timer = 0;

    // Stone Ribs and Deep Roots upgrades: a chance the block simply refuses to move.
    const resist = Math.max(0, Math.min(0.9, mods?.erosionResist ?? 0));
    if (Math.random() < resist) {
      e.lastAt = 0;
      return { resisted: true, blocks: list.length };
    }

    const pick = list[Math.floor(Math.random() * list.length)];
    onErode?.(pick);
    e.lastAt = 0;
    return { eroded: pick, blocks: list.length };
  };

  e.blockDef = function blockDef(id) {
    return BLOCK[id];
  };

  return e;
}
