// Score, the multiplier breakdown, and the best run kept between visits.
// The score is only ever written through this module so the RUN OVER report and the
// HUD can never disagree about the number.

const BEST_KEY = 'gale.best';

export function createScore(storage) {
  const s = { total: 0, best: 0, bestNew: false };

  try {
    s.best = Number(storage?.getItem(BEST_KEY)) || 0;
  } catch {
    s.best = 0;
  }

  s.reset = function reset() {
    s.total = 0;
    s.bestNew = false;
  };

  s.add = function add(points) {
    const n = Math.max(0, Math.round(points));
    s.total += n;
    if (s.total > s.best) {
      s.best = s.total;
      s.bestNew = true;
      try {
        storage?.setItem(BEST_KEY, String(s.best));
      } catch {
        /* a browser with storage turned off still plays */
      }
    }
    return n;
  };

  s.penalty = function penalty(points) {
    const lost = Math.min(s.total, Math.max(0, Math.round(points)));
    s.total -= lost;
    return lost;
  };

  return s;
}

// Where a banked seed's points come from: the mill charge, the isles reached and the storm.
export function multipliers({ charge = 0, isles = 1, event = null } = {}) {
  const mill = 1 + Math.max(0, Math.min(1, charge)) * 0.9;
  const shore = Math.pow(1.25, Math.max(0, isles - 1));
  const storm = event?.storm ? 1.15 : 1;
  return { mill, shore, storm, total: mill * shore * storm };
}

// The rank a run earns for its final score. One ladder, computed from the number the run
// actually finished on, so the title and the report can never disagree.
const RANKS = [
  { min: 0, title: 'DRIFTWOOD', note: 'the wind barely noticed' },
  { min: 400, title: 'SHOREHAND', note: 'you learned which way it blows' },
  { min: 900, title: 'WINDWRIGHT', note: 'you built against it' },
  { min: 1600, title: 'STORMWARDEN', note: 'you held through the squall' },
  { min: 2600, title: 'GALE SOVEREIGN', note: 'the archipelago remembers' },
];

export function rankFor(points) {
  let out = RANKS[0];
  for (const r of RANKS) if (points >= r.min) out = r;
  return out;
}

export function multNote(m) {
  const bits = [];
  if (m.mill > 1.001) bits.push(`mill x${m.mill.toFixed(1)}`);
  if (m.shore > 1.001) bits.push(`isles x${m.shore.toFixed(2)}`);
  if (m.storm > 1.001) bits.push('storm +15%');
  return bits.length > 0 ? bits.join(' · ') : 'from shore';
}
