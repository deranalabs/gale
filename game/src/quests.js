// Story and quests: the Gale Bell broke into seven shards and the wind-folk keepers scattered over
// the isles. Each keeper asks the player for one deed and returns a Bell Shard for it. Seven shards
// ring the Bell at the Great Wind Temple, which ends the tale and crowns the run.

export const STORY = {
  title: 'THE SILENT BELL',
  chapters: [
    { name: 'CHAPTER I · THE LAST MILL', line: 'Old Maren keeps the last mill on Driftwood Cay. The gale is rising.' },
    { name: 'CHAPTER II · THE SEVEN KEEPERS', line: 'Seven keepers each hold a shard of the Gale Bell. Cross the sea and find them.' },
    { name: 'CHAPTER III · RING THE BELL', line: 'Seven shards. Carry them to the Great Wind Temple at Sunward Reach.' },
    { name: 'THE WIND REMEMBERS YOU', line: 'The Bell rings over nine isles, and for one breath the gale bows.' },
  ],
};

// One keeper per isle, in isle order. deed: the act that counts; need: how many; hair: palette key.
export const KEEPERS = [
  { name: 'Old Maren', role: 'keeper of the last mill', hair: 'millCream', deed: 'mill', need: 1, goal: 'Raise a windmill',
    ask: 'Raise a windmill, child. When the gale comes, the mill is all we have.',
    done: 'It turns! Now go. Seven keepers hold the shards of the Bell.' },
  { name: 'Brother Tamsin', role: 'warden of the Fallen Temple', hair: 'slate', deed: 'slate', need: 6, goal: 'Mine slate for the wall',
    ask: 'The east wall fell to the gales. Mine me six slate and it stands again.',
    done: 'Stone on stone. Take this shard; it hummed when the wall rose.' },
  { name: 'Wren', role: 'glider of the Tailwind Shrine', hair: 'sailRed', deed: 'glide', need: 1, goal: 'Ride a TAILWIND glide',
    ask: 'Jump when the TAILWIND blows and let it carry you. Then you are one of us.',
    done: 'You flew! The shrine gives you its shard.' },
  { name: 'Old Hal', role: 'lamplighter of Gull Shoals', hair: 'foam', deed: 'lamp', need: 1, goal: 'Light an Ember lamp',
    ask: 'My lighthouse went dark and the gliders are lost. Set an Ember lamp burning.',
    done: 'A light on the dunes again. The shard is yours.' },
  { name: 'Bo and Bree', role: 'millers of the Ember Highlands', hair: 'lamp', deed: 'mill', need: 2, goal: 'Raise two windmills',
    ask: 'Two mills on the high slate, like our mother built. Raise two and we grind again.',
    done: 'Hear them turn! Mother kept a shard under the millstone. Take it.' },
  { name: 'Mother Isla', role: 'weaver of the breakweave', hair: 'driftwood', deed: 'weave', need: 2, goal: 'Weave two breakweaves',
    ask: 'The village needs a wall the wind cannot take. Weave two breakweave blocks.',
    done: 'Woven tight. The village gives you its shard.' },
  { name: 'Captain Rook', role: 'wrecked skyship captain', hair: 'stormZenith', deed: 'storm', need: 1, goal: 'Outlast a storm',
    ask: 'My ship broke on this cliff in a squall. Outlast one storm and I will trust you.',
    done: 'Still standing. Here, the shard I pulled from the wreck.' },
  { name: 'Pip', role: 'kite child of the atoll', hair: 'sand', deed: 'seed', need: 8, goal: 'Catch wind seeds',
    ask: 'The lane seeds are fast! Catch eight and my kite gives up its shard.',
    done: 'Eight! You are quicker than my kite. Take it!' },
  { name: 'The Temple Warden', role: 'last voice of the Great Wind Temple', hair: 'lamp', deed: 'shards', need: 7, goal: 'Bring the seven shards',
    ask: 'Bring me the seven shards and the Bell will speak again.',
    done: 'The Bell rings! The wind remembers you.' },
];
export const SHARDS = 7;

export function createQuests() {
  const q = {};
  let state;
  q.reset = function reset() {
    state = { met: new Set(), done: new Set(), progress: KEEPERS.map(() => 0), shards: 0, last: 0, chapter: 0 };
  };
  q.reset();

  const isShard = (i) => i > 0 && i < KEEPERS.length - 1;

  // A keeper's quest is accepted the first time you stand beside them; Old Maren's is open from the start.
  q.meet = function meet(i) {
    if (state.met.has(i) || state.done.has(i)) return null;
    state.met.add(i);
    state.last = i;
    if (KEEPERS[i].deed === 'shards') state.progress[i] = state.shards;
    return { keeper: KEEPERS[i], line: KEEPERS[i].ask, kind: 'ask' };
  };

  // Count a deed for every accepted quest that wants it; returns the quests this finished.
  q.note = function note(deed, n = 1) {
    const finished = [];
    KEEPERS.forEach((k, i) => {
      if (k.deed !== deed || !state.met.has(i) || state.done.has(i)) return;
      state.progress[i] = Math.min(k.need, state.progress[i] + n);
      if (state.progress[i] >= k.need) finished.push(i);
    });
    return finished.map((i) => q.finish(i));
  };

  q.finish = function finish(i) {
    state.done.add(i);
    if (isShard(i)) state.shards += 1;
    const out = { keeper: KEEPERS[i], line: KEEPERS[i].done, kind: 'done', shard: isShard(i), finale: i === KEEPERS.length - 1 };
    // The Warden counts shards the moment you meet them and again on every new shard.
    const w = KEEPERS.length - 1;
    if (out.shard && state.met.has(w) && !state.done.has(w)) state.progress[w] = state.shards;
    return out;
  };

  q.checkWarden = function checkWarden() {
    const w = KEEPERS.length - 1;
    if (state.met.has(w) && !state.done.has(w) && state.shards >= SHARDS) return q.finish(w);
    return null;
  };

  // Chapter: I until Maren's mill turns, II while shards are missing, III with all seven, IV once rung.
  q.chapter = function chapter() {
    if (state.done.has(KEEPERS.length - 1)) return 3;
    if (state.shards >= SHARDS) return 2;
    return state.done.has(0) ? 1 : 0;
  };

  q.marks = function marks() {
    return KEEPERS.map((_, i) => !state.done.has(i));
  };

  q.tracker = function tracker() {
    let i = state.last;
    if (state.done.has(i) || !state.met.has(i)) {
      i = KEEPERS.findIndex((_, k) => state.met.has(k) && !state.done.has(k));
    }
    const open = KEEPERS.filter((_, k) => state.met.has(k) && !state.done.has(k)).length;
    if (i < 0) {
      const rung = state.done.has(KEEPERS.length - 1);
      const next = rung ? 'The Bell has rung. Keep the isles standing' : state.shards >= SHARDS ? 'Ring the Bell at Sunward Reach' : 'Find a keeper (marked !) on another isle';
      return { title: STORY.title, shards: state.shards, who: '', goal: next, have: 0, need: 0, open };
    }
    const k = KEEPERS[i];
    return { title: STORY.title, shards: state.shards, who: k.name, goal: k.goal, have: state.progress[i], need: k.need, open };
  };

  q.shards = () => state.shards;
  return q;
}
