// THE TWIST: the wind. One live direction and strength for the whole world, three seed lanes
// riding above the sea, and the gust that bends strength around an event's baseline.
//
// Convention: angle is radians, the vector the wind blows TOWARD is (sin(angle), cos(angle)).
// angle 0 blows south->north (+Z), PI/2 blows west->east (+X).

export const Lanes = [
  { name: 'low lane', y: 26, drift: 0.7 },
  { name: 'mid lane', y: 31, drift: 1.0 },
  { name: 'high lane', y: 36, drift: 1.3 },
];

const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const FULL = Math.PI * 2;

export function createWind() {
  const w = {
    angle: Math.PI * 0.5,      // live direction
    strength: 0.28,            // live 0..1
    targetAngle: Math.PI * 0.5,
    targetStrength: 0.28,
    baseAngle: Math.PI * 0.5,
    baseStrength: 0.28,
    gustPhase: Math.random() * 10,
    gust: 0,
    time: 0,
    dead: false,               // THE EYE: no drift at all
    speedMps: 4,
  };

  // Shortest-arc turn toward a target angle.
  function turnToward(current, target, maxStep) {
    let diff = ((target - current + Math.PI * 3) % FULL) - Math.PI;
    if (Math.abs(diff) <= maxStep) return target;
    return current + Math.sign(diff) * maxStep;
  }

  w.setEventWind = function setEventWind(event, instant = false) {
    w.baseAngle = (((event.angleDeg ?? 90) * Math.PI) / 180) % FULL;
    w.baseStrength = event.strength ?? 0.3;
    w.dead = !!event.dead;
    if (instant) {
      w.angle = w.baseAngle;
      w.strength = w.baseStrength;
      w.targetAngle = w.baseAngle;
      w.targetStrength = w.baseStrength;
    }
  };

  w.update = function update(dt, event) {
    w.time += dt;
    const gustAmp = event?.gustAmp ?? 0.07;
    w.gustPhase += dt * (0.55 + (event?.strength ?? 0.3) * 1.5);
    // two sine bands plus a little randomness: a readable, never static gust
    const band =
      Math.sin(w.gustPhase * 1.7) * 0.6 +
      Math.sin(w.gustPhase * 0.43 + 1.2) * 0.4;
    w.gust = band * gustAmp;

    const speed = (dt / 2.4) * (0.4 + (event?.strength ?? 0.3));
    w.angle = turnToward(w.angle, w.baseAngle + Math.sin(w.gustPhase * 0.31) * 0.12, speed * 2.2);
    const wanted = Math.max(0, Math.min(1, w.baseStrength + w.gust));
    w.strength += (wanted - w.strength) * Math.min(1, dt * 1.6);

    w.speedMps = w.dead ? 0 : 2 + w.strength * 26;
    w.targetAngle = w.baseAngle;
    w.targetStrength = w.baseStrength;
  };

  w.vector = function vector() {
    return { x: Math.sin(w.angle), z: Math.cos(w.angle) };
  };

  w.driftSpeed = function driftSpeed(scale = 1) {
    if (w.dead) return 0;
    return (1.6 + w.strength * 11) * scale;
  };

  // Drift seed movement: horizontal ride plus a small lane bob.
  w.applyDrift = function applyDrift(seed, dt, scale = 1) {
    if (w.dead) return;
    const s = w.driftSpeed(scale);
    seed.x += Math.sin(w.angle) * s * dt;
    seed.z += Math.cos(w.angle) * s * dt;
    seed.y += Math.sin(seed.phase + w.time) * 0.35 * dt;
  };

  w.degrees = function degrees() {
    return ((w.angle * 180) / Math.PI + 360) % 360;
  };

  w.dirName = function dirName() {
    const idx = Math.round(w.degrees() / 45) % 8;
    return COMPASS[idx];
  };

  // "TO SW" reads better on the vane than a bare bearing.
  w.bearingLabel = function bearingLabel() {
    return `${w.dirName()} ${Math.round(w.degrees())}deg`;
  };

  w.tierLabel = function tierLabel() {
    if (w.dead || w.strength < 0.06) return 'DEAD AIR';
    if (w.strength < 0.28) return 'LIGHT AIR';
    if (w.strength < 0.5) return 'BREEZE';
    if (w.strength < 0.72) return 'FRESH';
    if (w.strength < 0.88) return 'STRONG';
    return 'HOWLING';
  };

  w.reset = function reset() {
    w.angle = Math.PI * 0.5;
    w.strength = 0.28;
    w.baseAngle = w.angle;
    w.baseStrength = w.strength;
    w.time = 0;
    w.dead = false;
    w.gustPhase = Math.random() * 10;
  };

  return w;
}
