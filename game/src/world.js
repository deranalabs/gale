// The archipelago: one 96 x 48 x 96 voxel world, three islands, sea, and a starter hut.
// Pure data, no renderer: render.js turns this into meshes. Block ids double as palette entries.
import { PALETTE, DERIVED, mix } from './palette.js';

export const WORLD_X = 96;
export const WORLD_Y = 48;
export const WORLD_Z = 96;
export const SEA_LEVEL = 13;

export const AIR = 0;
export const STONE = 1;
export const WOOD = 2;
export const GLASS = 3;
export const WINDBREAK = 4;
export const WINDMILL = 5;
export const LANTERN = 6;
export const GRASS = 7;
export const SAND = 8;
export const WATER = 9;
export const DEEP = 10;

export const BLOCKS = [
  { id: AIR, name: 'air', solid: false, color: 0x000000 },
  { id: STONE, name: 'Slate', solid: true, heavy: true, color: DERIVED.stone, dark: DERIVED.stoneDark },
  { id: WOOD, name: 'Driftwood', solid: true, heavy: false, color: PALETTE.driftwood, dark: DERIVED.woodDark },
  { id: GLASS, name: 'Skyglass', solid: true, heavy: false, light: true, glass: true, color: DERIVED.glass, dark: mix(DERIVED.glass, PALETTE.seaDeep, 0.4) },
  { id: WINDBREAK, name: 'Breakweave', solid: true, heavy: true, color: DERIVED.breakweave, dark: mix(DERIVED.breakweave, PALETTE.stormZenith, 0.3) },
  { id: WINDMILL, name: 'Windmill', solid: true, heavy: true, mill: true, color: PALETTE.millCream, dark: mix(PALETTE.millCream, PALETTE.sand, 0.55) },
  { id: LANTERN, name: 'Ember lamp', solid: true, heavy: false, light: true, glow: true, color: PALETTE.lamp, dark: mix(PALETTE.lamp, PALETTE.driftwood, 0.45) },
  { id: GRASS, name: 'Moss turf', solid: true, heavy: true, terrain: true, color: PALETTE.moss, dark: mix(PALETTE.moss, PALETTE.stormZenith, 0.35) },
  { id: SAND, name: 'Shoal sand', solid: true, heavy: true, terrain: true, color: PALETTE.sand, dark: mix(PALETTE.sand, PALETTE.driftwood, 0.35) },
  { id: WATER, name: 'Tide', solid: false, water: true, color: PALETTE.seaShallow, dark: PALETTE.seaDeep },
  { id: DEEP, name: 'Abyss stone', solid: true, heavy: true, terrain: true, color: mix(DERIVED.stoneDark, PALETTE.stormZenith, 0.35), dark: mix(DERIVED.stoneDark, PALETTE.stormZenith, 0.6) },
];

// The six blocks a player can put down, in hotbar order.
export const HOTBAR = [STONE, WOOD, GLASS, WINDBREAK, WINDMILL, LANTERN];

export const BLOCK = Object.fromEntries(BLOCKS.map((b) => [b.id, b]));

export const ISLES = [
  { name: 'Driftwood Cay', cx: 28, cz: 31, r: 18, top: 23, hill: 4 },
  { name: 'Kestrel Reach', cx: 71, cz: 30, r: 15, top: 25, hill: 5 },
  { name: 'Lantern Isle', cx: 51, cz: 75, r: 14, top: 22, hill: 3 },
];

