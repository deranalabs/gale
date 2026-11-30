// Everything three.js: the chunk meshes of the voxel world, the baked low-poly light, sky and
// fog, the sea, drifting seeds, wind streak lines, storm particles and the windmill rotors.
// Lighting is baked into vertex colours (no per-pixel lights), so the frame stays cheap.
import * as THREE from '../vendor/three.min.js';
import { WORLD_X, WORLD_Y, WORLD_Z, SEA_LEVEL, BLOCK, WATER } from './world.js';
import { PALETTE, UI, DERIVED, linear, mix, rgb } from './palette.js';
import { KEEPERS } from './quests.js';

const CHUNK = 16;
const CHUNKS_X = Math.ceil(WORLD_X / CHUNK);
const CHUNKS_Z = Math.ceil(WORLD_Z / CHUNK);

// 4 corners per face, counter-clockwise seen from outside. c[0]=(0,0), c[1]=(1,0),
// c[2]=(1,1), c[3]=(0,1) in the face's own two axes.
const FACES = [
  { n: [1, 0, 0], c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] },
  { n: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
  { n: [0, 1, 0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
  { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
  { n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
  { n: [0, 0, -1], c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
];

for (const face of FACES) {
  face.u = [face.c[1][0] - face.c[0][0], face.c[1][1] - face.c[0][1], face.c[1][2] - face.c[0][2]];
  face.v = [face.c[3][0] - face.c[0][0], face.c[3][1] - face.c[0][1], face.c[3][2] - face.c[0][2]];
}

// A low late sun over the sea, west-south-west of the isles.
const SUN = (() => {
  const v = new THREE.Vector3(-0.62, 0.3, 0.5).normalize();
  return { x: v.x, y: v.y, z: v.z };
})();

// One lighting curve for every block face: warm on top and sun-facing sides, cool blue on the
// faces turned away, and a dark underside that keeps the islands from floating.
function faceLight(n) {
  const dot = n[0] * SUN.x + n[1] * SUN.y + n[2] * SUN.z;
  const warm = Math.max(0, dot);
  const cool = Math.max(0, -dot);
  const up = Math.max(0, n[1]);
  const lum = 0.68 + warm * 0.48 + up * 0.12;
  return [
    lum * (1 + warm * 0.18 - cool * 0.16),
    lum * (1 + warm * 0.03 - cool * 0.03),
    lum * (1 - warm * 0.22 + cool * 0.24),
  ];
}

function hash3(x, y, z, s = 0) {
  let h = Math.imul(x * 31 + y * 17 + s * 7, 374761393) + Math.imul(z * 97 + y * 13, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function voxelTint(x, y, z) {
  return 0.9 + hash3(x, y, z) * 0.17;
}

function heightTint(y) {
  // Slightly cooler, brighter blocks high up; damp, darker blocks at the waterline.
  return 0.95 + (y / WORLD_Y) * 0.1;
}

const GRID = [0, 0.5, 1];
const CELL_U = [0, 1, 1, 0];
const CELL_V = [0, 0, 1, 1];
const AO_FACTOR = [0.42, 0.63, 0.83, 1];

function bilinear(a, b, c, d, u, v) {
  const top = a + (b - a) * u;
  const bot = d + (c - d) * u;
  return top + (bot - top) * v;
}


// Pixel detail atlas: one 16x16 tile per block look, multiplied over the baked vertex colour.
// Every tile is bevelled (lit top-left rim, shaded bottom-right rim) so blocks read as chunky
// crafted pieces, and carries its own material: split cobble, long grained boards, cut ripples.
const TILE = 16;
export const TILES = ['plain', 'grassTop', 'grassSide', 'planks', 'stone', 'sand', 'weave', 'glass', 'mill', 'lamp'];
export function tileHash(x, y, k) {
  let h = (x * 374761393 + y * 668265263 + k * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
// Five fixed seeds per tile split a face into rock cells; returns [cell id, distance to its border].
function cellOf(x, y, k) {
  let best = 1e9;
  let next = 1e9;
  let id = 0;
  for (let i = 0; i < 5; i++) {
    const sx = tileHash(i, 1, k) * 16;
    const sy = tileHash(i, 2, k) * 16;
    let dx = Math.abs(x + 0.5 - sx);
    let dy = Math.abs(y + 0.5 - sy);
    dx = Math.min(dx, 16 - dx);
    dy = Math.min(dy, 16 - dy);
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < best) { next = best; best = d; id = i; } else if (d < next) next = d;
  }
  return [id, next - best];
}
export function tilePixel(kind, x, y, r) {
  // rim: 1 on the lit top-left edge, -1 on the shaded bottom-right edge (y counts up from the bottom)
  const rim = x === 0 || y === 15 ? 1 : x === 15 || y === 0 ? -1 : 0;
  let v = 0.86 + r * 0.06;
  let tint = [1, 1, 1];
  if (kind === 'grassTop') {
    v = r < 0.14 ? 0.7 : r > 0.86 ? 1 : 0.82 + r * 0.1;
    if (r > 0.86) tint = [1.06, 1.04, 0.72];
    else if (r < 0.14) tint = [0.92, 1, 1.05];
  } else if (kind === 'grassSide') {
    const fringe = 11 - Math.floor(tileHash(x, 0, 7) * 4);
    if (y >= fringe) v = r < 0.25 ? 0.78 : 0.9 + r * 0.08;
    else { v = 0.62 + r * 0.14 - (y === fringe - 1 ? 0.1 : 0); tint = [1.12, 0.78, 0.52]; }
    if (r < 0.06 && y < fringe - 2) v = 0.88;
  } else if (kind === 'planks') {
    const board = y >> 2;
    const joint = (board * 7 + 3) % 16;
    const grain = Math.sin((x + board * 5) * 0.9 + tileHash(board, 3, 9) * 6) * 0.05;
    v = y % 4 === 0 ? 0.6 : board % 2 === 0 && x === joint ? 0.72 : 0.84 + grain + r * 0.05 + (y % 4 === 3 ? 0.06 : 0);
    tint = [1.04, 1, 0.94];
  } else if (kind === 'stone') {
    const [id, gap] = cellOf(x, y, 31);
    v = gap < 1.1 ? 0.56 : 0.78 + tileHash(id, 4, 31) * 0.16 + r * 0.05 + (gap < 2.2 ? 0.05 : 0);
    tint = id % 2 ? [1, 1, 1.04] : [1.03, 1, 0.97];
  } else if (kind === 'sand') {
    const wave = Math.sin((x * 0.7 + y * 1.3) + tileHash(0, y >> 3, 5) * 2);
    v = (wave > 0.75 ? 0.8 : 0.92) + r * 0.06 - (r < 0.06 ? 0.12 : 0);
    tint = [1.03, 1, 0.94];
  } else if (kind === 'weave') {
    const over = ((x >> 2) + (y >> 2)) % 2 === 0;
    const t = over ? y % 4 : x % 4;
    v = [0.62, 0.86, 0.96, 0.8][t] + r * 0.04;
  } else if (kind === 'glass') {
    const frame = x <= 1 || y <= 1 || x >= 14 || y >= 14;
    v = frame ? (x === 0 || y === 15 ? 1 : 0.7) : (x - y === 3 || x - y === 5 || x - y === -8 ? 1 : 0.88);
  } else if (kind === 'mill') {
    const frame = x <= 1 || y <= 1 || x >= 14 || y >= 14;
    const rivet = (x === 3 || x === 12) && (y === 3 || y === 12);
    v = rivet ? 0.66 : frame ? 0.8 : x === 7 || x === 8 ? 0.84 : 0.94 + r * 0.04;
  } else if (kind === 'lamp') {
    const iron = x <= 1 || y <= 1 || x >= 14 || y >= 14 || x === 7 || x === 8 || y === 7 || y === 8;
    v = iron ? 0.34 : 0.92 + r * 0.08;
    tint = iron ? [0.9, 0.8, 0.8] : [1, 1, 0.9];
  }
  if (rim === 1) v = Math.min(1, v + 0.12);
  if (rim === -1) v *= 0.72;
  return tint.map((t) => Math.max(0, Math.min(1, v * t)));
}
function makeAtlas() {
  const c = document.createElement('canvas');
  c.width = TILE * TILES.length;
  c.height = TILE;
  const g = c.getContext('2d');
  const img = g.createImageData(c.width, c.height);
  for (let t = 0; t < TILES.length; t++) {
    for (let y = 0; y < TILE; y++) {
      for (let x = 0; x < TILE; x++) {
        const px = tilePixel(TILES[t], x, y, tileHash(x, y, t + 1));
        // canvas rows run top-down; flip so v=1 (top of a side face) is the grass fringe
        const o = ((TILE - 1 - y) * c.width + t * TILE + x) * 4;
        img.data[o] = Math.round(px[0] * 255);
        img.data[o + 1] = Math.round(px[1] * 255);
        img.data[o + 2] = Math.round(px[2] * 255);
        img.data[o + 3] = 255;
      }
    }
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  return tex;
}
export function tileFor(def, face) {
  const up = face.n[1] === 1;
  const down = face.n[1] === -1;
  switch (def.name) {
    case 'Moss turf': return up ? 1 : down ? 5 : 2;
    case 'Driftwood': return 3;
    case 'Slate': case 'Abyss stone': return 4;
    case 'Shoal sand': return 5;
    case 'Breakweave': return 6;
    case 'Skyglass': return 7;
    case 'Windmill': return 8;
    case 'Ember lamp': return 9;
    default: return 0;
  }
}

function facePoint(face, u, v) {
  const a = face.c[0];
  const b = face.c[1];
  const c = face.c[2];
  const d = face.c[3];
  return [
    a[0] * (1 - u) * (1 - v) + b[0] * u * (1 - v) + c[0] * u * v + d[0] * (1 - u) * v,
    a[1] * (1 - u) * (1 - v) + b[1] * u * (1 - v) + c[1] * u * v + d[1] * (1 - u) * v,
    a[2] * (1 - u) * (1 - v) + b[2] * u * (1 - v) + c[2] * u * v + d[2] * (1 - u) * v,
  ];
}

export function createRender(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.08, 320);
  camera.rotation.order = 'YXZ';

  const skyColor = new THREE.Color(PALETTE.horizon);
  scene.background = skyColor;
  const fog = new THREE.Fog(PALETTE.horizon, 92, 310);
  scene.fog = fog;

  const opaqueMat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: true, map: makeAtlas() });
  opaqueMat.color.setScalar(1.18);

  // Held block: the selected hotbar block in the lower right of the view, textured from the same
  // atlas, bobbing while you walk and swinging when you break or place.
  scene.add(camera);
  const handGeo = new THREE.BoxGeometry(1, 1, 1);
  const handUV = handGeo.attributes.uv.array.slice();
  const handMat = new THREE.MeshBasicMaterial({ vertexColors: true, map: opaqueMat.map, depthTest: false, fog: false });
  handMat.color.setScalar(1.18);
  const hand = new THREE.Mesh(handGeo, handMat);
  hand.renderOrder = 10;
  hand.scale.setScalar(0.16);
  hand.visible = false;
  camera.add(hand);
  // The arm behind it: a sailcloth-red sleeve with a cream cuff and a bare hand at the block.
  const armCells = [];
  for (let z = -8; z < 0; z++) {
    for (let x = 0; x < 2; x++) {
      for (let y = 0; y < 2; y++) armCells.push([x, y, z, z < -6 ? PALETTE.sand : z === -6 ? PALETTE.millCream : PALETTE.sailRed]);
    }
  }
  const arm = voxelGroup(armCells);
  arm.geometry.translate(-1, -1, 4);
  arm.material.depthTest = false;
  arm.material.fog = false;
  arm.renderOrder = 9;
  arm.scale.setScalar(0.06);
  arm.visible = false;
  camera.add(arm);
  const HAND_FACES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  const HAND_SHADE = [0.8, 0.62, 1, 0.5, 0.9, 0.7];
  let handId = -1;
  let handSwing = 0;
  let handBob = 0;
  let handLast = null;
  function dressHand(def) {
    const uv = handGeo.attributes.uv;
    const base = linear(def.color);
    const col = [];
    for (let f = 0; f < 6; f++) {
      const tile = tileFor(def, { n: HAND_FACES[f] });
      const shade = def.glow ? 1.25 : HAND_SHADE[f];
      for (let k = 0; k < 4; k++) {
        const i = f * 4 + k;
        uv.setXY(i, (tile + handUV[i * 2]) / TILES.length, handUV[i * 2 + 1]);
        col.push(base[0] * shade, base[1] * shade, base[2] * shade);
      }
    }
    uv.needsUpdate = true;
    handGeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  }
  function handTick(dt) {
    if (!hand.visible) return;
    const p = camera.position;
    const moved = handLast ? Math.hypot(p.x - handLast.x, p.z - handLast.z) : 0;
    handLast = { x: p.x, z: p.z };
    handBob += Math.min(moved, 0.3) * 9;
    handSwing = Math.max(0, handSwing - dt * 3.6);
    const s = Math.sin(handSwing * Math.PI);
    hand.position.set(0.42 - s * 0.16 + Math.sin(handBob) * 0.016, -0.37 - s * 0.08 + Math.abs(Math.cos(handBob)) * 0.02, -1 - s * 0.08);
    hand.rotation.set(0.22 - s * 0.95, -0.68 + s * 0.55, 0.05 + s * 0.25);
    arm.position.set(hand.position.x + 0.03, hand.position.y - 0.13, hand.position.z + 0.22);
    arm.rotation.set(0.2 - s * 0.6, 0.12 + s * 0.4, 0);
  }
  const waterTime = { value: 0 };
  const waterMat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: true });
  waterMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = waterTime;
    shader.vertexShader = 'uniform float uTime;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       transformed.y += sin(transformed.x * 0.30 + uTime * 0.8) * 0.055
                      + sin(transformed.z * 0.23 + uTime * 1.15) * 0.045;`,
    );
  };
  waterMat.customProgramCacheKey = () => 'gale-water-v1';

  // ---- gradient sky, low sun -------------------------------------------------
  const skyUniforms = {
    uTop: { value: new THREE.Vector3(...rgb(PALETTE.zenith)) },
    uBottom: { value: new THREE.Vector3(...rgb(PALETTE.horizon)) },
    uSun: { value: new THREE.Vector3(SUN.x, SUN.y, SUN.z) },
    uSunColor: { value: new THREE.Vector3(...rgb(mix(PALETTE.millCream, PALETTE.lamp, 0.35))) },
    uStorm: { value: new THREE.Vector3(...rgb(0x262b4f)) },
    uSplitDir: { value: new THREE.Vector3(1, 0, 0) },
    uSplit: { value: 0 },
  };
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: skyUniforms,
    vertexShader: `varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `varying vec3 vDir;
      uniform vec3 uTop; uniform vec3 uBottom; uniform vec3 uSun; uniform vec3 uSunColor;
      uniform vec3 uStorm; uniform vec3 uSplitDir; uniform float uSplit;
      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y * 1.18 + 0.035, 0.0, 1.0);
        vec3 col = mix(uBottom, uTop, pow(h, 0.62));
        float s = max(dot(d, uSun), 0.0);
        col += uSunColor * pow(s, 10.0) * 0.14;
        col = mix(col, uSunColor, smoothstep(0.9972, 0.9991, s));
        col += uBottom * pow(1.0 - h, 6.0) * 0.18;
        float w = uSplit * smoothstep(-0.05, 0.55, dot(d, uSplitDir));
        col = mix(col, mix(uStorm * 1.35, uStorm * 0.7, pow(h, 0.5)), w);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(290, 24, 16), skyMat);
  skyDome.frustumCulled = false;
  skyDome.renderOrder = -10;
  scene.add(skyDome);

  // Open sea out to the fog, so the archipelago never reads as a board with edges.
  const outerSea = new THREE.Mesh(
    new THREE.PlaneGeometry(1400, 1400),
    new THREE.MeshBasicMaterial({ color: mix(PALETTE.seaShallow, PALETTE.seaDeep, 0.88), fog: true }),
  );
  outerSea.rotation.x = -Math.PI / 2;
  outerSea.position.set(WORLD_X / 2, SEA_LEVEL + 0.8, WORLD_Z / 2);
  outerSea.renderOrder = -5;
  scene.add(outerSea);

  // ---- voxel clouds that drift with the live wind ----------------------------
  const CLOUD_BOXES = 96;
  const clouds = [];
  const cloudMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshBasicMaterial({ fog: true }),
    CLOUD_BOXES,
  );
  cloudMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  cloudMesh.frustumCulled = false;
  scene.add(cloudMesh);
  for (let c = 0; c < 16; c++) {
    const cx = Math.random() * WORLD_X;
    const cz = Math.random() * WORLD_Z;
    const cy = 48 + Math.random() * 16;
    const n = 3 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n && clouds.length < CLOUD_BOXES; i++) {
      clouds.push({
        x: cx + (Math.random() - 0.5) * 11,
        y: cy + (Math.random() - 0.5) * 1.6,
        z: cz + (Math.random() - 0.5) * 7,
        sx: 2.4 + Math.random() * 3.4,
        sy: 0.9 + Math.random() * 0.9,
        sz: 2 + Math.random() * 2.4,
        drift: 0.65 + Math.random() * 0.6,
        tone: 0.9 + Math.random() * 0.16,
      });
    }
  }
  cloudMesh.count = clouds.length;
  const cloudColor = new THREE.Color();
  const tempColor = new THREE.Color();
  let cloudStorm = false;
  function paintClouds() {
    for (let i = 0; i < clouds.length; i++) {
      const base = cloudStorm
        ? mix(DERIVED.cloudStorm, PALETTE.stormHorizon, 0.34)
        : mix(DERIVED.cloud, PALETTE.horizon, 0.16);
      const hex = mix(base, cloudStorm ? PALETTE.stormZenith : PALETTE.foam, (1 - clouds[i].tone) * 0.5);
      tempColor.setHex(hex);
      cloudColor.copy(tempColor).multiplyScalar(clouds[i].tone);
      cloudMesh.setColorAt(i, cloudColor);
    }
    if (cloudMesh.instanceColor) cloudMesh.instanceColor.needsUpdate = true;
  }
  paintClouds();
  const worldGroup = new THREE.Group();
  scene.add(worldGroup);

  let world = null;
  const chunkMeshes = new Map();
  const dirty = new Set();

  // ---- seed sprites ----
  const SEED_CAP = 160;
  const seedGeo = new THREE.OctahedronGeometry(0.5, 0);
  const seedMesh = new THREE.InstancedMesh(seedGeo, new THREE.MeshBasicMaterial({ color: PALETTE.millCream, fog: true }), SEED_CAP);
  seedMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  seedMesh.frustumCulled = false;
  scene.add(seedMesh);

  const haloGeo = new THREE.SphereGeometry(0.95, 8, 6);
  const haloMesh = new THREE.InstancedMesh(
    haloGeo,
    new THREE.MeshBasicMaterial({ color: PALETTE.lamp, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false }),
    SEED_CAP,
  );
  haloMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  haloMesh.frustumCulled = false;
  scene.add(haloMesh);

  const dummy = new THREE.Object3D();

  // ---- wind streaks ----------------------------------------------------------
  // Long thin lines laid along the wind, not square points: sparse and short in calm air,
  // dense and long in a storm. One draw call; only the live count is drawn.
  const STREAKS = 440;
  const streakPos = new Float32Array(STREAKS * 2 * 3);
  const streakCol = new Float32Array(STREAKS * 2 * 3);
  const streakData = [];
  const streakHead = linear(PALETTE.foam);
  const streakTail = linear(mix(PALETTE.foam, PALETTE.horizon, 0.72));
  for (let i = 0; i < STREAKS; i++) {
    streakData.push({
      x: Math.random() * WORLD_X,
      y: 9 + Math.random() * 32,
      z: Math.random() * WORLD_Z,
      len: 2.5 + Math.random() * 7,
      ph: Math.random() * Math.PI * 2,
    });
  }
  const streakGeo = new THREE.BufferGeometry();
  streakGeo.setAttribute('position', new THREE.BufferAttribute(streakPos, 3));
  streakGeo.setAttribute('color', new THREE.BufferAttribute(streakCol, 3));
  streakGeo.setDrawRange(0, 0);
  const streakMat = new THREE.LineBasicMaterial({
    vertexColors: true, transparent: true, opacity: 0.32,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: true,
  });
  const streaks = new THREE.LineSegments(streakGeo, streakMat);
  streaks.frustumCulled = false;
  scene.add(streaks);

  // ---- particle bursts ----
  const BURST_CAP = 700;
  const burstPos = new Float32Array(BURST_CAP * 3);
  const burstCol = new Float32Array(BURST_CAP * 3);
  const burstVel = new Float32Array(BURST_CAP * 3);
  const burstLife = new Float32Array(BURST_CAP);
  const burstKind = new Uint8Array(BURST_CAP);
  let burstCursor = 0;
  const burstGeo = new THREE.BufferGeometry();
  burstGeo.setAttribute('position', new THREE.BufferAttribute(burstPos, 3));
  burstGeo.setAttribute('color', new THREE.BufferAttribute(burstCol, 3));
  const burstPoints = new THREE.Points(
    burstGeo,
    new THREE.PointsMaterial({ size: 0.34, vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false }),
  );
  burstPoints.frustumCulled = false;
  scene.add(burstPoints);

  // ---- short expanding ring for place / break feedback -----------------------
  const pops = [];
  const popGeo = new THREE.RingGeometry(0.52, 0.72, 12);
  for (let i = 0; i < 10; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: PALETTE.foam, transparent: true, opacity: 0, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const mesh = new THREE.Mesh(popGeo, mat);
    mesh.visible = false;
    scene.add(mesh);
    pops.push({ mesh, life: 0, max: 0.3 });
  }
  let popCursor = 0;

  // ---- selection outline ----
  const selGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004));
  const selection = new THREE.LineSegments(selGeo, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }));
  selection.visible = false;
  scene.add(selection);
  const placeGhost = new THREE.Mesh(
    new THREE.BoxGeometry(0.98, 0.98, 0.98),
    new THREE.MeshBasicMaterial({ color: PALETTE.accent, transparent: true, opacity: 0.22, depthWrite: false }),
  );
  placeGhost.visible = false;
  scene.add(placeGhost);

  // ---- a living fantasy sky and sea: floating isles, gull flocks, sailboats ----
  // Floating isles: small voxel rocks held up by the wind, each with turf, a hanging slate root
  // and a lamp or a banner, meshed with the same face light as the world.
  const lifeGroup = new THREE.Group();
  scene.add(lifeGroup);
  function voxelGroup(cells) {
    const key = (x, y, z) => `${x},${y},${z}`;
    const filled = new Map(cells.map((c) => [key(c[0], c[1], c[2]), c[3]]));
    const pos = [];
    const col = [];
    const ind = [];
    for (const [x, y, z, hex] of cells) {
      const base = linear(hex);
      for (const face of FACES) {
        if (filled.has(key(x + face.n[0], y + face.n[1], z + face.n[2]))) continue;
        const l = faceLight(face.n);
        const t = 0.92 + hash3(x, y, z, 5) * 0.14;
        const start = pos.length / 3;
        for (const c of face.c) {
          pos.push(x + c[0], y + c[1], z + c[2]);
          col.push(base[0] * l[0] * t, base[1] * l[1] * t, base[2] * l[2] * t);
        }
        ind.push(start, start + 1, start + 2, start, start + 2, start + 3);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(ind);
    return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, fog: true }));
  }
  const FLOATERS = [
    [90, 38, 80, 4.5], [150, 41, 110, 5.5], [84, 36, 182, 4], [206, 43, 90, 4.5],
    [120, 44, 160, 3.5], [36, 40, 118, 4], [160, 38, 30, 3.5],
  ];
  const floaters = FLOATERS.map(([fx, fy, fz, r], i) => {
    const cells = [];
    for (let y = 0; y >= -5; y--) {
      const rr = r * (1 + y * 0.2);
      for (let x = -6; x <= 6; x++) {
        for (let z = -6; z <= 6; z++) {
          const d = Math.hypot(x, z) + hash3(x, i, z, 9) * 1.1;
          if (d > rr) continue;
          cells.push([x, y, z, y === 0 ? PALETTE.moss : y > -2 ? PALETTE.sand : DERIVED.stone]);
        }
      }
    }
    if (i % 2 === 0) {
      cells.push([0, 1, 0, PALETTE.driftwood], [0, 2, 0, PALETTE.lamp]);
    } else {
      for (let y = 1; y <= 3; y++) cells.push([1, y, -1, DERIVED.woodDark]);
      cells.push([0, 4, -1, DERIVED.leaf], [1, 4, -1, DERIVED.leaf], [2, 4, -1, DERIVED.leaf], [1, 4, 0, DERIVED.leaf], [1, 4, -2, DERIVED.leaf], [1, 5, -1, DERIVED.leaf]);
    }
    const m = voxelGroup(cells);
    m.position.set(fx, fy, fz);
    lifeGroup.add(m);
    return { m, y: fy, ph: i * 1.7 };
  });

  // Gulls: white chevrons wheeling over the landmarks, wings beating.
  const gullGeo = new THREE.BufferGeometry();
  gullGeo.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0, 0.25, -0.9, 0.18, -0.15, 0, 0, -0.15,
    0, 0, 0.25, 0, 0, -0.15, 0.9, 0.18, -0.15,
  ], 3));
  const GULLS = 36;
  const gulls = new THREE.InstancedMesh(gullGeo, new THREE.MeshBasicMaterial({ color: PALETTE.foam, fog: true, side: THREE.DoubleSide }), GULLS);
  gulls.frustumCulled = false;
  lifeGroup.add(gulls);
  const FLOCKS = [[30, 31, 30], [122, 40, 34], [104, 112, 32], [140, 186, 38], [71, 30, 34], [172, 64, 40]];
  const gullData = Array.from({ length: GULLS }, (_, i) => ({
    f: FLOCKS[i % FLOCKS.length], r: 7 + (i * 3.7) % 9, sp: 0.25 + ((i * 0.37) % 0.3), ph: i * 2.4, h: (i * 1.3) % 5,
  }));
  const gullObj = new THREE.Object3D();

  // Sailboats: driftwood hulls with cream or red sails, tacking between the isles.
  const boats = [];
  const hullGeo = new THREE.BoxGeometry(1.1, 0.5, 2.6);
  const mastGeo = new THREE.BoxGeometry(0.1, 2.6, 0.1);
  const sailGeoB = new THREE.PlaneGeometry(1.5, 2.0);
  const hullMat = new THREE.MeshBasicMaterial({ color: DERIVED.woodDark, fog: true });
  const sailMats = [
    new THREE.MeshBasicMaterial({ color: PALETTE.millCream, fog: true, side: THREE.DoubleSide }),
    new THREE.MeshBasicMaterial({ color: PALETTE.sailRed, fog: true, side: THREE.DoubleSide }),
  ];
  const ROUTES = [[96, 60, 10], [140, 92, 12], [80, 112, 8], [150, 140, 10], [100, 182, 9], [205, 110, 14], [40, 210, 12]];
  for (let i = 0; i < ROUTES.length; i++) {
    const g = new THREE.Group();
    const hull = new THREE.Mesh(hullGeo, hullMat);
    g.add(hull);
    const mast = new THREE.Mesh(mastGeo, hullMat);
    mast.position.y = 1.5;
    g.add(mast);
    const sail = new THREE.Mesh(sailGeoB, sailMats[i % 2]);
    sail.position.set(0, 1.7, 0.2);
    sail.rotation.y = Math.PI / 2;
    g.add(sail);
    g.scale.setScalar(1.4);
    lifeGroup.add(g);
    boats.push({ g, sail, route: ROUTES[i], ph: i * 0.9 });
  }

  // The Tidewyrm: a sea serpent of teal voxels whose humps roll through the open water
  // between the isles, red fins on its spine and lamp-bright eyes.
  const WYRM_BODY = mix(PALETTE.seaDeep, PALETTE.accent, 0.38);
  const WYRM_BELLY = mix(PALETTE.accent, PALETTE.foam, 0.35);
  function wyrmSegment(head) {
    const cells = [];
    const len = head ? 4 : 2;
    for (let z = 0; z < len; z++) {
      for (let x = -1; x <= 1; x++) {
        for (let y = -1; y <= 1; y++) cells.push([x, y, z, y === -1 ? WYRM_BELLY : WYRM_BODY]);
      }
    }
    if (head) {
      cells.push([-1, 0, 4, WYRM_BODY], [0, 0, 4, WYRM_BODY], [1, 0, 4, WYRM_BODY], [0, -1, 4, WYRM_BELLY]);
      cells.push([-2, 1, 2, PALETTE.lamp], [2, 1, 2, PALETTE.lamp]);
      cells.push([-1, 2, 0, PALETTE.sailRed], [1, 2, 0, PALETTE.sailRed], [-1, 3, -0, PALETTE.sailRed], [1, 3, 0, PALETTE.sailRed]);
    } else {
      cells.push([0, 2, 0, PALETTE.sailRed], [0, 3, 0, PALETTE.sailRed]);
    }
    const m = voxelGroup(cells);
    m.geometry.translate(0, 0, -len / 2);
    lifeGroup.add(m);
    return m;
  }
  const WYRM = { cx: 100, cz: 182, r: 10 };
  const wyrm = [wyrmSegment(true)];
  for (let k = 0; k < 9; k++) wyrm.push(wyrmSegment(false));
  function wyrmTick(t) {
    for (let k = 0; k < wyrm.length; k++) {
      const a = t * 0.11 - k * 0.2;
      const rise = Math.max(0, Math.sin(t * 0.7 - k * 0.75));
      wyrm[k].position.set(WYRM.cx + Math.cos(a) * WYRM.r, SEA_LEVEL - 0.8 + rise * 2.6, WYRM.cz + Math.sin(a) * WYRM.r);
      wyrm[k].rotation.set(-Math.cos(t * 0.7 - k * 0.75) * 0.35 * Math.sign(rise || 1), -a, 0);
    }
  }

  function lifeTick(t) {
    wyrmTick(t);
    for (const f of floaters) {
      f.m.position.y = f.y + Math.sin(t * 0.35 + f.ph) * 0.6;
      f.m.rotation.y = Math.sin(t * 0.05 + f.ph) * 0.2;
    }
    for (let i = 0; i < GULLS; i++) {
      const g = gullData[i];
      const a = t * g.sp + g.ph;
      gullObj.position.set(g.f[0] + Math.cos(a) * g.r, g.f[2] + g.h + Math.sin(t * 0.7 + i) * 0.6, g.f[1] + Math.sin(a) * g.r);
      gullObj.rotation.set(0, -a, 0);
      const flap = 0.55 + Math.abs(Math.sin(t * 6 + i)) * 0.6;
      gullObj.scale.set(1, flap, 1);
      gullObj.updateMatrix();
      gulls.setMatrixAt(i, gullObj.matrix);
    }
    gulls.instanceMatrix.needsUpdate = true;
    for (const b of boats) {
      const [rx, rz, rr] = b.route;
      const a = t * 0.02 + b.ph;
      b.g.position.set(rx + Math.cos(a) * rr, SEA_LEVEL + 1.05 + Math.sin(t * 1.3 + b.ph) * 0.08, rz + Math.sin(a) * rr);
      b.g.rotation.y = -a;
      b.g.rotation.z = Math.sin(t * 0.9 + b.ph) * 0.05;
      b.sail.rotation.y = Math.PI / 2 + Math.sin(windAngle) * 0.4;
    }
  }


  // ---- windmill rotors ----
  const rotorGroup = new THREE.Group();
  scene.add(rotorGroup);
  const rotors = [];
  const rotorMat = new THREE.MeshBasicMaterial({ color: PALETTE.millCream, fog: true });
  const rotorMat2 = new THREE.MeshBasicMaterial({ color: PALETTE.sailRed, fog: true });
  const rotorWood = new THREE.MeshBasicMaterial({ color: DERIVED.woodDark, fog: true });
  const sparGeo = new THREE.BoxGeometry(0.16, 3.0, 0.16);
  const sailGeo = new THREE.BoxGeometry(0.62, 2.2, 0.05);
  const railGeo = new THREE.BoxGeometry(0.08, 2.3, 0.1);
  const barGeo = new THREE.BoxGeometry(0.78, 0.07, 0.1);
  const hubGeo = new THREE.SphereGeometry(0.3, 8, 6);
  function makeRotor() {
    const g = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      // A dark driftwood lattice with a sailcloth panel on one side, like a real tower mill.
      const arm = new THREE.Group();
      arm.rotation.z = (i * Math.PI) / 2;
      const spar = new THREE.Mesh(sparGeo, rotorWood);
      spar.position.y = 1.5;
      arm.add(spar);
      const sail = new THREE.Mesh(sailGeo, i % 2 ? rotorMat2 : rotorMat);
      sail.position.set(0.42, 1.75, 0.03);
      arm.add(sail);
      const rail = new THREE.Mesh(railGeo, rotorWood);
      rail.position.set(0.76, 1.75, 0.06);
      arm.add(rail);
      for (let b = 0; b < 4; b++) {
        const bar = new THREE.Mesh(barGeo, rotorWood);
        bar.position.set(0.38, 0.8 + b * 0.66, 0.07);
        arm.add(bar);
      }
      g.add(arm);
    }
    const hub = new THREE.Mesh(hubGeo, rotorMat2);
    g.add(hub);
    g.scale.setScalar(1.35);
    return g;
  }

  // ---- code-made glow -------------------------------------------------------
  // One radial sprite texture, drawn on a canvas, shared by lamps, charged mills and seeds.
  const glowTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.22, 'rgba(255,255,255,0.72)');
    grd.addColorStop(0.55, 'rgba(255,255,255,0.2)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  })();

  const lampSprites = [];
  const millSprites = [];
  function ensureSprites(pool, n, hex) {
    while (pool.length < n) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({
        map: glowTex, color: hex, transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
      }));
      s.visible = false;
      scene.add(s);
      pool.push(s);
    }
  }

  // ---- props that lean with the wind: grass tufts, flags and grove trees ------
  const grassMesh = new THREE.InstancedMesh(
    new THREE.ConeGeometry(0.2, 0.86, 4, 1, true),
    new THREE.MeshBasicMaterial({ color: DERIVED.leaf, fog: true, side: THREE.DoubleSide }),
    320,
  );
  grassMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  grassMesh.frustumCulled = false;
  grassMesh.count = 0;
  scene.add(grassMesh);
  let grassList = [];
  const grassColor = new THREE.Color();

  const flagGroup = new THREE.Group();
  scene.add(flagGroup);
  const flags = [];
  const treeGroup = new THREE.Group();
  scene.add(treeGroup);
  const trees = [];

  // Rocks and crates: static low-poly clutter, one draw call each.
  const rocksMesh = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(0.72, 0),
    new THREE.MeshBasicMaterial({ color: DERIVED.stone, fog: true }),
    90,
  );
  rocksMesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
  rocksMesh.frustumCulled = false;
  rocksMesh.count = 0;
  scene.add(rocksMesh);
  const cratesMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.8, 0.8, 0.8),
    new THREE.MeshBasicMaterial({ color: PALETTE.driftwood, fog: true }),
    24,
  );
  cratesMesh.frustumCulled = false;
  cratesMesh.count = 0;
  scene.add(cratesMesh);

  // The grove's great sail: a code-built cloth that billows with the wind.
  const sailGroup = new THREE.Group();
  scene.add(sailGroup);
  let groveSail = null;
  let sailMeta = null;
  const sailMat = new THREE.MeshBasicMaterial({
    color: mix(PALETTE.millCream, PALETTE.sailRed, 0.5), fog: true, side: THREE.DoubleSide,
  });

  function buildSail(s) {
    if (groveSail) {
      sailGroup.remove(groveSail);
      groveSail.geometry.dispose();
      groveSail = null;
    }
    sailMeta = s ?? null;
    if (!s) return;
    const geo = new THREE.PlaneGeometry(s.w, s.h, 8, 4);
    const attr = geo.attributes.position;
    for (let i = 0; i < attr.count; i++) {
      const y = attr.getY(i);
      const top = (y + s.h / 2) / s.h;
      attr.setX(i, attr.getX(i) * (0.12 + 0.88 * Math.pow(top, 0.7)));
      attr.setY(i, y - s.h / 2);
      attr.setZ(i, 0);
    }
    geo.computeVertexNormals();
    groveSail = new THREE.Mesh(geo, sailMat);
    sailGroup.add(groveSail);
    sailGroup.position.set(s.x, s.y, s.z);
  }

  function buildRocks(list) {
    rocksMesh.count = Math.min(list?.length ?? 0, 90);
    for (let i = 0; i < rocksMesh.count; i++) {
      const r = list[i];
      dummy.position.set(r.x, r.y + r.s * 0.28, r.z);
      dummy.rotation.set(0.2, r.rot, 0.1);
      dummy.scale.set(r.s, r.s * 0.72, r.s);
      dummy.updateMatrix();
      rocksMesh.setMatrixAt(i, dummy.matrix);
    }
    rocksMesh.instanceMatrix.needsUpdate = true;
  }

  function buildCrates(list) {
    cratesMesh.count = Math.min(list?.length ?? 0, 24);
    for (let i = 0; i < cratesMesh.count; i++) {
      const c = list[i];
      dummy.position.set(c.x, c.y + c.s * 0.4, c.z);
      dummy.rotation.set(0, (i * 0.7) % 1.5, 0);
      dummy.scale.set(c.s, c.s, c.s);
      dummy.updateMatrix();
      cratesMesh.setMatrixAt(i, dummy.matrix);
    }
    cratesMesh.instanceMatrix.needsUpdate = true;
  }
  const propBox = new THREE.BoxGeometry(1, 1, 1);
  const poleMat = new THREE.MeshBasicMaterial({ color: PALETTE.driftwood, fog: true });
  const clothMat = new THREE.MeshBasicMaterial({ color: PALETTE.sailRed, fog: true, side: THREE.DoubleSide });
  const trunkMat = new THREE.MeshBasicMaterial({ color: DERIVED.woodDark, fog: true });
  const leafMat = new THREE.MeshBasicMaterial({ color: DERIVED.leaf, fog: true });
  const leafMat2 = new THREE.MeshBasicMaterial({ color: DERIVED.leafDark, fog: true });

  // ---- wind-folk: the islanders who stayed ----
  // Blocky figures in mill-cream tunics and sailcloth cloaks. They breathe, turn to watch you, wave
  // when you come close, and their long red scarves always stream downwind.
  const folkGroup = new THREE.Group();
  scene.add(folkGroup);
  const folk = [];
  const folkModel = (() => {
    const C = PALETTE;
    const body = [];
    for (let x = -2; x < 2; x++) {
      for (let z = -1; z < 1; z++) {
        for (let y = 0; y < 4; y++) body.push([x, y, z, y === 0 ? C.driftwood : C.slate]);
        for (let y = 4; y < 9; y++) body.push([x, y, z, y === 4 ? C.driftwood : C.millCream]);
      }
      for (let y = 3; y < 9; y++) body.push([x, y, -2, C.sailRed]);
    }
    for (let y = 4; y < 9; y++) body.push([-3, y, 0, y === 4 ? C.sand : C.sailRed]);
    const head = [];
    for (let x = -2; x < 2; x++) {
      for (let y = 0; y < 4; y++) {
        for (let z = -2; z < 2; z++) {
          let c = C.sand;
          if (y === 3 || z === -2) c = C.driftwood;
          if (z === 1 && y === 1 && (x === -1 || x === 0)) c = C.stormZenith;
          head.push([x, y, z, c]);
        }
      }
    }
    const armR = [];
    for (let y = -5; y < 0; y++) armR.push([0, y, 0, y === -5 ? C.sand : C.sailRed]);
    const scarf = [];
    for (let z = -7; z < 0; z++) scarf.push([-1, 0, z, C.sailRed], [0, 0, z, z === -7 ? C.lamp : C.sailRed]);
    return { body: voxelGroup(body), head: voxelGroup(head), arm: voxelGroup(armR), scarf: voxelGroup(scarf) };
  })();

  // Keepers wear their own hair colour and carry a gold ! above the head while their quest is open.
  const keeperHeads = new Map();
  function keeperHead(isle) {
    const hair = PALETTE[KEEPERS[isle]?.hair] ?? PALETTE.driftwood;
    if (keeperHeads.has(hair)) return keeperHeads.get(hair);
    const cells = [];
    for (let x = -2; x < 2; x++) {
      for (let y = 0; y < 4; y++) {
        for (let z = -2; z < 2; z++) {
          let c = PALETTE.sand;
          if (y === 3 || z === -2 || (y === 2 && (x === -2 || x === 1))) c = hair;
          if (z === 1 && y === 1 && (x === -1 || x === 0)) c = PALETTE.stormZenith;
          cells.push([x, y, z, c]);
        }
      }
    }
    const m = voxelGroup(cells);
    keeperHeads.set(hair, m);
    return m;
  }
  const questMark = voxelGroup([[0, 0, 0, PALETTE.lamp], [0, 2, 0, PALETTE.lamp], [0, 3, 0, PALETTE.lamp], [0, 4, 0, PALETTE.lamp], [0, 5, 0, PALETTE.lamp]]);
  questMark.geometry.translate(-0.5, 0, -0.5);

  function buildFolk(list) {
    for (const f of folk) folkGroup.remove(f.g);
    folk.length = 0;
    for (const p of list ?? []) {
      const g = new THREE.Group();
      g.position.set(p.x, p.y, p.z);
      g.scale.setScalar(0.14);
      const body = folkModel.body.clone();
      const head = (p.keeper ? keeperHead(p.isle) : folkModel.head).clone();
      head.position.y = 9;
      const arm = folkModel.arm.clone();
      arm.position.set(2, 8.8, 0);
      const scarf = folkModel.scarf.clone();
      scarf.position.set(0, 8.5, -1);
      scarf.rotation.order = 'YXZ';
      g.add(body, head, arm, scarf);
      let mark = null;
      if (p.keeper) {
        mark = questMark.clone();
        mark.scale.setScalar(1.6);
        g.add(mark);
      }
      folkGroup.add(g);
      folk.push({ g, body, head, arm, scarf, mark, isle: p.isle, x: p.x, z: p.z, ph: p.ph, yaw: p.ph, home: p.ph, wave: 0 });
    }
  }

  function folkTick(t, p) {
    for (const f of folk) {
      const dx = p ? p.x - f.x : 0;
      const dz = p ? p.z - f.z : 0;
      const d = Math.hypot(dx, dz);
      const want = d < 16 ? Math.atan2(dx, dz) : f.home + Math.sin(t * 0.2 + f.ph) * 0.6;
      const turn = Math.atan2(Math.sin(want - f.yaw), Math.cos(want - f.yaw));
      f.yaw += turn * 0.06;
      f.g.rotation.y = f.yaw;
      const breath = Math.sin(t * 1.6 + f.ph) * 0.15;
      f.body.position.y = breath;
      f.head.position.y = 9 + breath;
      f.head.rotation.x = Math.sin(t * 0.7 + f.ph) * 0.08;
      f.wave += ((d < 9 ? 1 : 0) - f.wave) * 0.08;
      f.arm.position.y = 8.8 + breath;
      f.arm.rotation.z = f.wave * (2.5 + Math.sin(t * 9 + f.ph) * 0.35);
      f.scarf.position.y = 8.5 + breath;
      f.scarf.rotation.y = windAngle + Math.PI - f.yaw;
      f.scarf.rotation.x = -0.3 + Math.sin(t * 7 + f.ph) * 0.14;
      if (f.mark) {
        f.mark.position.y = 15 + Math.sin(t * 2.2 + f.ph) * 0.8;
        f.mark.rotation.y = t * 1.8 - f.yaw;
      }
    }
  }

  // ---- kites: red and cream diamonds the wind-folk fly, always downwind of the hand that holds them
  const kiteGeo = new THREE.BufferGeometry();
  {
    const c = [0, 0, 0];
    const top = [0, 1, 0];
    const right = [0.7, 0.15, 0];
    const bottom = [0, -1.2, 0];
    const left = [-0.7, 0.15, 0];
    const red = linear(PALETTE.sailRed);
    const cream = linear(PALETTE.millCream);
    const tris = [[c, top, right, red], [c, right, bottom, cream], [c, bottom, left, red], [c, left, top, cream]];
    const pos = [];
    const col = [];
    for (const [a, b, d, k] of tris) {
      pos.push(...a, ...b, ...d);
      col.push(...k, ...k, ...k);
    }
    kiteGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    kiteGeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  }
  const kiteMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: true });
  const stringMat = new THREE.LineBasicMaterial({ color: PALETTE.foam, transparent: true, opacity: 0.55, fog: true });
  const kites = [];
  const kiteTip = new THREE.Vector3();

  function buildKites(list) {
    for (const k of kites) folkGroup.remove(k.kite, k.line, k.tail);
    kites.length = 0;
    for (const p of list ?? []) {
      const kite = new THREE.Mesh(kiteGeo, kiteMat);
      kite.scale.setScalar(1.3);
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), stringMat);
      const tail = new THREE.Line(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 5 }, () => new THREE.Vector3())), stringMat);
      line.frustumCulled = false;
      tail.frustumCulled = false;
      folkGroup.add(kite, line, tail);
      kites.push({ kite, line, tail, x: p.x, y: p.y, z: p.z, ph: p.ph });
    }
  }

  function kiteTick(t) {
    const dx = Math.sin(windAngle);
    const dz = Math.cos(windAngle);
    for (const k of kites) {
      const sway = Math.sin(t * 0.8 + k.ph) * 1.4;
      const kx = k.x + dx * 9 + dz * sway;
      const ky = k.y + 9 + Math.cos(t * 1.1 + k.ph) * 0.7;
      const kz = k.z + dz * 9 - dx * sway;
      k.kite.position.set(kx, ky, kz);
      k.kite.lookAt(k.x, k.y, k.z);
      k.kite.rotateZ(Math.sin(t * 1.3 + k.ph) * 0.25);
      const lp = k.line.geometry.attributes.position;
      lp.setXYZ(0, k.x, k.y, k.z);
      lp.setXYZ(1, kx, ky, kz);
      lp.needsUpdate = true;
      k.kite.updateMatrixWorld();
      k.kite.localToWorld(kiteTip.set(0, -1.2, 0));
      const tp = k.tail.geometry.attributes.position;
      for (let i = 0; i < 5; i++) {
        const w = Math.sin(t * 5 + i + k.ph) * 0.25 * i;
        tp.setXYZ(i, kiteTip.x + dx * i * 0.6 + dz * w, kiteTip.y - i * 0.35, kiteTip.z + dz * i * 0.6 - dx * w);
      }
      tp.needsUpdate = true;
    }
  }

  function buildFlags(list) {
    for (const f of flags) {
      flagGroup.remove(f.root);
      f.cloth.geometry.dispose();
    }
    flags.length = 0;
    for (const p of list ?? []) {
      const root = new THREE.Group();
      root.position.set(p.x, p.y, p.z);
      const pole = new THREE.Mesh(propBox, poleMat);
      pole.scale.set(0.09, 4.2, 0.09);
      pole.position.y = 2.1;
      root.add(pole);
      const geo = new THREE.PlaneGeometry(1.7, 0.85, 6, 1);
      const cloth = new THREE.Mesh(geo, clothMat);
      cloth.position.set(0.92, 3.55, 0);
      root.add(cloth);
      flagGroup.add(root);
      flags.push({ root, cloth, phase: Math.random() * 6.28 });
    }
  }

  function buildTrees(list) {
    for (const t of trees) treeGroup.remove(t.root);
    trees.length = 0;
    for (const p of list ?? []) {
      const root = new THREE.Group();
      root.position.set(p.x, p.y, p.z);
      const s = p.s ?? 1;
      const trunk = new THREE.Mesh(propBox, trunkMat);
      trunk.scale.set(0.46 * s, 2.5 * s, 0.46 * s);
      trunk.position.y = 1.25 * s;
      root.add(trunk);
      const crown = [
        [0, 2.9 * s, 0, 1.9],
        [0.85 * s, 2.5 * s, 0.15 * s, 1.35],
        [-0.7 * s, 2.4 * s, -0.3 * s, 1.2],
        [0.1 * s, 3.4 * s, 0.1 * s, 1.25],
      ];
      crown.forEach(([cx, cy, cz, cs], i) => {
        const leaf = new THREE.Mesh(propBox, i % 2 === 0 ? leafMat : leafMat2);
        leaf.scale.set(cs * s, cs * 0.62 * s, cs * s);
        leaf.position.set(cx, cy, cz);
        root.add(leaf);
      });
      treeGroup.add(root);
      trees.push({ root, phase: Math.random() * 6.28, bend: p.bend ?? 0, scale: s });
    }
  }

  // ---- danger: pulsing outlines on blocks the storm is about to take ---------
  const RISK_MAX = 80;
  const riskMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1.04, 1.04, 1.04),
    new THREE.MeshBasicMaterial({
      color: UI.warn, wireframe: true, transparent: true, opacity: 0.5,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }),
    RISK_MAX,
  );
  riskMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  riskMesh.frustumCulled = false;
  riskMesh.count = 0;
  scene.add(riskMesh);
  let riskList = [];

  const playerMark = new THREE.Mesh(
    new THREE.BoxGeometry(0.86, 1.9, 0.86),
    new THREE.MeshBasicMaterial({ color: UI.warn, wireframe: true, transparent: true, opacity: 0.7, depthWrite: false }),
  );
  playerMark.visible = false;
  scene.add(playerMark);

  // ---- breakweave cover: a clear tinted 5x5 footprint on the ground ----------
  const coverFill = new THREE.Mesh(
    new THREE.BufferGeometry(),
    new THREE.MeshBasicMaterial({ color: PALETTE.accent, transparent: true, opacity: 0.14, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  const coverEdge = new THREE.Mesh(
    new THREE.BufferGeometry(),
    new THREE.MeshBasicMaterial({ color: PALETTE.accent, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  coverFill.frustumCulled = false;
  coverEdge.frustumCulled = false;
  scene.add(coverFill);
  scene.add(coverEdge);
  let coverSig = '';

  function quadGeometry(quads) {
    const p = [];
    const idx = [];
    for (const q of quads) {
      const s = p.length / 3;
      p.push(...q);
      idx.push(s, s + 1, s + 2, s, s + 2, s + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setIndex(idx);
    return g;
  }

  // ---- tailwind: a visible lane of light toward the next isle ----------------
  const laneUniforms = { uTime: { value: 0 }, uColor: { value: new THREE.Vector3(...rgb(PALETTE.accent)) } };
  const laneMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: laneUniforms,
    vertexShader: `varying float vV;
      void main() { vV = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying float vV; uniform float uTime; uniform vec3 uColor;
      void main() {
        float edge = smoothstep(0.0, 0.08, vV) * smoothstep(1.0, 0.92, vV);
        float stripe = fract(vV * 22.0 - uTime * 0.55);
        float dash = smoothstep(0.18, 0.42, stripe) * smoothstep(0.82, 0.58, stripe);
        float a = (0.12 + dash * 0.4) * edge;
        gl_FragColor = vec4(uColor, a);
      }`,
  });
  const lane = new THREE.Mesh(new THREE.BufferGeometry(), laneMat);
  lane.frustumCulled = false;
  lane.visible = false;
  scene.add(lane);
  let laneKey = '';
  let laneBuiltAt = -10;
  let lastPlayer = null;
  let playerMarkState = null;
  const windAxis = new THREE.Vector3();
  const yAxis = new THREE.Vector3(0, 1, 0);
  const qYaw = new THREE.Quaternion();
  const qTilt = new THREE.Quaternion();

  let windAngle = 0;
  let windStrength = 0.3;
  let elapsed = 0;

  function opaqueAt(x, y, z) {
    if (!world) return false;
    const id = world.get(x, y, z);
    if (!id) return false;
    const def = BLOCK[id];
    return !!(def && def.solid && !def.water);
  }

  // Corner ambient occlusion from the three voxels around that corner of the face.
  function cornerAO(x, y, z, face, cu, cv) {
    const bx = x + face.n[0];
    const by = y + face.n[1];
    const bz = z + face.n[2];
    const ux = face.u[0] * cu;
    const uy = face.u[1] * cu;
    const uz = face.u[2] * cu;
    const vx = face.v[0] * cv;
    const vy = face.v[1] * cv;
    const vz = face.v[2] * cv;
    const s1 = cu ? opaqueAt(bx + ux, by + uy, bz + uz) : false;
    const s2 = cv ? opaqueAt(bx + vx, by + vy, bz + vz) : false;
    const sc = cu && cv ? opaqueAt(bx + ux + vx, by + uy + vy, bz + uz + vz) : false;
    if (s1 && s2) return 0;
    return 3 - (s1 ? 1 : 0) - (s2 ? 1 : 0) - (sc ? 1 : 0);
  }

  // A soft baked contact shadow on terrain tops under the silhouette of a structure.
  function contactShadow(x, y, z) {
    const anchors = world.props?.shadows;
    if (!anchors || anchors.length === 0) return 1;
    const surfaceY = y + 1;
    let shade = 1;
    for (let i = 0; i < anchors.length; i++) {
      const a = anchors[i];
      if (Math.abs(surfaceY - a.y) > 2.4) continue;
      const dx = x + 0.5 - a.x;
      const dz = z + 0.5 - a.z;
      const d = Math.sqrt(dx * dx + dz * dz);
      if (d >= a.r) continue;
      const t = 1 - d / a.r;
      shade *= 1 - a.strength * Math.pow(t, 1.6);
    }
    return shade;
  }

  function buildChunk(cx, cz) {
    const key = `${cx},${cz}`;
    const old = chunkMeshes.get(key);
    if (old) {
      old.opaque.geometry.dispose();
      old.water.geometry.dispose();
      worldGroup.remove(old.opaque);
      worldGroup.remove(old.water);
      chunkMeshes.delete(key);
    }
    if (!world) return;
    const pos = [];
    const col = [];
    const uvs = [];
    const ind = [];
    const wpos = [];
    const wcol = [];
    const wind = [];
    const x0 = cx * CHUNK;
    const z0 = cz * CHUNK;
    const x1 = Math.min(x0 + CHUNK, WORLD_X);
    const z1 = Math.min(z0 + CHUNK, WORLD_Z);

    for (let y = 0; y < WORLD_Y; y++) {
      for (let z = z0; z < z1; z++) {
        for (let x = x0; x < x1; x++) {
          const id = world.get(x, y, z);
          if (id === 0) continue;
          const def = BLOCK[id];
          if (!def) continue;
          const isWater = def.water === true;
          const base = isWater ? wpos : pos;
          const cols = isWater ? wcol : col;
          const indices = isWater ? wind : ind;
          const tint = def.glow ? 1 : voxelTint(x, y, z) * heightTint(y);
          const baseCol = linear(def.color);
          // Sea colour comes from the depth of the seabed under this column.
          let waterHex = PALETTE.seaShallow;
          if (isWater) {
            const bed = world.heightAt(x, z);
            const depth = Math.max(0, SEA_LEVEL - (bed < 0 ? SEA_LEVEL - 7 : bed));
            let deep = Math.min(1, Math.pow(depth / 8, 0.8));
            const edge = Math.min(x, z, WORLD_X - 1 - x, WORLD_Z - 1 - z);
            if (edge < 10) deep = deep + (0.88 - deep) * (1 - edge / 10);
            waterHex = mix(PALETTE.seaShallow, PALETTE.seaDeep, deep);
          }
          for (let f = 0; f < FACES.length; f++) {
            const face = FACES[f];
            const nx = x + face.n[0];
            const ny = y + face.n[1];
            const nz = z + face.n[2];
            const nb = world.get(nx, ny, nz);
            if (isWater ? nb === WATER : (nb !== 0 && BLOCK[nb]?.solid && BLOCK[nb].water !== true)) continue;

            // A bright foam band hugs every shore, thinning out one block from the sand.
            let waterCol = linear(waterHex);
            if (isWater && face.n[1] === 1) {
              let foam = 0;
              const solidAt = (ax, ay, az) => {
                const bid = world.get(ax, ay, az);
                return bid !== 0 && BLOCK[bid]?.solid === true && BLOCK[bid].water !== true;
              };
              if (solidAt(x + 1, y, z) || solidAt(x - 1, y, z) || solidAt(x, y, z + 1) || solidAt(x, y, z - 1)) {
                foam = 1;
              } else if (
                solidAt(x + 2, y, z) || solidAt(x - 2, y, z) ||
                solidAt(x, y, z + 2) || solidAt(x, y, z - 2) ||
                solidAt(x + 1, y, z + 1) || solidAt(x - 1, y, z - 1) ||
                solidAt(x + 1, y, z - 1) || solidAt(x - 1, y, z + 1)
              ) {
                foam = 0.38;
              }
              if (foam > 0) waterCol = linear(mix(waterHex, PALETTE.foam, foam * 0.85));
            }

            const light = def.glow ? [1.35, 1.3, 1.2] : faceLight(face.n);
            const ao = [0, 0, 0, 0];
            if (!isWater && !def.glow) {
              ao[0] = AO_FACTOR[cornerAO(x, y, z, face, 0, 0)];
              ao[1] = AO_FACTOR[cornerAO(x, y, z, face, 1, 0)];
              ao[2] = AO_FACTOR[cornerAO(x, y, z, face, 1, 1)];
              ao[3] = AO_FACTOR[cornerAO(x, y, z, face, 0, 1)];
            } else {
              ao[0] = ao[1] = ao[2] = ao[3] = 1;
            }
            const shadow = !isWater && face.n[1] === 1 && def.terrain ? contactShadow(x, y, z) : 1;

            for (let ci = 0; ci < 2; ci++) {
              for (let cj = 0; cj < 2; cj++) {
                const start = base.length / 3;
                for (let vi = 0; vi < 4; vi++) {
                  const u = GRID[ci + CELL_U[vi]];
                  const v = GRID[cj + CELL_V[vi]];
                  const p = facePoint(face, u, v);
                  const aoF = bilinear(ao[0], ao[1], ao[2], ao[3], u, v);
                  const edge = u === 0 || u === 1 || v === 0 || v === 1 ? 0.88 : 1;
                  const grain = def.glow ? 1 : 1 + (hash3(x + u * 5, y + v * 3, z, 11) - 0.5) * 0.09;
                  const shade = tint * edge * grain * shadow * aoF;
                  base.push(x + p[0], y + p[1], z + p[2]);
                  if (!isWater) uvs.push((tileFor(def, face) + u) / TILES.length, v);
                  if (isWater) {
                    cols.push(waterCol[0], waterCol[1], waterCol[2]);
                  } else {
                    cols.push(
                      baseCol[0] * light[0] * shade,
                      baseCol[1] * light[1] * shade,
                      baseCol[2] * light[2] * shade,
                    );
                  }
                }
                indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
              }
            }
          }
        }
      }
    }

    const opaqueGeo = new THREE.BufferGeometry();
    opaqueGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    opaqueGeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    opaqueGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    opaqueGeo.setIndex(ind);
    opaqueGeo.computeBoundingSphere();
    const opaque = new THREE.Mesh(opaqueGeo, opaqueMat);
    opaque.frustumCulled = true;

    const waterGeo = new THREE.BufferGeometry();
    waterGeo.setAttribute('position', new THREE.Float32BufferAttribute(wpos, 3));
    waterGeo.setAttribute('color', new THREE.Float32BufferAttribute(wcol, 3));
    waterGeo.setIndex(wind);
    waterGeo.computeBoundingSphere();
    const water = new THREE.Mesh(waterGeo, waterMat);
    water.renderOrder = 2;

    worldGroup.add(opaque);
    worldGroup.add(water);
    chunkMeshes.set(key, { opaque, water });
  }

  function markDirty(x, z) {
    const cx = Math.floor(x / CHUNK);
    const cz = Math.floor(z / CHUNK);
    dirty.add(`${cx},${cz}`);
  }

  function flushDirty(limit = 2) {
    let n = 0;
    for (const key of dirty) {
      const [cx, cz] = key.split(',').map(Number);
      buildChunk(cx, cz);
      dirty.delete(key);
      if (++n >= limit) break;
    }
  }

  return {
    renderer,
    scene,
    camera,
    get world() { return world; },
    setWorld(w) {
      world = w;
      buildFlags(w.props?.flags);
      buildTrees(w.props?.trees);
      buildSail(w.props?.sail);
      buildRocks(w.props?.rocks);
      buildCrates(w.props?.crates);
      buildFolk(w.props?.folk);
      buildKites(w.props?.kites);
      grassList = (w.props?.grass ?? []).slice(0, 320);
      grassMesh.count = grassList.length;
      for (let i = 0; i < grassList.length; i++) {
        grassColor.setHex(mix(DERIVED.leaf, PALETTE.moss, (i % 7) / 9));
        grassMesh.setColorAt(i, grassColor);
      }
      if (grassMesh.instanceColor) grassMesh.instanceColor.needsUpdate = true;
      coverSig = '';
      laneKey = '';
      lane.visible = false;
      for (let cz = 0; cz < CHUNKS_Z; cz++) {
        for (let cx = 0; cx < CHUNKS_X; cx++) dirty.add(`${cx},${cz}`);
      }
    },
    markDirty,
    markAllDirty() {
      for (let cz = 0; cz < CHUNKS_Z; cz++) for (let cx = 0; cx < CHUNKS_X; cx++) dirty.add(`${cx},${cz}`);
    },
    flushDirty,
    get pendingChunks() { return dirty.size; },
    rebuildNow() {
      for (const key of [...dirty]) {
        const [cx, cz] = key.split(',').map(Number);
        buildChunk(cx, cz);
        dirty.delete(key);
      }
    },

    setAtmosphere({ sky, horizon, fogColor, fogNear, fogFar, storm = false }) {
      const top = sky ?? PALETTE.zenith;
      const bottom = horizon ?? fogColor ?? PALETTE.horizon;
      skyColor.set(bottom);
      scene.background = skyColor;
      skyUniforms.uTop.value.set(...rgb(top));
      skyUniforms.uBottom.value.set(...rgb(bottom));
      fog.color.set(fogColor ?? bottom);
      fog.near = fogNear;
      fog.far = fogFar;
      // The same cold storm grade reaches the sea and the clouds.
      waterMat.color.setHex(storm ? mix(PALETTE.foam, PALETTE.stormHorizon, 0.34) : PALETTE.foam);
      if (cloudStorm !== storm) {
        cloudStorm = storm;
        paintClouds();
      }
    },

    setSkySplit(x, z, amount) {
      skyUniforms.uSplitDir.value.set(x, 0, z).normalize();
      skyUniforms.uSplit.value = amount;
    },

    setWind(angle, strength) {
      windAngle = angle;
      windStrength = strength;
    },

    syncSeeds(list) {
      for (let i = 0; i < SEED_CAP; i++) {
        const s = list[i];
        if (!s) {
          dummy.position.set(0, -50, 0);
          dummy.scale.setScalar(0.001);
          dummy.updateMatrix();
          seedMesh.setMatrixAt(i, dummy.matrix);
          haloMesh.setMatrixAt(i, dummy.matrix);
          continue;
        }
        const bob = Math.sin(s.phase) * 0.14;
        dummy.position.set(s.x, s.y + bob, s.z);
        dummy.rotation.set(s.phase * 0.6, s.phase, 0);
        dummy.scale.setScalar(s.golden ? 1.35 : 1);
        dummy.updateMatrix();
        seedMesh.setMatrixAt(i, dummy.matrix);
        haloMesh.setMatrixAt(i, dummy.matrix);
      }
      seedMesh.instanceMatrix.needsUpdate = true;
      haloMesh.instanceMatrix.needsUpdate = true;
      haloMesh.material.opacity = 0.2 + windStrength * 0.1;
    },

    setSelection(hit, placeAt) {
      if (hit) {
        selection.visible = true;
        selection.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
      } else {
        selection.visible = false;
      }
      if (placeAt) {
        placeGhost.visible = true;
        placeGhost.position.set(placeAt.x + 0.5, placeAt.y + 0.5, placeAt.z + 0.5);
      } else {
        placeGhost.visible = false;
      }
    },

    syncWindmills(mills, charge = 0) {
      while (rotors.length < mills.length) {
        const r = makeRotor();
        rotorGroup.add(r);
        rotors.push(r);
      }
      ensureSprites(millSprites, mills.length, PALETTE.lamp);
      for (let i = 0; i < rotors.length; i++) {
        const r = rotors[i];
        const m = mills[i];
        if (!m) {
          r.visible = false;
          if (millSprites[i]) millSprites[i].visible = false;
          continue;
        }
        r.visible = true;
        r.position.set(m.x + 0.5, m.y + 1.75, m.z + 0.5);
        r.rotation.y = windAngle;
        const glow = millSprites[i];
        if (glow) {
          const lit = charge > 0.12;
          glow.visible = lit;
          if (lit) {
            glow.position.set(m.x + 0.5, m.y + 1.75, m.z + 0.5);
            const pulse = 1 + Math.sin(elapsed * 2.4 + i) * 0.08;
            glow.scale.setScalar((2.4 + charge * 3.6) * pulse);
            glow.material.opacity = 0.06 + charge * 0.34;
            glow.material.color.setHex(charge > 0.62 ? PALETTE.accent : PALETTE.lamp);
          }
        }
      }
    },

    pop(x, y, z, hex) {
      const p = pops[popCursor];
      popCursor = (popCursor + 1) % pops.length;
      p.mesh.position.set(x, y, z);
      p.mesh.material.color.setHex(hex);
      p.mesh.visible = true;
      p.mesh.scale.setScalar(0.6);
      p.life = p.max;
    },

    // Storm debris: a block's colours thrown downwind, not a plain radial burst.
    debris(x, y, z, hex, count = 12) {
      const c = linear(hex);
      for (let i = 0; i < count; i++) {
        const k = burstCursor;
        burstCursor = (burstCursor + 1) % BURST_CAP;
        burstPos[k * 3] = x + (Math.random() - 0.5) * 0.7;
        burstPos[k * 3 + 1] = y + (Math.random() - 0.5) * 0.7;
        burstPos[k * 3 + 2] = z + (Math.random() - 0.5) * 0.7;
        burstVel[k * 3] = (Math.random() - 0.5) * 4;
        burstVel[k * 3 + 1] = Math.random() * 3 + 1;
        burstVel[k * 3 + 2] = (Math.random() - 0.5) * 4;
        burstCol[k * 3] = c[0];
        burstCol[k * 3 + 1] = c[1];
        burstCol[k * 3 + 2] = c[2];
        burstLife[k] = 1.1 + Math.random() * 1.1;
        burstKind[k] = 1;
      }
      burstGeo.attributes.position.needsUpdate = true;
      burstGeo.attributes.color.needsUpdate = true;
    },

    setRisk(list) {
      riskList = list ?? [];
    },

    setPlayerMark(state) {
      playerMarkState = state;
    },

    syncLamps(list) {
      ensureSprites(lampSprites, list ? list.length : 0, PALETTE.lamp);
      for (let i = 0; i < lampSprites.length; i++) {
        const l = list && list[i];
        const s = lampSprites[i];
        if (!l) {
          s.visible = false;
          continue;
        }
        s.visible = true;
        s.position.set(l.x + 0.5, l.y + 0.5, l.z + 0.5);
        s.scale.setScalar(3.2 + Math.sin(elapsed * 2 + i) * 0.25);
        s.material.opacity = 0.32;
      }
    },

    setCover(list) {
      const sig = (list ?? []).map((w) => `${w.x},${w.y},${w.z}`).join('|');
      if (sig === coverSig) return;
      coverSig = sig;
      coverFill.geometry.dispose();
      coverEdge.geometry.dispose();
      const fill = [];
      const edge = [];
      for (const w of list ?? []) {
        const y = w.y + 0.045;
        const x0 = w.x - 2;
        const x1 = w.x + 3;
        const z0 = w.z - 2;
        const z1 = w.z + 3;
        fill.push([x0, y, z0, x0, y, z1, x1, y, z1, x1, y, z0]);
        const t = 0.14;
        edge.push([x0, y + 0.01, z0, x0, y + 0.01, z0 + t, x1, y + 0.01, z0 + t, x1, y + 0.01, z0]);
        edge.push([x0, y + 0.01, z1 - t, x0, y + 0.01, z1, x1, y + 0.01, z1, x1, y + 0.01, z1 - t]);
        edge.push([x0, y + 0.01, z0, x0 + t, y + 0.01, z0, x0 + t, y + 0.01, z1, x0, y + 0.01, z1]);
        edge.push([x1 - t, y + 0.01, z0, x1, y + 0.01, z0, x1, y + 0.01, z1, x1 - t, y + 0.01, z1]);
      }
      coverFill.geometry = quadGeometry(fill);
      coverEdge.geometry = quadGeometry(edge);
      coverFill.visible = fill.length > 0;
      coverEdge.visible = edge.length > 0;
    },

    // A glowing lane of dashes from the player's isle to the next one.
    setLane(target) {
      if (!target) {
        lane.visible = false;
        laneKey = '';
        return;
      }
      const key = `${Math.round(target.x)},${Math.round(target.z)}`;
      if (key === laneKey && elapsed - laneBuiltAt < 1.4) return;
      laneKey = key;
      laneBuiltAt = elapsed;
      const sx = lastPlayer ? lastPlayer.x : target.x - 18;
      const sz = lastPlayer ? lastPlayer.z : target.z - 18;
      const dx = target.x - sx;
      const dz = target.z - sz;
      const len = Math.hypot(dx, dz);
      if (len < 3) {
        lane.visible = false;
        return;
      }
      const px = -dz / len;
      const pz = dx / len;
      const segs = 52;
      const width = 3;
      const positions = [];
      const uvs = [];
      const indices = [];
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const cx = sx + dx * t;
        const cz = sz + dz * t;
        const y = 15.0 + Math.sin(Math.PI * t) * 1.2;
        positions.push(cx + px * width * 0.5, y, cz + pz * width * 0.5);
        positions.push(cx - px * width * 0.5, y, cz - pz * width * 0.5);
        uvs.push(0, t, 1, t);
        if (i < segs) {
          const a = i * 2;
          indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      lane.geometry.dispose();
      lane.geometry = geo;
      lane.visible = true;
    },

    burst(x, y, z, hex, count = 14, spread = 2.4) {
      const c = linear(hex);
      for (let i = 0; i < count; i++) {
        const k = burstCursor;
        burstCursor = (burstCursor + 1) % BURST_CAP;
        burstPos[k * 3] = x + (Math.random() - 0.5) * 0.8;
        burstPos[k * 3 + 1] = y + (Math.random() - 0.5) * 0.8;
        burstPos[k * 3 + 2] = z + (Math.random() - 0.5) * 0.8;
        burstVel[k * 3] = (Math.random() - 0.5) * spread;
        burstVel[k * 3 + 1] = Math.random() * spread * 0.8 + 0.5;
        burstVel[k * 3 + 2] = (Math.random() - 0.5) * spread;
        burstCol[k * 3] = c[0];
        burstCol[k * 3 + 1] = c[1];
        burstCol[k * 3 + 2] = c[2];
        burstLife[k] = 0.5 + Math.random() * 0.5;
        burstKind[k] = 0;
      }
      burstGeo.attributes.position.needsUpdate = true;
      burstGeo.attributes.color.needsUpdate = true;
    },

    update(dt, playerPos) {
      elapsed += dt;
      lifeTick(elapsed);
      folkTick(elapsed, playerPos);
      kiteTick(elapsed);
      waterTime.value = elapsed;
      skyDome.position.copy(camera.position);

      // voxel clouds drift on the live wind and wrap around the isles
      const cwx = Math.sin(windAngle) * (1.1 + windStrength * 7);
      const cwz = Math.cos(windAngle) * (1.1 + windStrength * 7);
      for (let i = 0; i < clouds.length; i++) {
        const c = clouds[i];
        c.x += cwx * c.drift * dt;
        c.z += cwz * c.drift * dt;
        if (c.x > 138) c.x -= 186;
        if (c.x < -48) c.x += 186;
        if (c.z > 138) c.z -= 186;
        if (c.z < -48) c.z += 186;
        dummy.position.set(c.x, c.y + Math.sin(elapsed * 0.4 + i) * 0.2, c.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(c.sx, c.sy, c.sz);
        dummy.updateMatrix();
        cloudMesh.setMatrixAt(i, dummy.matrix);
      }
      cloudMesh.instanceMatrix.needsUpdate = true;

      // particles (kind 1 = debris, which the wind carries downwind)
      for (let k = 0; k < BURST_CAP; k++) {
        if (burstLife[k] <= 0) continue;
        burstLife[k] -= dt;
        if (burstLife[k] <= 0) {
          burstPos[k * 3 + 1] = -100;
          continue;
        }
        if (burstKind[k] === 1) {
          burstVel[k * 3] += Math.sin(windAngle) * 16 * dt;
          burstVel[k * 3 + 2] += Math.cos(windAngle) * 16 * dt;
          burstVel[k * 3 + 1] -= 4.2 * dt;
        } else {
          burstVel[k * 3 + 1] -= 8 * dt;
        }
        burstPos[k * 3] += burstVel[k * 3] * dt;
        burstPos[k * 3 + 1] += burstVel[k * 3 + 1] * dt;
        burstPos[k * 3 + 2] += burstVel[k * 3 + 2] * dt;
      }
      burstGeo.attributes.position.needsUpdate = true;

      // streaks lay along the wind; the visible head count grows with strength
      const dirx = Math.sin(windAngle);
      const dirz = Math.cos(windAngle);
      const flow = 7 + windStrength * 38;
      const visible = Math.max(22, Math.round(58 + windStrength * 372));
      const px = playerPos ? playerPos.x : WORLD_X / 2;
      const pz = playerPos ? playerPos.z : WORLD_Z / 2;
      const half = 52;
      const streakLen = 3 + windStrength * 13;
      for (let i = 0; i < STREAKS; i++) {
        const s = streakData[i];
        const sp = flow * (0.7 + (s.ph % 1) * 0.55);
        s.x += dirx * sp * dt;
        s.z += dirz * sp * dt;
        s.y += Math.sin(elapsed * 2 + s.ph) * dt * 1.4;
        if (s.x - px > half) s.x -= half * 2;
        if (s.x - px < -half) s.x += half * 2;
        if (s.z - pz > half) s.z -= half * 2;
        if (s.z - pz < -half) s.z += half * 2;
        if (s.y > 43) s.y = 9;
        if (s.y < 8) s.y = 43;
        if (i >= visible) continue;
        const len = streakLen * (0.6 + (s.ph / 6.283) * 0.9);
        const ax = i * 6;
        streakPos[ax] = s.x;
        streakPos[ax + 1] = s.y;
        streakPos[ax + 2] = s.z;
        streakPos[ax + 3] = s.x - dirx * len;
        streakPos[ax + 4] = s.y - 0.45;
        streakPos[ax + 5] = s.z - dirz * len;
        streakCol[ax] = streakHead[0];
        streakCol[ax + 1] = streakHead[1];
        streakCol[ax + 2] = streakHead[2];
        streakCol[ax + 3] = streakTail[0] * 0.4;
        streakCol[ax + 4] = streakTail[1] * 0.4;
        streakCol[ax + 5] = streakTail[2] * 0.4;
      }
      streakGeo.setDrawRange(0, visible * 2);
      streakGeo.attributes.position.needsUpdate = true;
      streakGeo.attributes.color.needsUpdate = true;
      streakMat.opacity = 0.18 + windStrength * 0.5;

      // grass, flags and trees all lean the same way the wind is blowing
      windAxis.set(Math.cos(windAngle), 0, -Math.sin(windAngle));
      const sway = Math.sin(elapsed * 2.1);
      for (let i = 0; i < grassList.length; i++) {
        const g = grassList[i];
        const tilt = 0.1 + windStrength * 0.55 + sway * 0.05 * (0.4 + windStrength);
        dummy.position.set(g.x, g.y + 0.41 * g.s, g.z);
        dummy.quaternion.setFromAxisAngle(windAxis, tilt);
        dummy.scale.set(g.s, g.s, g.s);
        dummy.updateMatrix();
        grassMesh.setMatrixAt(i, dummy.matrix);
      }
      if (grassList.length) grassMesh.instanceMatrix.needsUpdate = true;

      qYaw.setFromAxisAngle(yAxis, windAngle - Math.PI / 2);
      for (const f of flags) {
        const tilt = 0.08 + windStrength * 0.28 + Math.sin(elapsed * 1.7 + f.phase) * 0.03;
        qTilt.setFromAxisAngle(windAxis, tilt);
        f.root.quaternion.copy(qTilt).multiply(qYaw);
        const attr = f.cloth.geometry.attributes.position;
        for (let v = 0; v < attr.count; v++) {
          const x = attr.getX(v);
          const t = (x + 0.85) / 1.7;
          attr.setZ(v, Math.sin(t * 6.5 + elapsed * 6 + f.phase) * 0.2 * (0.3 + windStrength) * t);
        }
        attr.needsUpdate = true;
      }

      for (const t of trees) {
        const tilt = t.bend * 0.4 + windStrength * 0.4 + Math.sin(elapsed * 1.5 + t.phase) * 0.04 * (0.4 + windStrength);
        qTilt.setFromAxisAngle(windAxis, tilt);
        t.root.quaternion.copy(qTilt);
      }

      // pulsing risk outlines, the exposed-player marker, pop rings and the lane glow
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 6.5);
      riskMesh.material.opacity = 0.22 + pulse * 0.4;
      riskMesh.count = Math.min(riskList.length, RISK_MAX);
      for (let i = 0; i < riskMesh.count; i++) {
        const b = riskList[i];
        dummy.position.set(b.x + 0.5, b.y + 0.5, b.z + 0.5);
        dummy.quaternion.identity();
        dummy.scale.setScalar(1 + pulse * 0.06);
        dummy.updateMatrix();
        riskMesh.setMatrixAt(i, dummy.matrix);
      }
      riskMesh.instanceMatrix.needsUpdate = true;

      if (playerMarkState && playerMarkState.exposed) {
        playerMark.visible = true;
        playerMark.position.set(playerMarkState.x, playerMarkState.y + 1.0, playerMarkState.z);
        playerMark.scale.setScalar(1 + pulse * 0.06);
        playerMark.material.opacity = 0.45 + pulse * 0.35;
      } else {
        playerMark.visible = false;
      }

      for (const p of pops) {
        if (p.life <= 0) continue;
        p.life -= dt;
        if (p.life <= 0) {
          p.mesh.visible = false;
          continue;
        }
        const k = p.life / p.max;
        p.mesh.scale.setScalar(0.6 + (1 - k) * 2.2);
        p.mesh.material.opacity = k * 0.8;
        p.mesh.quaternion.copy(camera.quaternion);
      }

      laneUniforms.uTime.value = elapsed;
      handTick(dt);
      if (playerPos) lastPlayer = { x: playerPos.x, z: playerPos.z };

      // rotors
      const spin = (0.35 + windStrength * 5.2) * dt;
      for (const r of rotors) {
        if (!r.visible) continue;
        r.children.forEach((arm, i) => {
          if (i < 4) arm.rotation.z += spin * (i % 2 === 0 ? 1 : 0.98);
        });
      }
    },

    resize() {
      const w = window.innerWidth;
      const h = window.innerHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    },

    render() {
      renderer.render(scene, camera);
    },

    setHintOutline() {},

    setQuestMarks(marks) {
      for (const f of folk) if (f.mark) f.mark.visible = !!marks[f.isle];
    },

    setHand(def) {
      hand.visible = !!def;
      arm.visible = !!def;
      if (def && def.id !== handId) {
        handId = def.id;
        dressHand(def);
      }
    },

    swingHand() {
      handSwing = 1;
    },
  };
}
