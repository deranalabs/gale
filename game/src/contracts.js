// Contracts: three goals per cycle from a pool of eleven. Each is checked live against the run
// counters, pays out the moment it is met, and costs a little score if the cycle ends without it.

const pickRng = (rand, list) => list[Math.floor(rand() * list.length)];

const POOL = [
  {
    id: 'bank',
    short: 'bank seeds',
    label: (c) => `Bank ${12 + c * 6} wind seeds`,
    target: (c) => 12 + c * 6,
    reward: (c) => 70 + c * 45,
    value: (ctx) => ctx.counters.seedsCycle,
  },
  {
    id: 'mills',
    short: 'raise mills',
    label: () => 'Raise 2 windmills this cycle',
    target: () => 2,
    reward: (c) => 90 + c * 40,
    value: (ctx) => ctx.counters.millsCycle,
  },
  {
    id: 'charge',
    short: 'charge',
    label: () => 'Charge a windmill to 80%',
    target: () => 80,
    reward: (c) => 100 + c * 50,
    value: (ctx) => Math.round(ctx.counters.maxCharge * 100),
  },
  {
    id: 'isle',
    short: 'new isle',
    label: () => 'Discover a new isle this cycle',
    target: () => 1,
    reward: (c) => 120 + c * 60,
    value: (ctx) => Math.max(0, ctx.isles - (ctx.islesBase ?? 1)),
  },
  {
    id: 'hut',
    short: 'save hut',
    label: () => 'End the cycle with the starter hut whole',
    target: () => 1,
    reward: (c) => 110 + c * 50,
    value: (ctx) => (ctx.counters.hutIntact ? 1 : 0),
    fail: (ctx) => !ctx.counters.hutIntact,
    // Not paid on sight: the cycle has to close with every hut block still standing.
    deferred: true,
  },
  {
    id: 'shelter',
    short: 'shelter',
    label: () => 'Take shelter through a storm (5s)',
    target: () => 5,
    reward: (c) => 80 + c * 40,
    value: (ctx) => ctx.counters.shelteredStorm,
  },
  {
    id: 'mine',
    short: 'mine',
    label: (c) => `Mine ${18 + c * 8} slate`,
    target: (c) => 18 + c * 8,
    reward: (c) => 60 + c * 30,
    value: (ctx) => ctx.counters.stoneMined,
  },
  {
    id: 'oneheart',
    short: 'barely',
    label: () => 'Weather a storm on one heart or less',
    target: () => 1,
    reward: (c) => 130 + c * 60,
    value: (ctx) => ctx.counters.stormOneHeart,
  },
  {
    id: 'glide',
    short: 'glide',
    label: (c) => `Glide ${40 + c * 15} blocks`,
    target: (c) => 40 + c * 15,
    reward: (c) => 90 + c * 40,
    value: (ctx) => ctx.counters.glideDist,
  },
  {
    id: 'place',
    short: 'build',
    label: (c) => `Place ${16 + c * 6} blocks`,
    target: (c) => 16 + c * 6,
    reward: (c) => 60 + c * 30,
    value: (ctx) => ctx.counters.placedCycle,
  },
  {
    id: 'golden',
    short: 'golden',
    label: () => 'Catch 2 golden seeds',
    target: () => 2,
    reward: (c) => 110 + c * 50,
    value: (ctx) => ctx.counters.goldenCycle,
  },
];

export function createContracts(seed = 7) {
  let state = 0x2f6e2b1 >>> 0;
  const rand = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
  rand();

  const c = {
    cycle: 1,
    list: [],
    met: 0,
    failed: 0,
    penalty: 0,
    islesBase: 1,
  };

  c.beginCycle = function beginCycle(cycle, islesAtStart = 1) {
    c.cycle = cycle;
    c.met = 0;
    c.failed = 0;
    c.penalty = 0;
    // "Discover a new isle" counts isles found during this cycle, so a run that already
    // reached the second isle does not open with the contract already met.
    c.islesBase = islesAtStart;
    const pool = [...POOL];
    const picks = [];
    while (picks.length < 3 && pool.length > 0) {
      const def = pickRng(rand, pool);
      pool.splice(pool.indexOf(def), 1);
      picks.push(def);
    }
    c.list = picks.map((def) => ({
      id: def.id,
      def,
      text: def.label(cycle),
      target: def.target(cycle),
      reward: def.reward(cycle),
      progress: 0,
      state: 'open',
    }));
  };

  c.update = function update(ctx) {
    const base = { ...ctx, islesBase: c.islesBase };
    const events = [];
    for (const item of c.list) {
      if (item.state !== 'open') continue;
      item.progress = Math.max(0, Math.min(item.target, item.def.value(base)));
      if (item.def.fail?.(base)) {
        item.state = 'failed';
        c.failed += 1;
        events.push({ type: 'failed', item });
      } else if (item.def.deferred) {
        // A deferred contract is judged when the cycle closes, never the moment it opens.
        continue;
      } else if (item.progress >= item.target) {
        item.state = 'met';
        c.met += 1;
        events.push({ type: 'met', item });
      }
    }
    return events;
  };

  // Called when a cycle ends: whatever is still open is closed out and a small penalty is taken.
  // Deferred contracts settle here, and the ones that settle as met are returned in `paid` so
  // the run can pay them through the score module.
  c.finishCycle = function finishCycle(ctx = {}) {
    const base = { ...ctx, islesBase: c.islesBase };
    const out = { met: 0, failed: 0, penalty: 0, paid: [] };
    for (const item of c.list) {
      if (item.state === 'met') out.met += 1;
      else if (item.state === 'failed') out.failed += 1;
      else if (item.def.deferred) {
        if (item.def.fail?.(base)) {
          item.state = 'failed';
          out.failed += 1;
        } else {
          item.progress = item.target;
          item.state = 'met';
          out.met += 1;
          out.paid.push(item);
        }
      } else {
        item.state = 'failed';
        out.failed += 1;
        out.penalty += Math.round(item.reward * 0.4);
      }
    }
    c.met = out.met;
    c.failed = out.failed;
    c.penalty = out.penalty;
    return out;
  };

  c.view = function view() {
    return c.list.map((item) => ({
      id: item.id,
      text: item.text,
      state: item.state,
      reward: item.reward,
      progress: item.progress,
      target: item.target,
    }));
  };

  c.reset = function reset() {
    c.cycle = 1;
    c.list = [];
    c.met = 0;
    c.failed = 0;
    c.penalty = 0;
    c.islesBase = 1;
  };

  return c;
}