export function createWorld(seed = 7) {
  const seedNum = seed >>> 0;
  const data = new Uint8Array(WORLD_X * WORLD_Y * WORLD_Z);
  const surface = new Int16Array(WORLD_X * WORLD_Z);
  const isleOf = new Int8Array(WORLD_X * WORLD_Z).fill(-1);
  const lamps = new Set();

  const idx = (x, y, z) => (y * WORLD_Z + z) * WORLD_X + x;
  const inside = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < WORLD_X && y < WORLD_Y && z < WORLD_Z;

  function get(x, y, z) {
    if (!inside(x, y, z)) return AIR;
    return data[idx(x, y, z)];
  }
  function set(x, y, z, id) {
    if (!inside(x, y, z)) return;
    const i = idx(x, y, z);
    const wasLamp = data[i] === LANTERN;
    data[i] = id;
    if (id === LANTERN) lamps.add(i);
    else if (wasLamp) lamps.delete(i);
  }

  // ---- terrain height field -------------------------------------------------
  const rand = mulberry32(seedNum ^ 0x9e3779b9);
  const noise = makeNoise(seedNum);

  function islandHeight(x, z) {
    let h = 6.2 + noise(x * 0.055 + 11.3, z * 0.055 - 4.7) * 2.4;
    let best = -1;
    let bestD = 0;
    for (let i = 0; i < ISLES.length; i++) {
      const isle = ISLES[i];
      const dx = x - isle.cx;
      const dz = z - isle.cz;
      const wobble = (noise(x * 0.1 + i * 31, z * 0.1 - i * 17) - 0.5) * 0.26;
      const d = Math.sqrt(dx * dx + dz * dz) / isle.r + wobble;
      if (d < 1) {
        const t = Math.pow(1 - d * d, 0.62);
        const hh = 7.2 + t * (isle.top - 7.2 + isle.hill * t);
        if (hh > h) h = hh;
        // remember which island owns this column (nearest centre wins)
        if (best === -1 || d < bestD) {
          best = i;
          bestD = d;
        }
      }
    }
    return { h: Math.round(h), isle: best };
  }

  for (let z = 0; z < WORLD_Z; z++) {
    for (let x = 0; x < WORLD_X; x++) {
      const { h, isle } = islandHeight(x, z);
      surface[z * WORLD_X + x] = h;
      isleOf[z * WORLD_X + x] = h > SEA_LEVEL ? isle : -1;
      for (let y = 0; y <= h; y++) {
        let id;
        if (y === 0) id = DEEP;
        else if (y >= h - 1) id = h > SEA_LEVEL + 1 ? GRASS : SAND;
        else if (y >= h - 4) id = h > SEA_LEVEL + 2 ? SAND : (h > SEA_LEVEL - 2 ? SAND : DEEP);
        else id = y < 4 ? DEEP : STONE;
        set(x, y, z, id);
      }
      for (let y = h + 1; y <= SEA_LEVEL; y++) set(x, y, z, WATER);
    }
  }

  // A few rock spurs so the skylines are not three soft buns.
  for (let i = 0; i < 26; i++) {
    const isle = ISLES[i % ISLES.length];
    const a = rand() * Math.PI * 2;
    const r = isle.r * (0.25 + rand() * 0.55);
    const cx = Math.round(isle.cx + Math.cos(a) * r);
    const cz = Math.round(isle.cz + Math.sin(a) * r);
    const top = (surface[cz * WORLD_X + cx] ?? SEA_LEVEL) + 1 + Math.floor(rand() * 3);
    for (let y = SEA_LEVEL - 1; y <= Math.min(top, WORLD_Y - 2); y++) {
      const rad = y > top - 2 ? 0 : 1;
      for (let dx = -rad; dx <= rad; dx++) {
        for (let dz = -rad; dz <= rad; dz++) {
          if (get(cx + dx, y, cz + dz) === AIR || get(cx + dx, y, cz + dz) === WATER) set(cx + dx, y, cz + dz, STONE);
        }
      }
    }
  }

  const heightAt = (x, z) => {
    if (x < 0 || z < 0 || x >= WORLD_X || z >= WORLD_Z) return -1;
    return surface[z * WORLD_X + x];
  };
  const islandOf = (x, z) => {
    if (x < 0 || z < 0 || x >= WORLD_X || z >= WORLD_Z) return -1;
    return isleOf[z * WORLD_X + x];
  };

  const islands = ISLES.map((isle, i) => ({
    index: i,
    name: isle.name,
    cx: isle.cx,
    cz: isle.cz,
    r: isle.r,
    top: isle.top,
    discovered: false,
  }));

  // ---- the starter hut ------------------------------------------------------
  // A driftwood hut on the spawn isle: the "save a hut" contract has something to save,
  // and a new player sees what a roof and a windbreak are for. It sits on the cay's north
  // shoulder: seven blocks south of its door the shelf is still above the tide, so the spawn
  // and the whole flattened pad are on solid ground rather than hanging over the sea.
  const spawnIsle = islands[0];
  const hutX = spawnIsle.cx + 2;
  const hutZ = spawnIsle.cz + 1;
  const ground = heightAt(hutX + 3, hutZ + 3);
  const hutBase = ground + 1;
  const hutBlocks = new Set();
  const put = (x, y, z, id, tag) => {
    set(x, y, z, id);
    hutBlocks.add(idx(x, y, z));
  };

  // Flatten and fill one 9-wide pad from the hut's north wall to the spawn, thirteen blocks
  // south of the hut origin: everything above the base is cleared and everything below it is
  // filled, so every pad column (the spawn's included) is solid all the way down.
  const PAD_X0 = hutX - 1;
  const PAD_X1 = hutX + 7;
  const PAD_Z0 = hutZ - 1;
  const PAD_Z1 = hutZ + 13;
  for (let gx = PAD_X0; gx <= PAD_X1; gx++) {
    for (let gz = PAD_Z0; gz <= PAD_Z1; gz++) {
      const g = heightAt(gx, gz);
      for (let y = hutBase + 1; y <= hutBase + 7; y++) set(gx, y, gz, AIR);
      for (let y = Math.min(g + 1, hutBase); y <= hutBase; y++) set(gx, y, gz, SAND);
      surface[gz * WORLD_X + gx] = hutBase;
    }
  }
  // walls: 7 wide, 4 tall, 7 deep, with a door on the south face
  for (let dx = 0; dx < 7; dx++) {
    for (let dz = 0; dz < 7; dz++) {
      for (let dy = 0; dy < 4; dy++) {
        const edgeX = dx === 0 || dx === 6;
        const edgeZ = dz === 0 || dz === 6;
        if (!edgeX && !edgeZ) continue;
        const isDoor = dz === 6 && dx >= 3 && dx <= 4 && dy < 3;
        const isWindow = dy === 2 && ((dx === 2 && edgeZ) || (dz === 2 && edgeX) || (dx === 4 && edgeZ));
        if (isDoor) continue;
        put(hutX + dx, hutBase + dy, hutZ + dz, isWindow ? GLASS : WOOD);
      }
    }
  }
  for (let dx = -1; dx <= 7; dx++) {
    for (let dz = -1; dz <= 7; dz++) put(hutX + dx, hutBase + 4, hutZ + dz, WOOD);
  }
  put(hutX + 3, hutBase + 2, hutZ + 3, LANTERN);
  put(hutX + 1, hutBase + 3, hutZ + 1, LANTERN);

  // A breakweave fence on the pad's west edge beside the hut, so the mechanic is legible before
  // the first storm. It is scenery, not hut: only a hut block breaking fails "save the hut".
  for (let i = 0; i < 4; i++) {
    set(hutX - 1, hutBase + 1, hutZ + 2 + i, WINDBREAK);
    if (i < 3) set(hutX - 1, hutBase + 2, hutZ + 2 + i, WINDBREAK);
  }

  // Seven blocks south of the door, facing it (yaw 0 looks north, toward the hut).
  const spawn = { x: hutX + 3.5, y: hutBase + 1.1, z: PAD_Z1, yaw: 0, pitch: -0.04 };

  // ---- landmarks, paths and small props ------------------------------------
  // Each isle gets one tall landmark that reads from the other two: a mill tower on the cay,
  // a broken watchtower on the reach, and a great sail mast in the grove.
  const TAU = Math.PI * 2;
  const props = {
    shadows: [{ x: hutX + 3.5, z: hutZ + 3.5, y: hutBase + 1, r: 6.2, strength: 0.5 }],
    mills: [],
    trees: [],
    grass: [],
    flags: [],
    rocks: [],
    crates: [],
    sail: null,
  };

  const landAt = (x, z) => {
    const h = heightAt(x, z);
    return h > SEA_LEVEL ? h : -1;
  };
  const addShadow = (x, z, y, r, strength) => props.shadows.push({ x, z, y, r, strength });

  function paving(x, z) {
    const h = landAt(x, z);
    if (h < 0) return;
    const above = get(x, h + 1, z);
    if (above === AIR) set(x, h + 1, z, STONE);
  }

  function lampPost(x, z) {
    const h = landAt(x, z);
    if (h < 0 || get(x, h + 1, z) !== AIR) return;
    set(x, h + 1, z, WOOD);
    set(x, h + 2, z, LANTERN);
  }

  // -- home isle: the tall mill tower, a stone path and lanterns --
  const towerX = 19;
  const towerZ = 28;
  const towerGround = landAt(towerX, towerZ);
  if (towerGround > 0) {
    const base = towerGround + 1;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        for (let dy = 0; dy < 6; dy++) set(towerX + dx, base + dy, towerZ + dz, WINDMILL);
        if (Math.abs(dx) === 1 || Math.abs(dz) === 1) set(towerX + dx, base + 6, towerZ + dz, WOOD);
      }
    }
    set(towerX, base + 6, towerZ, WOOD);
    set(towerX + 1, base + 4, towerZ + 1, LANTERN);
    props.mills.push({ x: towerX, y: base + 6, z: towerZ });
    addShadow(towerX + 0.5, towerZ + 0.5, base, 4.8, 0.4);
  }

  for (let z = PAD_Z1 + 1; z <= PAD_Z1 + 11; z++) paving(hutX + 3, z);
  for (let t = 0; t <= 11; t++) paving(28 - t, 39 - t);
  lampPost(hutX + 3, PAD_Z1 + 3);
  lampPost(hutX + 3, PAD_Z1 + 8);
  lampPost(26, 37);
  lampPost(22, 33);

  const homeFlagY = landAt(37, 44);
  if (homeFlagY >= 0) props.flags.push({ x: 37.5, y: homeFlagY + 1, z: 44.5 });

  // -- ruin isle: a broken stone watchtower, arches and fallen blocks --
  const ruinX = 71;
  const ruinZ = 30;
  const ruinGround = landAt(ruinX, ruinZ);
  if (ruinGround > 0) {
    const base = ruinGround + 1;
    for (let dx = 0; dx < 4; dx++) {
      for (let dz = 0; dz < 4; dz++) {
        const edge = dx === 0 || dx === 3 || dz === 0 || dz === 3;
        if (!edge) continue;
        for (let dy = 0; dy < 10; dy++) {
          // Torn open at the top and holed through the seaward wall.
          if (dy > 5 && rand() < 0.34) continue;
          if (dy === 3 && dx === 0 && dz === 2) continue;
          if (dy === 8 && dx === 3 && dz <= 1) continue;
          set(ruinX + dx, base + dy, ruinZ + dz, STONE);
        }
      }
    }
    set(ruinX, base + 10, ruinZ, STONE);
    set(ruinX + 3, base + 6, ruinZ + 3, LANTERN);
    addShadow(ruinX + 2, ruinZ + 2, base, 5.2, 0.42);
    for (let i = 0; i < 12; i++) {
      const x = ruinX - 4 + Math.floor(rand() * 12);
      const z = ruinZ - 3 + Math.floor(rand() * 12);
      const h = landAt(x, z);
      if (h > 0 && get(x, h + 1, z) === AIR) set(x, h + 1, z, STONE);
    }
  }

  function arch(cx, cz) {
    const h1 = landAt(cx, cz);
    const h2 = landAt(cx + 3, cz);
    if (h1 < 0 || h2 < 0) return;
    const base = Math.max(h1, h2) + 1;
    for (let dy = 0; dy < 3; dy++) {
      set(cx, base + dy, cz, STONE);
      set(cx + 3, base + dy, cz, STONE);
    }
    for (let dx = 0; dx <= 3; dx++) set(cx + dx, base + 3, cz, STONE);
    set(cx + 1, base + 4, cz, STONE);
    addShadow(cx + 1.5, cz + 0.5, base, 3.4, 0.3);
  }
  arch(64, 35);
  arch(75, 23);
  const ruinFlag = landAt(ruinX - 5, ruinZ + 6);
  if (ruinFlag >= 0) props.flags.push({ x: ruinX - 4.5, y: ruinFlag + 1, z: ruinZ + 6.5 });
  lampPost(ruinX - 4, ruinZ + 3);
  lampPost(ruinX + 5, ruinZ - 2);

  // -- grove isle: a great sail mast, wind-bent trees and a stone clearing --
  const mastX = 51;
  const mastZ = 75;
  const mastGround = landAt(mastX, mastZ);
  if (mastGround > 0) {
    const base = mastGround + 1;
    for (let y = 0; y < 12; y++) set(mastX, base + y, mastZ, WOOD);
    for (let dx = -4; dx <= 4; dx++) set(mastX + dx, base + 9, mastZ, WOOD);
    set(mastX, base + 12, mastZ, LANTERN);
    props.sail = { x: mastX + 0.5, y: base + 9.5, z: mastZ + 0.5, w: 8, h: 6.2 };
    addShadow(mastX + 0.5, mastZ + 0.5, base, 5, 0.4);
    for (let i = 0; i < 10; i++) {
      const a = rand() * TAU;
      const r = 3.5 + rand() * 7;
      const x = Math.round(mastX + Math.cos(a) * r);
      const z = Math.round(mastZ + Math.sin(a) * r);
      const h = landAt(x, z);
      if (h < 0 || get(x, h, z) !== GRASS) continue;
      if (Math.abs(x - mastX) < 2 && Math.abs(z - mastZ) < 2) continue;
      props.trees.push({
        x: x + 0.5,
        y: h + 1,
        z: z + 0.5,
        s: 0.78 + rand() * 0.55,
        bend: 0.22 + rand() * 0.34,
      });
      addShadow(x + 0.5, z + 0.5, h + 1, 2.1, 0.3);
    }
  }
  const groveFlag = landAt(mastX + 5, mastZ + 4);
  if (groveFlag >= 0) props.flags.push({ x: mastX + 5.5, y: groveFlag + 1, z: mastZ + 4.5 });
  lampPost(mastX - 5, mastZ + 4);
  lampPost(mastX + 6, mastZ - 3);

  // Two small trees on the home isle, so the cay is not only hut and grass.
  for (const [tx, tz] of [[16, 38], [40, 24]]) {
    const h = landAt(tx, tz);
    if (h < 0 || get(tx, h, tz) !== GRASS) continue;
    props.trees.push({ x: tx + 0.5, y: h + 1, z: tz + 0.5, s: 0.82, bend: 0.16 });
    addShadow(tx + 0.5, tz + 0.5, h + 1, 1.9, 0.28);
  }

  // Grass tufts: a little low-poly cover on every grassy shoulder.
  for (let isleIndex = 0; isleIndex < islands.length; isleIndex++) {
    const isle = islands[isleIndex];
    for (let i = 0; i < 120 && props.grass.length < 300; i++) {
      const a = rand() * TAU;
      const r = isle.r * (0.15 + rand() * 0.75);
      const x = Math.round(isle.cx + Math.cos(a) * r);
      const z = Math.round(isle.cz + Math.sin(a) * r);
      const h = landAt(x, z);
      if (h < 0 || get(x, h, z) !== GRASS) continue;
      if (x >= PAD_X0 - 1 && x <= PAD_X1 + 1 && z >= PAD_Z0 - 1 && z <= PAD_Z1 + 1) continue;
      props.grass.push({ x: x + 0.5, y: h + 1, z: z + 0.5, s: 0.7 + rand() * 0.75, ph: rand() * TAU });
    }
  }

  // Rocks and crates: cheap silhouettes that stop any area reading as a bare shelf.
  for (const isle of islands) {
    for (let i = 0; i < 8; i++) {
      const a = rand() * TAU;
      const r = isle.r * (0.35 + rand() * 0.55);
      const x = Math.round(isle.cx + Math.cos(a) * r);
      const z = Math.round(isle.cz + Math.sin(a) * r);
      const h = landAt(x, z);
      if (h < 0) continue;
      if (x >= PAD_X0 - 1 && x <= PAD_X1 + 1 && z >= PAD_Z0 - 1 && z <= PAD_Z1 + 1) continue;
      props.rocks.push({ x: x + 0.5, y: h + 1, z: z + 0.5, s: 0.45 + rand() * 0.85, rot: rand() * TAU });
    }
  }
  for (const [cx, cz] of [[25, 45], [39, 43], [67, 33], [56, 70]]) {
    const h = landAt(cx, cz);
    if (h >= 0) props.crates.push({ x: cx + 0.5, y: h + 1, z: cz + 0.5, s: 0.8 + rand() * 0.3 });
  }

  function lampPositions() {
    const out = [];
    for (const i of lamps) {
      const x = i % WORLD_X;
      const rest = Math.floor(i / WORLD_X);
      const z = rest % WORLD_Z;
      const y = Math.floor(rest / WORLD_Z);
      out.push({ x, y, z });
    }
    return out;
  }

  return {
    size: { x: WORLD_X, y: WORLD_Y, z: WORLD_Z },
    data,
    idx,
    inside,
    get,
    set,
    heightAt,
    islandOf,
    islands,
    hutBlocks,
    hut: { x: hutX, y: hutBase, z: hutZ, w: 7, d: 7, h: 4 },
    spawn,
    props,
    lampPositions,
    isSolid(x, y, z) {
      const b = BLOCK[get(x, y, z)];
      return !!(b && b.solid);
    },
    isWater(x, y, z) {
      return get(x, y, z) === WATER;
    },
    topSolidY(x, z) {
      for (let y = WORLD_Y - 1; y >= 0; y--) if (this.isSolid(x, y, z)) return y;
      return -1;
    },
  };
}

// ---- small deterministic helpers -------------------------------------------

export function mulberry32(a) {
  let t = a >>> 0;
  return function () {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(x, z, seed) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263) + Math.imul(seed | 0, 362437);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function makeNoise(seed) {
  const smooth = (t) => t * t * (3 - 2 * t);
  return function noise2(x, z) {
    const xi = Math.floor(x);
    const zi = Math.floor(z);
    const xf = x - xi;
    const zf = z - zi;
    const a = hash2(xi, zi, seed);
    const b = hash2(xi + 1, zi, seed);
    const c = hash2(xi, zi + 1, seed);
    const d = hash2(xi + 1, zi + 1, seed);
    const u = smooth(xf);
    const v = smooth(zf);
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
  };
}
