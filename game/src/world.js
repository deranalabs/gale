// The archipelago: one 96 x 48 x 96 voxel world, three islands, sea, and a starter hut.
// Pure data, no renderer: render.js turns this into meshes. Block ids double as palette entries.
import { PALETTE, DERIVED, mix } from './palette.js';

export const WORLD_X = 256;
export const WORLD_Y = 48;
export const WORLD_Z = 256;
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
  { name: 'Driftwood Cay', cx: 28, cz: 31, r: 18, top: 23, hill: 4, lore: 'home cay, where the last mill still turns' },
  { name: 'Kestrel Reach', cx: 71, cz: 30, r: 15, top: 25, hill: 5, lore: 'the Fallen Temple, its east wall taken by the gales', boon: { key: 'erosionResist', add: 0.15, name: 'Temple Stones', text: 'loose blocks resist erosion +15%' } },
  { name: 'Lantern Isle', cx: 51, cz: 75, r: 14, top: 22, hill: 3, lore: 'the Tailwind Shrine, where gliders jump', boon: { key: 'glidePower', add: 0.2, name: 'Shrine Wind', text: 'glide lift and push +20%' } },
  { name: 'Gull Shoals', cx: 122, cz: 40, r: 17, top: 19, hill: 2, biome: 'dunes', mark: 'lighthouse', lore: "the dune lighthouse still burns for lost gliders", boon: { key: 'magnet', add: 1, name: 'Lighthouse Beam', text: 'seeds drift to you from further away' } },
  { name: 'Ember Highlands', cx: 172, cz: 64, r: 26, top: 31, hill: 7, biome: 'peaks', mark: 'mills', lore: "two mills on the high slate, still grinding", boon: { key: 'chargeRate', add: 0.2, name: 'Millers\' Craft', text: 'windmills charge 20% faster' } },
  { name: "Weaver's Cay", cx: 104, cz: 112, r: 19, top: 22, hill: 3, mark: 'village', lore: "the weavers' village, whose breakweave holds the wind", boon: { key: 'drainResist', add: 0.15, name: 'Woven Cloaks', text: 'storms drain hearts 15% slower' } },
  { name: 'Stormbreak Spire', cx: 178, cz: 138, r: 15, top: 34, hill: 8, biome: 'peaks', mark: 'ruin', lore: "a broken shrine on the highest cliff in the sea", boon: { key: 'extraHearts', add: 1, name: 'Cliff Heart', text: '+1 maximum heart' } },
  { name: 'Kite Atoll', cx: 60, cz: 150, r: 21, top: 17, hill: 1, biome: 'atoll', mark: 'shrine', lore: "a ring of sand around a quiet lagoon", boon: { key: 'moveSpeed', add: 0.1, name: 'Lagoon Legs', text: 'walk and swim 10% faster' } },
  { name: 'Sunward Reach', cx: 140, cz: 186, r: 24, top: 26, hill: 4, mark: 'temple', lore: "the Great Wind Temple, where the wind-folk last stood", boon: { key: 'seedBonus', add: 0.25, name: 'Temple Blessing', text: 'every seed is worth 25% more' } },
];
// Bare rock islets between the isles: sea texture, never counted as isles.
export const ROCKS = [
  [96, 35, 3.2], [147, 52, 2.8], [175, 101, 3.4], [159, 162, 3.0], [122, 149, 3.0],
  [82, 131, 2.8], [55, 112, 3.2], [78, 93, 2.8], [210, 190, 2.6], [30, 196, 2.6],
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
    let shore = 1;
    for (let i = 0; i < ISLES.length; i++) {
      const isle = ISLES[i];
      const dx = x - isle.cx;
      const dz = z - isle.cz;
      const wobble = (noise(x * 0.07 + i * 31, z * 0.07 - i * 17) - 0.5) * 0.46
        + (noise(x * 0.19 - i * 13, z * 0.19 + i * 29) - 0.5) * 0.16;
      const ang = i * 2.1 + 0.6;
      const ax = (dx * Math.cos(ang) + dz * Math.sin(ang)) / 1.28;
      const az = (dz * Math.cos(ang) - dx * Math.sin(ang)) * 1.18;
      const d = Math.sqrt(ax * ax + az * az) / isle.r + wobble;
      if (d < 1) {
        // rolling hills from noise inside a coast mask, instead of one radial cone
        const coast = Math.min(1, Math.max(0, (1 - d) / 0.42));
        const m = coast * coast * (3 - 2 * coast);
        const hills = noise(x * 0.085 + i * 7.1, z * 0.085 - i * 5.3) * 0.7 + noise(x * 0.2 - i * 3.7, z * 0.2 + i * 9.1) * 0.3;
        const land = SEA_LEVEL + 1.4 + (isle.top + isle.hill - SEA_LEVEL - 1.4) * (0.25 + 0.75 * hills) * (0.55 + 0.45 * (1 - d));
        const lagoon = isle.biome === 'atoll' ? Math.min(1, Math.max(0, (d - 0.42) / 0.16)) : 1;
        const hh = 7.2 + (land - 7.2) * m * lagoon;
        if (hh > h) shore = Math.min(shore, coast);
        if (hh > h) h = hh;
        // remember which island owns this column (nearest centre wins)
        if (best === -1 || d < bestD) {
          best = i;
          bestD = d;
        }
      }
    }
    for (let k = 0; k < ROCKS.length; k++) {
      const [rx, rz, rr] = ROCKS[k];
      const rd = Math.hypot(x - rx, z - rz) / rr + (noise(x * 0.3 + k, z * 0.3) - 0.5) * 0.5;
      if (rd < 1) h = Math.max(h, SEA_LEVEL + 0.6 + (1 - rd) * 3.2);
    }
    return { h: Math.round(h), isle: best, beach: shore < 0.4 };
  }

  for (let z = 0; z < WORLD_Z; z++) {
    for (let x = 0; x < WORLD_X; x++) {
      const { h, isle, beach } = islandHeight(x, z);
      surface[z * WORLD_X + x] = h;
      isleOf[z * WORLD_X + x] = h > SEA_LEVEL ? isle : -1;
      for (let y = 0; y <= h; y++) {
        let id;
        if (y === 0) id = DEEP;
        else if (y >= h - 1) {
          const biome = isle >= 0 ? ISLES[isle].biome : 'rock';
          if (biome === 'rock' && h > SEA_LEVEL) id = STONE;
          else if (biome === 'dunes') id = SAND;
          else if (biome === 'peaks' && h > SEA_LEVEL + 11) id = STONE;
          else id = h > SEA_LEVEL + 1 && !(beach && h <= SEA_LEVEL + 3) ? GRASS : SAND;
        }
        else if (y >= h - 4) id = h > SEA_LEVEL + 3 && !beach ? (y >= h - 2 ? GRASS : STONE) : (h > SEA_LEVEL - 2 ? SAND : DEEP);
        else id = y < 4 ? DEEP : STONE;
        set(x, y, z, id);
      }
      for (let y = h + 1; y <= SEA_LEVEL; y++) set(x, y, z, WATER);
    }
  }

  // A few rock spurs so the skylines are not three soft buns.
  for (let i = 0; i < 9; i++) {
    const isle = ISLES[i % ISLES.length];
    const a = rand() * Math.PI * 2;
    const r = isle.r * (0.25 + rand() * 0.55);
    const cx = Math.round(isle.cx + Math.cos(a) * r);
    const cz = Math.round(isle.cz + Math.sin(a) * r);
    const top = (surface[cz * WORLD_X + cx] ?? SEA_LEVEL) + 1 + Math.floor(rand() * 2);
    for (let y = SEA_LEVEL - 1; y <= Math.min(top, WORLD_Y - 2); y++) {
      const rad = y > top - 1 ? 0 : 1;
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
    lore: isle.lore,
    boon: isle.boon ?? null,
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
      for (let y = Math.min(g + 1, hutBase); y <= hutBase; y++) set(gx, y, gz, GRASS);
      surface[gz * WORLD_X + gx] = hutBase;
    }
  }
  for (let dx = -1; dx <= 7; dx++) {
    for (let dz = -1; dz <= 7; dz++) {
      if (dx === -1 || dx === 7 || dz === -1 || dz === 7) set(hutX + dx, hutBase, hutZ + dz, STONE);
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
  // a stepped driftwood gable with a ridge banner, so the hut reads as a home, not a crate
  for (let k = 0; k <= 4; k++) {
    for (let dx = -1; dx <= 7; dx++) {
      for (let dz = -1 + k; dz <= 7 - k; dz++) {
        if (k > 0 && dz > -1 + k && dz < 7 - k && dx > -1 && dx < 7) continue;
        put(hutX + dx, hutBase + 4 + k, hutZ + dz, WOOD);
      }
    }
  }
  const hutFlag = { x: hutX + 7.5, y: hutBase + 9, z: hutZ + 3.5 };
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
  props.flags.push(hutFlag);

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

  // A skyglass wind shrine: slate pillars, a stepped skyglass crown, a lamp at its heart and
  // red banners on the pillar tops, so every isle has a landmark that shows the wind.
  function shrine(cx, cz, ruined) {
    const g = landAt(cx, cz);
    if (g < 0) return -1;
    const base = g + 1;
    for (let dx = -3; dx <= 3; dx++) {
      for (let dz = -3; dz <= 3; dz++) {
        const h = landAt(cx + dx, cz + dz);
        for (let y = Math.max(0, h + 1); y < base; y++) set(cx + dx, y, cz + dz, STONE);
        set(cx + dx, base, cz + dz, STONE);
        for (let y = base + 1; y <= base + 9; y++) set(cx + dx, y, cz + dz, AIR);
      }
    }
    for (const [px, pz] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) {
      const top = ruined && px > 0 ? 3 : 5;
      for (let y = 1; y <= top; y++) set(cx + px, base + y, cz + pz, SAND);
      if (top === 5) props.flags.push({ x: cx + px + 0.5, y: base + 6, z: cz + pz + 0.5 });
    }
    for (let d = -3; d <= 3; d++) {
      if (ruined && d > 0) continue;
      set(cx + d, base + 6, cz - 3, SAND);
      set(cx + d, base + 6, cz + 3, SAND);
      set(cx - 3, base + 6, cz + d, SAND);
      if (!ruined) set(cx + 3, base + 6, cz + d, SAND);
    }
    if (!ruined) {
      for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) set(cx + dx, base + 7, cz + dz, GLASS);
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) set(cx + dx, base + 8, cz + dz, GLASS);
      set(cx, base + 9, cz, LANTERN);
    }
    set(cx, base + 1, cz, WOOD);
    set(cx, base + 2, cz, LANTERN);
    addShadow(cx + 0.5, cz + 0.5, base, 6, 0.4);
    return base;
  }

  // -- home isle: the tall mill tower, a stone path and lanterns --
  const towerX = 19;
  const towerZ = 28;
  const towerGround = landAt(towerX, towerZ);
  if (towerGround > 0) {
    const base = towerGround + 1;
    for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) { set(towerX + dx, base, towerZ + dz, STONE); set(towerX + dx, base - 1, towerZ + dz, STONE); }
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        for (let dy = 0; dy < 6; dy++) set(towerX + dx, base + dy, towerZ + dz, WINDMILL);
        if (Math.abs(dx) === 1 || Math.abs(dz) === 1) set(towerX + dx, base + 6, towerZ + dz, WOOD);
      }
    }
    set(towerX, base + 6, towerZ, WOOD);
    set(towerX, base + 7, towerZ, WOOD);
    props.flags.push({ x: towerX + 0.5, y: base + 8, z: towerZ + 0.5 });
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

  // -- ruin isle: the fallen wind temple, its east half torn down by the gales --
  const ruinX = 71;
  const ruinZ = 30;
  const ruinBase = shrine(ruinX, ruinZ, true);
  if (ruinBase > 0) {
    for (let i = 0; i < 10; i++) {
      const x = ruinX + 2 + Math.floor(rand() * 7);
      const z = ruinZ - 4 + Math.floor(rand() * 9);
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
    shrine(mastX, mastZ, false);
    addShadow(mastX + 0.5, mastZ + 0.5, base, 5, 0.4);
    for (let i = 0; i < 10; i++) {
      const a = rand() * TAU;
      const r = 3.5 + rand() * 7;
      const x = Math.round(mastX + Math.cos(a) * r);
      const z = Math.round(mastZ + Math.sin(a) * r);
      const h = landAt(x, z);
      if (h < 0 || get(x, h, z) !== GRASS) continue;
      if (Math.abs(x - mastX) < 5 && Math.abs(z - mastZ) < 5) continue;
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

  // ---- landmarks of the outer isles: one per isle, all in the shrine style ----
  function footing(cx, cz, rx, rz) {
    let top = -1;
    for (let dx = -rx; dx <= rx; dx++) for (let dz = -rz; dz <= rz; dz++) top = Math.max(top, landAt(cx + dx, cz + dz));
    if (top < 0) return -1;
    const base = top + 1;
    for (let dx = -rx; dx <= rx; dx++) {
      for (let dz = -rz; dz <= rz; dz++) {
        const h = landAt(cx + dx, cz + dz);
        for (let y = Math.max(1, h + 1); y <= base; y++) set(cx + dx, y, cz + dz, STONE);
      }
    }
    return base;
  }

  function cottage(cx, cz) {
    const base = footing(cx, cz, 3, 3);
    if (base < 0) return;
    for (let dx = -2; dx <= 2; dx++) {
      for (let dz = -2; dz <= 2; dz++) {
        const edge = Math.abs(dx) === 2 || Math.abs(dz) === 2;
        for (let dy = 1; dy <= 3; dy++) {
          if (!edge) { set(cx + dx, base + dy, cz + dz, AIR); continue; }
          const door = dz === 2 && dx === 0 && dy < 3;
          const win = dy === 2 && (dx === 0 || dz === 0) && !door;
          set(cx + dx, base + dy, cz + dz, door ? AIR : win ? GLASS : WOOD);
        }
      }
    }
    for (let k = 0; k <= 3; k++) {
      for (let dx = -3; dx <= 3; dx++) {
        for (let dz = -3 + k; dz <= 3 - k; dz++) {
          if (k > 0 && dz > -3 + k && dz < 3 - k && Math.abs(dx) < 3) continue;
          set(cx + dx, base + 4 + k, cz + dz, WOOD);
        }
      }
    }
    set(cx, base + 2, cz, LANTERN);
    props.flags.push({ x: cx + 3.5, y: base + 8, z: cz + 0.5 });
    addShadow(cx + 0.5, cz + 0.5, base, 4.5, 0.35);
  }

  function lighthouse(cx, cz) {
    const base = footing(cx, cz, 2, 2);
    if (base < 0) return;
    for (let dy = 1; dy <= 11; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
          set(cx + dx, base + dy, cz + dz, Math.floor((dy - 1) / 2) % 2 ? SAND : WINDMILL);
        }
      }
    }
    for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) set(cx + dx, base + 12, cz + dz, STONE);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) set(cx + dx, base + 13, cz + dz, GLASS);
    set(cx, base + 13, cz, LANTERN);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) set(cx + dx, base + 14, cz + dz, WOOD);
    props.flags.push({ x: cx + 0.5, y: base + 15, z: cz + 0.5 });
    addShadow(cx + 0.5, cz + 0.5, base, 4, 0.4);
  }

  function millTower(cx, cz) {
    const base = footing(cx, cz, 2, 2);
    if (base < 0) return;
    for (let dy = 1; dy <= 7; dy++) for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) set(cx + dx, base + dy, cz + dz, WINDMILL);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) set(cx + dx, base + 8, cz + dz, WOOD);
    set(cx, base + 9, cz, WOOD);
    props.mills.push({ x: cx, y: base + 8, z: cz });
    props.flags.push({ x: cx + 0.5, y: base + 10, z: cz + 0.5 });
    addShadow(cx + 0.5, cz + 0.5, base, 4, 0.4);
  }

  function greatTemple(cx, cz) {
    const base = footing(cx, cz, 6, 6);
    if (base < 0) return;
    for (let dx = -5; dx <= 5; dx++) for (let dz = -5; dz <= 5; dz++) set(cx + dx, base + 1, cz + dz, STONE);
    for (let dx = -6; dx <= 6; dx++) for (let dz = -6; dz <= 6; dz++) for (let y = base + 2; y <= base + 14; y++) set(cx + dx, y, cz + dz, AIR);
    for (let px = -4; px <= 4; px += 4) {
      for (let pz = -4; pz <= 4; pz += 4) {
        if (px === 0 && pz === 0) continue;
        for (let y = 2; y <= 8; y++) set(cx + px, base + y, cz + pz, SAND);
        props.flags.push({ x: cx + px + 0.5, y: base + 9, z: cz + pz + 0.5 });
      }
    }
    for (let d = -5; d <= 5; d++) {
      for (const e of [-5, 5]) {
        set(cx + d, base + 9, cz + e, SAND);
        set(cx + e, base + 9, cz + d, SAND);
      }
    }
    for (let k = 0; k < 4; k++) {
      const r = 4 - k;
      for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) set(cx + dx, base + 10 + k, cz + dz, GLASS);
    }
    set(cx, base + 14, cz, LANTERN);
    for (let y = 2; y <= 4; y++) set(cx, base + y, cz, WOOD);
    set(cx, base + 5, cz, LANTERN);
    addShadow(cx + 0.5, cz + 0.5, base, 9, 0.45);
  }

  for (let i = 3; i < ISLES.length; i++) {
    const isle = ISLES[i];
    const ox = isle.cx;
    const oz = isle.cz;
    if (isle.mark === 'lighthouse') lighthouse(ox + 6, oz - 3);
    else if (isle.mark === 'mills') { millTower(ox - 6, oz + 2); millTower(ox + 5, oz - 6); cottage(ox + 2, oz + 8); }
    else if (isle.mark === 'village') { cottage(ox - 5, oz - 4); cottage(ox + 5, oz - 3); cottage(ox - 3, oz + 6); cottage(ox + 6, oz + 6); shrine(ox, oz, false); }
    else if (isle.mark === 'ruin') shrine(ox, oz, true);
    else if (isle.mark === 'shrine') shrine(ox + Math.round(isle.r * 0.7), oz, false);
    else if (isle.mark === 'temple') greatTemple(ox, oz);
  }

  // Wind-folk: the islanders who stayed. Two on the home cay, three in the weavers' village, one on
  // every other isle, each on open turf or sand; four of them fly a kite on the wind.
  props.folk = [];
  props.kites = [];
  for (let i = 0; i < ISLES.length; i++) {
    const isle = ISLES[i];
    const count = i === 0 ? 2 : isle.mark === 'village' ? 3 : 1;
    const flies = i === 0 || i === 2 || isle.mark === 'village' || isle.biome === 'atoll';
    let placed = 0;
    for (let k = 0; k < 32 && placed < count; k++) {
      const a = k * 2.4 + i;
      const r = isle.r * (0.36 + (k % 3) * 0.08);
      const x = Math.round(isle.cx + Math.cos(a) * r);
      const z = Math.round(isle.cz + Math.sin(a) * r);
      const h = landAt(x, z);
      if (h < 0) continue;
      const top = get(x, h, z);
      if (top !== GRASS && top !== SAND) continue;
      if (x >= PAD_X0 - 1 && x <= PAD_X1 + 1 && z >= PAD_Z0 - 1 && z <= PAD_Z1 + 1) continue;
      props.folk.push({ x: x + 0.5, y: h + 1, z: z + 0.5, ph: k * 1.7 + i, isle: i, keeper: placed === 0 });
      if (flies && placed === 0) props.kites.push({ x: x + 0.5, y: h + 2.3, z: z + 0.5, ph: i * 1.3 });
      placed += 1;
    }
  }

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
