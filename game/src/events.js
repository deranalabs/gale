// The six named winds, their cycle, their banner copy and the severity ramp that makes
// each full cycle a little meaner than the last.
import { mulberry32 } from './world.js';
import { PALETTE, UI, mix, css } from './palette.js';

export const CYCLE_ORDER = ['zephyr', 'crosswind', 'gale', 'squall', 'eye', 'tailwind'];

export const EVENTS = {
  zephyr: {
    id: 'zephyr',
    name: 'ZEPHYR',
    tag: 'gentle breeze',
    accent: css(UI.good),
    strength: 0.24,
    gustAmp: 0.05,
    baseAngle: 68,
    duration: [62, 80],
    threat: 'Safe window. Nothing erodes, hearts refill slowly.',
    live: 'Safe building window. Roofs optional.',
    sky: {
      sky: PALETTE.zenith,
      horizon: PALETTE.horizon,
      fogColor: PALETTE.horizon,
      fogNear: 92,
      fogFar: 310,
      storm: false,
    },
    storm: false,
    seedRate: 0.55,
  },
  crosswind: {
    id: 'crosswind',
    name: 'CROSSWIND',
    tag: 'moderate, side-on',
    accent: css(PALETTE.accent),
    strength: 0.5,
    gustAmp: 0.09,
    baseAngle: 18,
    duration: [64, 82],
    threat: 'Seeds start drifting fast across the lanes.',
    live: 'Seeds drifting. Good catching, no erosion yet.',
    sky: {
      sky: mix(PALETTE.zenith, PALETTE.seaDeep, 0.2),
      horizon: mix(PALETTE.horizon, PALETTE.foam, 0.16),
      fogColor: mix(PALETTE.horizon, PALETTE.foam, 0.16),
      fogNear: 86,
      fogFar: 295,
      storm: false,
    },
    storm: false,
    seedRate: 1.4,
  },
  gale: {
    id: 'gale',
    name: 'GALE FRONT',
    tag: 'strong, eroding',
    accent: css(UI.warn),
    strength: 0.78,
    gustAmp: 0.12,
    baseAngle: 112,
    duration: [66, 86],
    threat: 'Unanchored light blocks erode. Roof up or lose hearts.',
    live: 'Erosion running. Windmills charging hard.',
    sky: {
      sky: mix(PALETTE.zenith, PALETTE.stormZenith, 0.34),
      horizon: mix(PALETTE.horizon, PALETTE.stormHorizon, 0.36),
      fogColor: mix(PALETTE.horizon, PALETTE.stormHorizon, 0.36),
      fogNear: 66,
      fogFar: 235,
      storm: true,
    },
    storm: true,
    seedRate: 1.8,
    heartDrain: 0.11,
    erode: 2.6,
  },
  squall: {
    id: 'squall',
    name: 'SQUALL',
    tag: 'storm, low visibility',
    accent: css(mix(PALETTE.accent, PALETTE.foam, 0.55)),
    strength: 0.95,
    gustAmp: 0.16,
    baseAngle: 96,
    duration: [60, 78],
    threat: 'Heavy erosion, hearts drain fast. Most windmill charge.',
    live: 'Heavy erosion. Exposure costs hearts. Mills at full charge.',
    sky: {
      sky: mix(PALETTE.stormZenith, PALETTE.zenith, 0.16),
      horizon: PALETTE.stormHorizon,
      fogColor: PALETTE.stormHorizon,
      fogNear: 28,
      fogFar: 128,
      storm: true,
    },
    storm: true,
    seedRate: 1.1,
    heartDrain: 0.2,
    erode: 1.35,
  },
  eye: {
    id: 'eye',
    name: 'THE EYE',
    tag: 'total calm',
    accent: css(UI.text),
    strength: 0,
    gustAmp: 0,
    baseAngle: 90,
    duration: [60, 74],
    threat: 'Dead air: glide fails. Rare seeds hold still and shine.',
    live: 'Dead air. Catching rest: seeds hover in place.',
    sky: {
      sky: mix(PALETTE.zenith, PALETTE.foam, 0.52),
      horizon: mix(PALETTE.horizon, PALETTE.foam, 0.6),
      fogColor: mix(PALETTE.horizon, PALETTE.foam, 0.6),
      fogNear: 98,
      fogFar: 325,
      storm: false,
    },
    storm: false,
    dead: true,
    seedRate: 0.12,
    eyeSeeds: true,
  },
  tailwind: {
    id: 'tailwind',
    name: 'TAILWIND',
    tag: 'perfect glide wind',
    accent: css(mix(PALETTE.accent, PALETTE.foam, 0.3)),
    strength: 0.62,
    gustAmp: 0.06,
    baseAngle: 84,
    duration: [68, 90],
    threat: 'Jump to ride it to the next isle. Lands multiply score.',
    live: 'Jump to glide. Aim for the next isle.',
    sky: {
      sky: mix(PALETTE.zenith, PALETTE.seaShallow, 0.28),
      horizon: mix(PALETTE.horizon, PALETTE.foam, 0.12),
      fogColor: mix(PALETTE.horizon, PALETTE.foam, 0.12),
      fogNear: 94,
      fogFar: 310,
      storm: false,
    },
    storm: false,
    seedRate: 1.0,
    glide: true,
  },
};

