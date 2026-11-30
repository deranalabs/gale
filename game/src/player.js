// First-person controls: WASD + mouse look, gravity and voxel collision, the hotbar, and the
// block ray that decides what a click breaks and where a right-click places. The player never
// edits the world itself; it calls the hooks main wires up.
import { HOTBAR, BLOCK, WATER, AIR } from './world.js';

const SENSITIVITY = 0.0022;
const REACH = 6.2;

export function createPlayer({ canvas, camera, hooks }) {
  const p = {
    x: 0,
    y: 30,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    pitch: 0,
    eye: 1.62,
    half: 0.3,
    height: 1.72,
    onGround: false,
    inWater: false,
    selected: 0,
    enabled: false,
    locked: false,
    keys: new Set(),
    jumpLatch: false,
    aim: null,
    moved: { x: 0, z: 0 },
    spawn: { x: 0, y: 30, z: 0, yaw: 0, pitch: 0 },
  };

  const held = p.keys;

  function solid(world, x, y, z) {
    if (y < 0) return true;
    return world.isSolid(Math.floor(x), Math.floor(y), Math.floor(z));
  }

  // The player's box against the voxel grid.
  function hits(world, x, y, z) {
    const h = p.half;
    const top = y + p.height;
    const x0 = Math.floor(x - h);
    const x1 = Math.floor(x + h);
    const y0 = Math.floor(y + 0.0001);
    const y1 = Math.floor(top - 0.0001);
    const z0 = Math.floor(z - h);
    const z1 = Math.floor(z + h);
    for (let vy = y0; vy <= y1; vy++) {
      for (let vz = z0; vz <= z1; vz++) {
        for (let vx = x0; vx <= x1; vx++) {
          if (solid(world, vx + 0.5, vy + 0.5, vz + 0.5)) return true;
        }
      }
    }
    return false;
  }

  function moveAxis(world, axis, amount) {
    if (amount === 0) return;
    const steps = Math.max(1, Math.ceil(Math.abs(amount) / 0.2));
    const step = amount / steps;
    for (let i = 0; i < steps; i++) {
      const nx = p.x + (axis === 'x' ? step : 0);
      const ny = p.y + (axis === 'y' ? step : 0);
      const nz = p.z + (axis === 'z' ? step : 0);
      if (hits(world, nx, ny, nz)) {
        if (axis === 'y' && step < 0) {
          p.onGround = true;
        }
        if (axis === 'x') p.vx = 0;
        else if (axis === 'z') p.vz = 0;
        else p.vy = 0;
        return;
      }
      p.x = nx;
      p.y = ny;
      p.z = nz;
    }
  }

  p.spawnAt = function spawnAt(spawn) {
    p.spawn = { ...spawn };
    p.x = spawn.x;
    p.y = spawn.y;
    p.z = spawn.z;
    p.yaw = spawn.yaw ?? 0;
    p.pitch = spawn.pitch ?? 0;
    p.vx = p.vy = p.vz = 0;
    p.onGround = false;
    p.aim = null;
  };

  p.teleport = function teleport(x, y, z) {
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = p.vy = p.vz = 0;
    p.onGround = false;
  };

  p.respawn = function respawn() {
    p.spawnAt(p.spawn);
  };

  p.lookDir = function lookDir() {
    const cp = Math.cos(p.pitch);
    return { x: -Math.sin(p.yaw) * cp, y: Math.sin(p.pitch), z: -Math.cos(p.yaw) * cp };
  };

  // Voxel ray, coarse steps: short, readable, and enough for a 6-block reach.
  p.raycast = function raycast(world) {
    if (!world) return null;
    const dir = p.lookDir();
    let x = p.x;
    let y = p.y + p.eye;
    let z = p.z;
    let px = Math.floor(x);
    let py = Math.floor(y);
    let pz = Math.floor(z);
    let place = { x: px, y: py, z: pz };
    const step = 0.03;
    for (let d = 0; d <= REACH; d += step) {
      x += dir.x * step;
      y += dir.y * step;
      z += dir.z * step;
      const bx = Math.floor(x);
      const by = Math.floor(y);
      const bz = Math.floor(z);
      if (bx === px && by === py && bz === pz) continue;
      const id = world.get(bx, by, bz);
      if (id !== AIR) {
        const def = BLOCK[id];
        if (def && def.solid) {
          return { hit: { x: bx, y: by, z: bz, id }, place, dir };
        }
        place = { x: bx, y: by, z: bz };
      } else {
        place = { x: bx, y: by, z: bz };
      }
      px = bx;
      py = by;
      pz = bz;
    }
    return null;
  };

  p.overlapsVoxel = function overlapsVoxel(x, y, z) {
    return (
      x + 1 > p.x - p.half &&
      x < p.x + p.half &&
      z + 1 > p.z - p.half &&
      z < p.z + p.half &&
      y + 1 > p.y &&
      y < p.y + p.height
    );
  };

  p.selectedBlock = function selectedBlock() {
    return HOTBAR[p.selected];
  };

  p.cycle = function cycle(dir) {
    p.selected = (p.selected + dir + HOTBAR.length) % HOTBAR.length;
    hooks.onSelect?.(p.selected);
  };

  p.syncCamera = function syncCamera() {
    camera.position.set(p.x, p.y + p.eye, p.z);
    camera.rotation.set(p.pitch, p.yaw, 0);
  };

  p.update = function update(dt, ctx) {
    const { world, wind, event, glide, mods } = ctx;

    if (!world) return null;
    p.inWater =
      world.isWater(Math.floor(p.x), Math.floor(p.y + 0.2), Math.floor(p.z)) ||
      world.isWater(Math.floor(p.x), Math.floor(p.y + 1.0), Math.floor(p.z));

    let forward = 0;
    let strafe = 0;
    if (held.has('KeyW') || held.has('ArrowUp')) forward += 1;
    if (held.has('KeyS') || held.has('ArrowDown')) forward -= 1;
    if (held.has('KeyD') || held.has('ArrowRight')) strafe += 1;
    if (held.has('KeyA') || held.has('ArrowLeft')) strafe -= 1;

    const fwdX = -Math.sin(p.yaw);
    const fwdZ = -Math.cos(p.yaw);
    const rightX = Math.cos(p.yaw);
    const rightZ = -Math.sin(p.yaw);
    let wishX = fwdX * forward + rightX * strafe;
    let wishZ = fwdZ * forward + rightZ * strafe;
    const wishLen = Math.hypot(wishX, wishZ);
    if (wishLen > 0) {
      wishX /= wishLen;
      wishZ /= wishLen;
    }

    const sprint = held.has('ShiftLeft') || held.has('ShiftRight');
    const base = (sprint ? 6.4 : 4.5) * (mods?.moveSpeed ?? 1) * (p.inWater ? 0.55 : 1);
    const accel = p.onGround ? 16 : p.inWater ? 8 : 4.5;
    const blend = Math.min(1, accel * dt);
    p.vx += (wishX * base - p.vx) * blend;
    p.vz += (wishZ * base - p.vz) * blend;

    const jumpKey = held.has('Space');
    if (p.inWater) {
      p.vy -= 6 * dt;
      if (jumpKey) p.vy = Math.min(3.2, p.vy + 18 * dt);
      if (p.vy < -2.4) p.vy = -2.4;
      p.jumpLatch = false;
    } else {
      if (jumpKey && p.onGround && !p.jumpLatch) {
        p.vy = 8.3;
        p.jumpLatch = true;
        hooks.onJump?.();
      }
      if (!jumpKey) p.jumpLatch = false;
      p.vy -= 24 * dt;
    }

    const gliding = glide ? glide.update(dt, p, { event, wind, mods, space: jumpKey }) : false;

    p.onGround = false;
    const fromX = p.x;
    const fromZ = p.z;
    moveAxis(world, 'y', p.vy * dt);
    moveAxis(world, 'x', p.vx * dt);
    moveAxis(world, 'z', p.vz * dt);
    p.moved = { x: p.x - fromX, z: p.z - fromZ };

    // Ground friction so a stopped player actually stops.
    if (p.onGround && wishLen === 0) {
      p.vx *= Math.max(0, 1 - 12 * dt);
      p.vz *= Math.max(0, 1 - 12 * dt);
    }

    p.aim = p.raycast(world);
    p.syncCamera();
    return { gliding, moved: p.moved };
  };

  // ---- input -----------------------------------------------------------------

  function canAct() {
    return p.enabled && p.locked;
  }

  function onKeyDown(e) {
    if (!p.enabled) return;
    if (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3' || e.code === 'Digit4' || e.code === 'Digit5' || e.code === 'Digit6') {
      p.selected = Number(e.code.slice(-1)) - 1;
      hooks.onSelect?.(p.selected);
      return;
    }
    if (e.code === 'Space') e.preventDefault();
    held.add(e.code);
  }

  function onKeyUp(e) {
    held.delete(e.code);
  }

  function onMouseMove(e) {
    if (!canAct()) return;
    p.yaw -= e.movementX * SENSITIVITY;
    p.pitch -= e.movementY * SENSITIVITY;
    const limit = Math.PI / 2 - 0.02;
    if (p.pitch > limit) p.pitch = limit;
    if (p.pitch < -limit) p.pitch = -limit;
  }

  function onMouseDown(e) {
    if (!p.enabled) return;
    if (!p.locked) {
      canvas.requestPointerLock?.();
      return;
    }
    if (e.button === 0) {
      if (p.aim?.hit) hooks.onBreak?.(p.aim.hit);
      else hooks.onBreak?.(null);
    } else if (e.button === 2) {
      if (p.aim?.place) hooks.onPlace?.(p.aim.place);
      else hooks.onPlace?.(null);
    }
  }

  function onWheel(e) {
    if (!canAct()) return;
    e.preventDefault();
    p.cycle(e.deltaY > 0 ? 1 : -1);
  }

  function onContext(e) {
    e.preventDefault();
  }

  function onLockChange() {
    p.locked = document.pointerLockElement === canvas;
    if (!p.locked) held.clear();
    hooks.onLock?.(p.locked);
  }

  p.attach = function attach() {
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('mousemove', onMouseMove);
    canvas.addEventListener('mousedown', onMouseDown);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('contextmenu', onContext);
    document.addEventListener('pointerlockchange', onLockChange);
  };

  p.setEnabled = function setEnabled(on) {
    p.enabled = on;
    if (!on) {
      held.clear();
      if (p.locked) document.exitPointerLock?.();
    }
  };

  p.requestLock = function requestLock() {
    canvas.requestPointerLock?.();
  };

  return p;
}
