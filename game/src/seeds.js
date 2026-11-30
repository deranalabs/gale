// Wind seeds: they ride the three lanes above the sea, drift with the live wind, and bank when
// the player touches one. In THE EYE the lanes go still and rare seeds hang in place to catch.
import { WORLD_X, WORLD_Y, WORLD_Z, BLOCK } from './world.js';
import { Lanes } from './wind.js';

const CAP = 150;
const KEY = /^(-?\d+),(-?\d+),(-?\d+)$/;

function wrap(v, size) {
  return ((v % size) + size) % size;
}

export function createSeeds(world, wind) {
  const s = {
    list: [],
    caught: 0,
    goldenCaught: 0,
    spawnTimer: 0,
    eyeTimer: 0,
  };

  s.reset = function reset() {
    s.list.length = 0;
    s.caught = 0;
    s.goldenCaught = 0;
    s.spawnTimer = 0;
    s.eyeTimer = 0;
  };

  function laneHeight(index, rand) {
    return Lanes[index].y + rand * 1.6;
  }

  function pushSeed(event, player, rand, goldenChance) {
    if (s.list.length >= CAP) return;
    const lane = rand < 0.6 ? 0 : rand < 0.86 ? 1 : 2;
    const golden = rand < goldenChance;
    // Spawn biased near the player so a lane is a thing you can actually catch.
    const near = rand < 0.65;
    const angle = wind.angle;
    let x;
    let z;
    if (near) {
      const a = rand * Math.PI * 2;
      const r = 16 + rand * 22;
      x = player.x + Math.cos(a) * r;
      z = player.z + Math.sin(a) * r;
    } else {
      x = rand * WORLD_X;
      z = rand * WORLD_Z;
    }
    s.list.push({
      x: wrap(x, WORLD_X),
      y: laneHeight(lane, rand) + 0.9,
      z: wrap(z, WORLD_Z),
      lane,
      phase: rand * Math.PI * 2,
      spin: (rand - 0.5) * 2,
      golden,
    });
  }

  s.update = function update(dt, { event, player, magnet = 0, onCatch }) {
    const dead = !!wind.dead;
    const rate = event?.seedRate ?? 0.6;
    s.spawnTimer += dt;

    // THE EYE: a slow, scarce drizzle of bright seeds that hover where they are born.
    if (event?.eyeSeeds) {
      s.eyeTimer += dt;
      if (s.eyeTimer > 4.2 && s.list.length < CAP - 8) {
        s.eyeTimer = 0;
        const a = Math.random() * Math.PI * 2;
        const r = 7 + Math.random() * 10;
        s.list.push({
          x: wrap(player.x + Math.cos(a) * r, WORLD_X),
          y: Math.max(17, player.y + 1.4 + Math.random() * 3.2),
          z: wrap(player.z + Math.sin(a) * r, WORLD_Z),
          lane: 0,
          phase: Math.random() * Math.PI * 2,
          spin: 0.2,
          golden: Math.random() < 0.4,
        });
      }
    } else if (rate > 0.2) {
      const interval = 1 / rate;
      while (s.spawnTimer >= interval && s.list.length < CAP) {
        s.spawnTimer -= interval;
        // A spawn arrives as a small flock, not one lone seed.
        const flock = 1 + Math.floor(Math.random() * 3);
        for (let i = 0; i < flock; i++) pushSeed(event, player, Math.random(), event?.golden ? 0.1 : 0.035);
      }
    }

    const speed = dead ? 0 : wind.driftSpeed(1);
    const vx = Math.sin(wind.angle) * speed;
    const vz = Math.cos(wind.angle) * speed;
    const reach = 1.15 + magnet + 0.55;
    const py = player.y + 0.9;

    for (let i = s.list.length - 1; i >= 0; i--) {
      const seed = s.list[i];
      if (!dead) {
        seed.x += vx * dt;
        seed.z += vz * dt;
        seed.y += Math.sin(seed.phase + wind.time * 1.4) * 0.22 * dt;
        if (seed.x < -1) seed.x += WORLD_X;
        if (seed.x > WORLD_X) seed.x -= WORLD_X;
        if (seed.z < -1) seed.z += WORLD_Z;
        if (seed.z > WORLD_Z) seed.z -= WORLD_Z;
      }
      seed.phase += dt * (0.9 + Math.abs(seed.spin));

      const dx = seed.x - player.x;
      const dy = seed.y - py;
      const dz = seed.z - player.z;
      if (dx * dx + dy * dy + dz * dz <= reach * reach) {
        s.list.splice(i, 1);
        s.caught += 1;
        if (seed.golden) s.goldenCaught += 1;
        onCatch?.(seed);
      } else if (seed.y > WORLD_Y + 6 || seed.y < 2) {
        s.list.splice(i, 1);
      }
    }

    // A seed that has drifted into a solid block is gone, not stuck shimmering inside stone.
    for (let i = s.list.length - 1; i >= 0; i--) {
      const seed = s.list[i];
      const id = world.get(Math.floor(seed.x), Math.floor(seed.y), Math.floor(seed.z));
      const def = BLOCK[id];
      if (def && def.solid) s.list.splice(i, 1);
    }
  };

  return s;
}

export const SEED_KEY = KEY;