export function createEvents(seed = 7) {
  const rng = mulberry32((seed ^ 0x51ed2701) >>> 0);
  const ev = {
    index: 0,
    cycle: 1,
    clock: 0,
    duration: 0,
    current: null,
    severity: 1,
    justChanged: null,
    elapsedInEvent: 0,
  };

  function beginEvent(index, instantClock = 0) {
    ev.index = ((index % CYCLE_ORDER.length) + CYCLE_ORDER.length) % CYCLE_ORDER.length;
    const def = EVENTS[CYCLE_ORDER[ev.index]];
    ev.duration = def.duration[0] + rng() * (def.duration[1] - def.duration[0]);
    ev.clock = instantClock || ev.duration;
    ev.elapsedInEvent = 0;
    // The severity ramp: each cycle pushes storm strength, drain and erosion a little.
    const stormRamp = def.storm ? (ev.cycle - 1) * 0.05 : 0;
    const angleWobble = (rng() - 0.5) * 26 + (ev.cycle - 1) * 7;
    ev.current = {
      ...def,
      strength: Math.min(1, def.strength + stormRamp),
      angleDeg: (def.baseAngle + angleWobble + 360) % 360,
      duration: ev.duration,
    };
    ev.justChanged = ev.current;
    return ev.current;
  }

  ev.severity = () => 1 + (ev.cycle - 1) * 0.25;

  ev.start = function start() {
    ev.index = 0;
    ev.cycle = 1;
    ev.justChanged = null;
    return beginEvent(0);
  };

  // Advance the clock; returns the new event when one begins, else null.
  ev.update = function update(dt) {
    ev.clock -= dt;
    ev.elapsedInEvent += dt;
    ev.justChanged = null;
    if (ev.clock <= 0) {
      const nextIndex = ev.index + 1;
      const wrapped = nextIndex >= CYCLE_ORDER.length;
      if (wrapped) ev.cycle += 1;
      const e = beginEvent(nextIndex);
      return { event: e, wrapped, cycle: ev.cycle };
    }
    return null;
  };

  // What comes after the current event: [{ def, index, seconds, cycle }]
  ev.upcoming = function upcoming(n = 2) {
    const out = [];
    let secs = ev.clock;
    for (let i = 1; i <= n; i++) {
      const idx = ev.index + i;
      const wrapped = idx >= CYCLE_ORDER.length;
      const def = EVENTS[CYCLE_ORDER[idx % CYCLE_ORDER.length]];
      out.push({
        def,
        index: idx % CYCLE_ORDER.length,
        seconds: secs,
        cycle: ev.cycle + (wrapped && i >= CYCLE_ORDER.length - ev.index ? 1 : 0),
      });
      secs += def.duration[0];
    }
    return out;
  };

  ev.force = function force(id, seconds = 40) {
    const idx = CYCLE_ORDER.indexOf(id);
    if (idx < 0) return null;
    beginEvent(idx, seconds);
    return ev.current;
  };

  ev.stormActive = function stormActive() {
    return !!ev.current?.storm;
  };

  ev.is = function is(id) {
    return ev.current?.id === id;
  };

  ev.clockText = function clockText() {
    const s = Math.max(0, Math.ceil(ev.clock));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };

  return ev;
}
