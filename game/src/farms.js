// The two farms. WINDMILLS bank a charge while strong wind blows, and a charged mill multiplies
// every seed the player banks. WINDBREAK squares keep the 5x5 around them from eroding.
import { WINDMILL, WINDBREAK } from './world.js';

const KEY = /^(-?\d+),(-?\d+),(-?\d+)$/;

export function createFarms() {
  const f = {
    mills: [],
    windbreaks: [],
    millCount: 0,
    windbreakCount: 0,
    charge: 0,
    charging: false,
    dirty: true,
  };

  f.markDirty = function markDirty() {
    f.dirty = true;
  };

  // The placed map is small, so a full re-scan is cheaper than bookkeeping every edit.
  f.scan = function scan(placed) {
    f.mills = [];
    f.windbreaks = [];
    for (const key of placed.keys()) {
      const m = KEY.exec(key);
      if (!m) continue;
      const x = Number(m[1]);
      const y = Number(m[2]);
      const z = Number(m[3]);
      const id = placed.get(key);
      if (id === WINDMILL) f.mills.push({ x, y, z });
      else if (id === WINDBREAK) f.windbreaks.push({ x, y, z });
    }
    f.millCount = f.mills.length;
    f.windbreakCount = f.windbreaks.length;
    f.dirty = false;
  };

  f.update = function update(dt, { placed, event, wind, mods }) {
    if (f.dirty) f.scan(placed);
    const blow = Math.max(0, Math.min(1, (wind.strength - 0.22) / 0.78));
    f.charging = false;
    if (f.millCount > 0 && blow > 0.01) {
      const crew = 1 + Math.min(2, f.millCount - 1) * 0.35;
      const gain = blow * 0.3 * crew * (1 + (mods?.chargeRate ?? 0)) * (event?.storm ? 1.35 : 1);
      f.charge = Math.min(1, f.charge + gain * dt);
      f.charging = f.charge < 1;
    } else {
      f.charge = Math.max(0, f.charge - dt * 0.035);
    }
  };

  f.reset = function reset() {
    f.charge = 0;
    f.mills = [];
    f.windbreaks = [];
    f.millCount = 0;
    f.windbreakCount = 0;
    f.dirty = true;
  };

  // Inside a breakweave's 5x5 column (one below the block up to three above).
  f.protects = function protects(x, y, z) {
    for (const w of f.windbreaks) {
      if (Math.abs(w.x - x) <= 2 && Math.abs(w.z - z) <= 2 && Math.abs(w.y - y) <= 3) return true;
    }
    return false;
  };

  f.multiplier = function multiplier() {
    return 1 + f.charge * 0.9;
  };

  return f;
}
