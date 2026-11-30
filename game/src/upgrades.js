// Between cycles the player picks one of three upgrades. Each one changes a number the rest of
// the game already reads from the shared modifiers object, so no system needs to know about it.

export const UPGRADES = [
  {
    id: 'heart',
    tag: 'vitality',
    name: 'Heart Vault',
    desc: '+1 maximum heart, healed as soon as it is taken.',
    max: 2,
    apply(mods, hearts) {
      mods.extraHearts += 1;
      hearts.addMax(1);
    },
  },
  {
    id: 'roots',
    tag: 'defence',
    name: 'Deep Roots',
    desc: 'Loose blocks resist the storm: 55% of erosion rolls simply fail.',
    max: 1,
    apply(mods) {
      mods.erosionResist = Math.min(0.9, mods.erosionResist + 0.55);
    },
  },
  {
    id: 'wing',
    tag: 'mobility',
    name: 'Long Wing',
    desc: 'Glide longer and further: +45% lift and wind push.',
    max: 2,
    apply(mods) {
      mods.glidePower += 0.45;
    },
  },
  {
    id: 'mill',
    tag: 'farming',
    name: 'Millwright',
    desc: 'Windmills charge 55% faster in strong wind.',
    max: 2,
    apply(mods) {
      mods.chargeRate += 0.55;
    },
  },
  {
    id: 'magnet',
    tag: 'farming',
    name: 'Seed Magnet',
    desc: 'Seeds bank from further away: +1.1 catch radius.',
    max: 1,
    apply(mods) {
      mods.magnet += 1.1;
    },
  },
  {
    id: 'ribs',
    tag: 'vitality',
    name: 'Stone Ribs',
    desc: 'Exposure drains 35% less heart.',
    max: 1,
    apply(mods) {
      mods.drainResist = Math.min(0.8, mods.drainResist + 0.35);
    },
  },
  {
    id: 'fair',
    tag: 'fortune',
    name: 'Fair Winds',
    desc: 'Every banked seed is worth 20% more score.',
    max: 2,
    apply(mods) {
      mods.seedBonus += 0.2;
    },
  },
  {
    id: 'swift',
    tag: 'mobility',
    name: 'Sea Legs',
    desc: 'Walk and swim 15% faster.',
    max: 1,
    apply(mods) {
      mods.moveSpeed = (mods.moveSpeed ?? 1) * 1.15;
    },
  },
];

export function createUpgrades(seed = 11) {
  let state = (seed * 2654435761) >>> 0;
  const rand = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
  rand();

  const taken = new Map();

  return {
    taken,
    offer() {
      const available = UPGRADES.filter((u) => (taken.get(u.id) ?? 0) < u.max);
      const pool = [...available];
      const picks = [];
      while (picks.length < 3) {
        if (pool.length === 0) {
          picks.push(UPGRADES[0]);
          continue;
        }
        const i = Math.floor(rand() * pool.length);
        picks.push(pool.splice(i, 1)[0]);
      }
      return picks.filter((u, i, arr) => arr.findIndex((v) => v.id === u.id) === i);
    },
    take(def, mods, hearts) {
      taken.set(def.id, (taken.get(def.id) ?? 0) + 1);
      def.apply(mods, hearts);
      return def;
    },
    // What the run report shows: the upgrades this run actually took, in take order.
    summary() {
      return [...taken].map(([id, count]) => {
        const def = UPGRADES.find((u) => u.id === id);
        return { id, name: def?.name ?? id, tag: def?.tag ?? '', count };
      });
    },
    reset() {
      taken.clear();
    },
  };
}

export function freshModifiers() {
  return {
    extraHearts: 0,
    erosionResist: 0,
    glidePower: 0,
    chargeRate: 0,
    magnet: 0,
    drainResist: 0,
    seedBonus: 0,
    moveSpeed: 1,
  };
}
