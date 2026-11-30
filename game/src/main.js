// GALE bootstrap: builds the fixed world, wires every system together and runs the four states
// (title, play, upgrade between cycles, run over). All the rules live in their own modules; this
// file only decides who is asked when.
import { createWorld, HOTBAR, BLOCK, AIR, WATER, STONE, WINDMILL, WINDBREAK, LANTERN } from './world.js';
import { createQuests, STORY } from './quests.js';
import { createRender } from './render.js';
import { createWind } from './wind.js';
import { createEvents, EVENTS, CYCLE_ORDER } from './events.js';
import { createPlayer } from './player.js';
import { createSeeds } from './seeds.js';
import { createErosion } from './erosion.js';
import { createFarms } from './farms.js';
import { createGlide } from './glide.js';
import { createHud } from './hud.js';
import { createForecast } from './forecast.js';
import { createContracts } from './contracts.js';
import { createUpgrades, freshModifiers, UPGRADES } from './upgrades.js';
import { createScore, multipliers, multNote } from './score.js';
import { createHearts, exposure, HEART_MAX } from './shelter.js';
import { createAudio } from './audio.js';
import { createStage } from './stage.js';
import { showRunReport } from './runReport.js';
import { applyCssVars } from './palette.js';

applyCssVars();

const $ = (id) => document.getElementById(id);

// The title's wind chips: one per wind, in that wind's own colour, read from the event table.
$('title-winds').innerHTML = CYCLE_ORDER.map((id) => {
  const e = EVENTS[id];
  return `<span class="wind-chip" style="--chip:${e.accent}">${e.name}</span>`;
}).join('');
const canvas = $('game');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || 7;
const staged = params.get('shot');
const SEED_SCORE = 10;

function storage() {
  try {
    const s = window.localStorage;
    s.getItem('gale.best');
    return s;
  } catch {
    return null;
  }
}

const render = createRender(canvas);
const hud = createHud(document);
const forecast = createForecast($('forecast-rows'));
const wind = createWind();
const events = createEvents(seed);
const score = createScore(storage());
const audio = createAudio();
const farms = createFarms();
const glide = createGlide();
const contracts = createContracts(seed);
const quests = createQuests();
const upgrades = createUpgrades(seed);
const hearts = createHearts(HEART_MAX);

let world = null;
let seeds = null;
let erosion = null;
let mode = 'title';
let mods = freshModifiers();
let runNumber = 0; // runs started since the page loaded, so RUN OVER counts restarts

const run = {
  placed: new Map(),
  counters: freshCounters(),
  cycleStats: [],
  cycle: 1,
  storms: 0,
  isles: 1,
  seedsBanked: 0,
  seedsAtCycleStart: 0,
  hutIntact: true,
  lastStorm: false,
  lastHeart: HEART_MAX,
  tier: 1,
  hudTimer: 0,
  statusTimer: 0,
  chargeMilestone: 0,
  angleFlash: 0,
  runs: 0,
  frames: 0,
};

function freshCounters() {
  return {
    seedsCycle: 0,
    millsCycle: 0,
    maxCharge: 0,
    stoneMined: 0,
    placedCycle: 0,
    glideDist: 0,
    goldenCycle: 0,
    shelteredStorm: 0,
    stormOneHeart: 0,
    stormsCycle: 0,
    hutIntact: true,
  };
}

const keyOf = (x, y, z) => `${x},${y},${z}`;

// ---- world -------------------------------------------------------------------

function buildWorld(seedNum) {
  world = createWorld(seedNum);
  world.islands[0].discovered = true;
  seeds = createSeeds(world, wind);
  erosion = createErosion(world);
  render.setWorld(world);
  render.rebuildNow();
}

function markBlock(x, z) {
  render.markDirty(x, z);
  render.markDirty(x + 1, z);
  render.markDirty(x - 1, z);
  render.markDirty(x, z + 1);
  render.markDirty(x, z - 1);
}

// ---- player hooks -------------------------------------------------------------

function breakBlock(hit) {
  if (mode === 'play') render.swingHand();
  if (mode !== 'play' || !hit) return;
  const id = world.get(hit.x, hit.y, hit.z);
  if (id === AIR || id === WATER) return;
  world.set(hit.x, hit.y, hit.z, AIR);
  if (run.placed.delete(keyOf(hit.x, hit.y, hit.z))) farms.markDirty();
  if (world.hutBlocks.has(world.idx(hit.x, hit.y, hit.z))) {
    run.hutIntact = false;
    run.counters.hutIntact = false;
  }
  if (id === STONE) run.counters.stoneMined += 1;
  if (id === STONE) questDeed('slate');
  markBlock(hit.x, hit.z);
  render.burst(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5, BLOCK[id]?.color ?? 0x999999, 10, 2.0);
  audio.breakBlock();
}

function placeBlock(place) {
  if (mode !== 'play' || !place) return;
  const { x, y, z } = place;
  const current = world.get(x, y, z);
  if (current !== AIR && current !== WATER) return;
  if (player.overlapsVoxel(x, y, z)) {
    audio.denied();
    return;
  }
  const id = HOTBAR[player.selected];
  world.set(x, y, z, id);
  run.placed.set(keyOf(x, y, z), id);
  farms.markDirty();
  markBlock(x, z);
  render.burst(x + 0.5, y + 0.5, z + 0.5, BLOCK[id]?.color ?? 0xffffff, 6, 1.4);
  render.swingHand();
  run.counters.placedCycle += 1;
  if (id === WINDMILL) {
    run.counters.millsCycle += 1;
    hud.callout('WINDMILL raised · it charges while the wind blows', 'good', 2600);
  } else if (id === WINDBREAK) {
    hud.callout('BREAKWEAVE · covers its 5x5 square', 'good', 2600);
  }
  audio.placeBlock();
  questDeed(id === WINDMILL ? 'mill' : id === WINDBREAK ? 'weave' : id === LANTERN ? 'lamp' : 'block');
}

const player = createPlayer({
  canvas,
  camera: render.camera,
  hooks: {
    onBreak: breakBlock,
    onPlace: placeBlock,
    onSelect: () => hud.setHotbar(HOTBAR, player.selected),
    onLock(locked) {
      $('lock-hint').classList.toggle('hidden', !(mode === 'play' && !locked && !staged));
    },
  },
});

function requestLock() {
  if (staged) return;
  try {
    const p = canvas.requestPointerLock?.();
    if (p && typeof p.catch === 'function') p.catch(() => {});
  } catch {
    /* a browser can refuse without a gesture; the hint asks for a click */
  }
}

// ---- run lifecycle ------------------------------------------------------------

function resetRun() {
  run.placed = new Map();
  run.counters = freshCounters();
  run.cycleStats = [];
  run.cycle = 1;
  run.storms = 0;
  run.windsSeen = new Set();
  run.boons = 0;
  quests.reset();
  chapterShown = -1;
  const intro = quests.meet(0);
  if (!staged) setTimeout(() => tellQuest(intro), 3800);
  run.isles = 1;
  run.seedsBanked = 0;
  run.seedsAtCycleStart = 0;
  run.hutIntact = true;
  run.lastStorm = false;
  run.lastHeart = HEART_MAX;
  run.tier = 1;
  run.hudTimer = 0;
  run.statusTimer = 0;
  run.chargeMilestone = 0;
  runNumber += 1;
  run.runs = runNumber;

  mods = freshModifiers();
  upgrades.reset();
  score.reset();
  hearts.reset(HEART_MAX);
  farms.reset();
  glide.reset();
  seeds.reset();
  erosion.reset();
  contracts.reset();
}

function startRun(rebuild) {
  if (rebuild) buildWorld(seed);
  resetRun();
  if (world.islands[0]) world.islands[0].discovered = true;

  events.start();
  const e = events.current;
  run.windsSeen.add(e.id);
  wind.setEventWind(e, true);
  render.setAtmosphere(e.sky);
  contracts.beginCycle(1, run.isles);
  applyUpgradeBoard(null);

  player.spawnAt(world.spawn);
  player.setEnabled(true);
  render.camera.fov = 72;
  render.camera.updateProjectionMatrix();
  mode = 'play';
  hud.showHud(true);
  hud.clearCallouts();
  hud.setHearts(hearts.count(), hearts.max);
  hud.setHotbar(HOTBAR, player.selected);
  showScreen(null);
  $('lock-hint').classList.toggle('hidden', staged ? true : true);
  hud.toast(`${e.name} · ${e.tag}`, 2400);
  audio.unlock();
  audio.eventBell();
  requestLock();
}

function openUpgrade() {
  const fin = contracts.finishCycle(contractCtx());
  // Deferred contracts (the hut) settle here, with the cycle closed and the hut still up.
  for (const item of fin.paid) {
    const paid = score.add(item.reward);
    hud.callout(`CONTRACT MET · ${item.def.short} <span class="n">+${paid}</span>`, 'good', 3200);
  }
  if (fin.penalty > 0) score.penalty(fin.penalty);
  run.cycleStats.push({
    cycle: run.cycle,
    score: score.total,
    seeds: run.seedsBanked - run.seedsAtCycleStart,
    storms: run.counters.stormsCycle,
    contracts: contracts.met,
    tier: run.tier,
  });
  mode = 'upgrade';
  player.setEnabled(false);
  $('lock-hint').classList.add('hidden');
  $('upgrade-sub').textContent =
    `Cycle ${run.cycle} closed: ${contracts.met} contract${contracts.met === 1 ? '' : 's'} met` +
    (fin.penalty > 0 ? `, ${fin.penalty} score lost to the rest` : '') +
    `. Cycle ${events.cycle} hits harder.`;
  applyUpgradeBoard(upgrades.offer());
  showScreen('upgrade');
}

function applyUpgradeBoard(offer) {
  const cards = $('upgrade-cards');
  cards.innerHTML = '';
  if (!offer) return;
  for (const def of offer) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'card';
    btn.innerHTML =
      `<span class="tag">${def.tag}</span>` +
      `<h4>${def.name}</h4>` +
      `<p>${def.desc}</p>`;
    btn.addEventListener('click', () => pickUpgrade(def));
    cards.appendChild(btn);
  }
}

function pickUpgrade(def) {
  upgrades.take(def, mods, hearts);
  run.cycle = events.cycle;
  run.seedsAtCycleStart = run.seedsBanked;
  run.counters = freshCounters();
  run.counters.hutIntact = run.hutIntact;
  run.tier = multipliers({ charge: farms.charge, isles: run.isles, event: events.current }).total;
  contracts.beginCycle(events.cycle, run.isles);
  mode = 'play';
  showScreen(null);
  hud.setHearts(hearts.count(), hearts.max);
  player.setEnabled(true);
  requestLock();
  hud.callout(`${def.name} taken`, 'good', 2600);
}

function endRun(reason) {
  if (mode === 'over') return;
  mode = 'over';
  player.setEnabled(false);
  $('lock-hint').classList.add('hidden');
  hud.showHud(false);
  if (run.cycleStats.length === 0 || run.cycleStats[run.cycleStats.length - 1].cycle !== run.cycle) {
    run.cycleStats.push({
      cycle: run.cycle,
      score: score.total,
      seeds: run.seedsBanked - run.seedsAtCycleStart,
      storms: run.counters.stormsCycle,
      contracts: contracts.met,
      tier: run.tier,
    });
  }
  showRunReport(document, {
    score: score.total,
    best: score.best,
    storms: run.storms,
    isles: run.isles,
    islesTotal: world.islands.length,
    upgrades: upgrades.summary(),
    cycles: run.cycleStats,
    verdict: reason,
    runs: run.runs,
    bestNew: score.bestNew,
  });
  $('over-screen').classList.remove('hidden');
}

function showScreen(name) {
  for (const id of ['title-screen', 'over-screen', 'upgrade-screen']) {
    $(id).classList.toggle('hidden', id !== `${name}-screen`);
  }
}

// ---- per-frame rules ----------------------------------------------------------

function onEventChange(change) {
  const e = change.event;
  run.windsSeen.add(e.id);
  if (run.lastStorm && !e.storm) {
    run.storms += 1;
    run.counters.stormsCycle += 1;
    questDeed('storm');
  }
  run.lastStorm = !!e.storm;
  wind.setEventWind(e);
  render.setAtmosphere(e.sky);
  audio.eventBell();
  hud.toast(`${e.name} · ${e.tag}`, 2400);
  if (e.storm) {
    hud.callout('STORM INBOUND · roof up or get behind breakweave', 'bad', 3400);
  }
  if (change.wrapped) openUpgrade();
}

// Stage-only event driver: forces the same wind change the clock would have produced.
function forceEvent(id, seconds = 900) {
  const e = events.force(id, seconds);
  if (!e) return null;
  onEventChange({ event: e, wrapped: false, cycle: events.cycle });
  return e;
}

function onCatch(seed) {
  run.seedsBanked += 1;
  run.counters.seedsCycle += 1;
  questDeed('seed');
  if (seed.golden) run.counters.goldenCycle += 1;
  const m = multipliers({ charge: farms.charge, isles: run.isles, event: events.current });
  const base = (seed.golden ? 5 : 1) * (1 + mods.seedBonus);
  const gain = score.add(base * SEED_SCORE * m.total);
  if (seed.golden) {
    hud.callout(`<span class="n">GOLDEN +${gain}</span> seed banked`, 'good', 2000);
  } else {
    hud.callout(`<span class="n">+${gain}</span> seed banked`, '', 1200);
  }
  audio.catchSeed(seed.golden);
}

function erodeBlock(block) {
  world.set(block.x, block.y, block.z, AIR);
  run.placed.delete(block.key);
  farms.markDirty();
  markBlock(block.x, block.z);
  // A short trail carried downwind, not a symmetric puff: the gale takes the block with it.
  render.debris(block.x + 0.5, block.y + 0.5, block.z + 0.5, BLOCK[block.id]?.color ?? 0xffffff, 16);
  audio.breakBlock();
  hud.callout(`${BLOCK[block.id]?.name ?? 'Block'} torn away by the wind`, 'bad', 2200);
}

// ---- story: keepers, deeds and Bell Shards ----------------------------------------------

let chapterShown = -1;
function tellQuest(ev) {
  if (!ev || mode !== 'play') return;
  hud.say(ev.keeper, ev.line, ev.kind);
  if (ev.kind !== 'done') return;
  const gain = score.add(ev.finale ? 2500 : 300 * Math.max(1, quests.shards()));
  if (ev.shard) hud.callout(`BELL SHARD ${quests.shards()}/7 · ${ev.keeper.name} <span class="n">+${gain}</span>`, 'good', 4200);
  else hud.callout(`QUEST DONE · ${ev.keeper.name} <span class="n">+${gain}</span>`, 'good', 3600);
  audio.catchSeed(true);
}

function questDeed(deed) {
  for (const ev of quests.note(deed)) tellQuest(ev);
  tellQuest(quests.checkWarden());
}

// Stand beside a keeper to take their quest; the chapter card follows the tale.
function questTick() {
  for (const f of world.props?.folk ?? []) {
    if (!f.keeper) continue;
    if (Math.hypot(player.x - f.x, player.z - f.z) < 3.5 && Math.abs(player.y - f.y) < 3) {
      tellQuest(quests.meet(f.isle));
      tellQuest(quests.checkWarden());
    }
  }
  const ch = quests.chapter();
  if (ch !== chapterShown) {
    chapterShown = ch;
    if (!staged) hud.chapter(STORY.chapters[ch]);
  }
  render.setQuestMarks(quests.marks());
  hud.setQuest(quests.tracker());
}

function discoverIsle() {
  if (!player.onGround) return;
  const idx = world.islandOf(Math.floor(player.x), Math.floor(player.z));
  if (idx < 0) return;
  const isle = world.islands[idx];
  if (isle.discovered) return;
  isle.discovered = true;
  run.isles = world.islands.filter((i) => i.discovered).length;
  const gain = score.add(140 * run.isles * events.severity());
  hud.callout(`NEW ISLE · ${isle.name} <span class="n">+${gain}</span>`, 'good', 3600);
  hud.toast(`${isle.name} · ${isle.lore}`, 3200);
  // Every outer landmark grants a boon: a permanent edge for the rest of the run.
  const boon = isle.boon;
  if (boon) {
    mods[boon.key] = (mods[boon.key] ?? 0) + boon.add;
    if (boon.key === 'extraHearts') hearts.addMax(1);
    run.boons = (run.boons ?? 0) + 1;
    hud.callout(`BOON · ${boon.name} <span class="n">${boon.text}</span>`, 'good', 4200);
  }
  audio.catchSeed(true);
}

function updateHearts(dt, event) {
  const ex = exposure(world, player);
  // A staged scene never runs out of hearts: the picture is being set, not played.
  if (stage?.heartPin) {
    hearts.amount = hearts.max;
    run.lastHeart = hearts.count();
    return ex;
  }
  if (event.storm && !ex.sheltered) {
    const rate = (event.heartDrain ?? 0.1) * events.severity() * (1 - mods.drainResist);
    hearts.drain(dt, rate);
    run.counters.stormOneHeart = Math.max(run.counters.stormOneHeart, hearts.amount <= 1 ? 1 : 0);
  } else if (event.storm) {
    run.counters.shelteredStorm += dt;
    run.counters.stormOneHeart = Math.max(run.counters.stormOneHeart, hearts.amount <= 1 ? 1 : 0);
  } else if (event.id === 'zephyr' || event.id === 'eye') {
    hearts.regen(dt, 0.1);
  }

  const count = hearts.count();
  if (count < run.lastHeart) {
    audio.loseHeart();
    hud.callout(`HEART LOST · ${count} left`, 'bad', 2400);
  }
  run.lastHeart = count;

  if (hearts.dead()) {
    endRun(event.storm ? 'blown out' : 'the sea took you');
    return ex;
  }
  if (player.y < -3) {
    hearts.hit(1);
    audio.loseHeart();
    if (hearts.dead()) {
      endRun('fell off the world');
    } else {
      hud.callout('OFF THE EDGE · <span class="n">−1 heart</span>, back to the hut', 'bad', 3000);
      player.respawn();
    }
  }
  return ex;
}

function contractCtx() {
  return { counters: run.counters, isles: run.isles, hearts: hearts.amount, maxHearts: hearts.max };
}

function update(dt) {
  const event = events.current;

  const change = events.update(dt);
  if (change) onEventChange(change);
  if (mode !== 'play') return;

  wind.update(dt, events.current);
  const activeEvent = events.current;

  farms.update(dt, { placed: run.placed, event: activeEvent, wind, mods });
  run.counters.maxCharge = Math.max(run.counters.maxCharge, farms.charge);
  if (farms.charge >= 0.5 && run.chargeMilestone < 0.5) {
    run.chargeMilestone = 0.5;
    hud.callout(`MILL CHARGE 50% · seeds bank x${farms.multiplier().toFixed(2)}`, 'good', 2400);
  }
  if (farms.charge >= 0.999 && run.chargeMilestone < 1) {
    run.chargeMilestone = 1;
    hud.callout('MILL CHARGE 100% · bank everything now', 'good', 3000);
  }
  if (farms.charge < 0.05) run.chargeMilestone = 0;

  const wasGliding = glide.active;
  player.update(dt, { world, wind, event: activeEvent, glide, mods });
  if (glide.active) {
    run.counters.glideDist += Math.hypot(player.moved.x, player.moved.z);
    if (!wasGliding) {
      audio.glide();
      questDeed('glide');
      hud.callout('GLIDING · the tailwind has you', 'good', 1800);
    }
  }

  seeds.update(dt, {
    event: activeEvent,
    player,
    magnet: mods.magnet,
    onCatch,
  });

  erosion.update(dt, {
    event: activeEvent,
    severity: events.severity(),
    placed: run.placed,
    farms,
    mods,
    onErode: erodeBlock,
  });

  const ex = updateHearts(dt, activeEvent);
  // Loose blocks flash before erosion takes them; the edge runs red while hearts drain.
  render.setRisk(activeEvent.storm ? erosion.riskList : []);
  $('vignette').classList.toggle('on', !stage?.heartPin && activeEvent.storm && !ex.sheltered);
  if (mode !== 'play') return;

  discoverIsle();
  questTick();

  for (const ev of contracts.update(contractCtx())) {
    if (ev.type === 'met') {
      const paid = score.add(ev.item.reward);
      hud.callout(`CONTRACT MET · ${ev.item.def.short} <span class="n">+${paid}</span>`, 'good', 3200);
      audio.catchSeed(true);
    } else if (ev.type === 'failed') {
      hud.callout(`CONTRACT FAILED · ${ev.item.def.short}`, 'bad', 3000);
    }
  }

  run.tier = multipliers({ charge: farms.charge, isles: run.isles, event: activeEvent }).total;

  // Live status callouts: shelter or exposure, and loose blocks the storm can take.
  run.statusTimer += dt;
  if (run.statusTimer > 2.9) {
    run.statusTimer = 0;
    if (activeEvent.storm) {
      if (ex.sheltered) {
        hud.callout(`SHELTERED · ${ex.label}`, 'good', 2600);
      } else {
        const rate = (activeEvent.heartDrain ?? 0.1) * events.severity() * (1 - mods.drainResist);
        const secs = Math.max(1, Math.ceil(1 / Math.max(0.001, rate)));
        hud.callout(`EXPOSED · heart lost in <span class="n">${secs}s</span>`, 'bad', 2600);
      }
    } else if (activeEvent.id === 'tailwind' && !player.onGround) {
      hud.callout('HOLD JUMP · ride the tailwind', 'good', 2200);
    }
    if (erosion.risk > 0) {
      hud.callout(`<span class="n">${erosion.risk}</span> loose block${erosion.risk === 1 ? '' : 's'} at risk`, 'bad', 2600);
    }
  }

  // HUD at 12 Hz; the vane and renderer run every frame.
  run.hudTimer += dt;
  if (run.hudTimer > 0.085) {
    run.hudTimer = 0;
    const m = multipliers({ charge: farms.charge, isles: run.isles, event: activeEvent });
    const threat = activeEvent.storm
      ? ex.sheltered
        ? `Sheltered · ${ex.label}`
        : 'EXPOSED · hearts draining'
      : activeEvent.live;
    hud.setStats({
      score: score.total,
      seeds: run.seedsBanked,
      seedsNote: 'banked',
      charge: `${Math.round(farms.charge * 100)}%`,
      chargeNote: farms.millCount === 0 ? 'no mill' : farms.charging ? 'charging' : 'holding',
      mult: `x${m.total.toFixed(2)}`,
      multNote: multNote(m),
    });
    hud.setEvent(activeEvent, stage?.clockText ?? events.clockText(), events.cycle, threat);
    hud.setProgress({ isles: run.isles, islesTotal: world.islands.length, winds: run.windsSeen.size, windsTotal: Object.keys(EVENTS).length, storms: run.storms, best: Math.max(score.best, score.total), boons: run.boons ?? 0 });
    hud.setWind(wind);
    hud.drawChart(world, player, wind.angle);
    hud.setHearts(hearts.count(), hearts.max);
    hud.setContracts(contracts.view());
    hud.setHotbar(HOTBAR, player.selected);
    const upcoming = events.upcoming(2);
    forecast.render(
      stage
        ? upcoming.map((row, i) => ({ ...row, seconds: stage.forecastSeconds[i] ?? row.seconds }))
        : upcoming,
    );
  }

  render.setSelection(player.aim?.hit ?? null, player.aim?.place ?? null);
  render.syncWindmills(farms.mills);
  render.syncSeeds(seeds.list);
  render.setWind(wind.angle, wind.strength);
}

// ---- frame loop ---------------------------------------------------------------

// The title sits behind a wide, calm, high view of the whole archipelago: all three isles and
// their landmarks in one frame, the hut only one small part of it.
function titleTick(dt) {
  wind.update(dt, EVENTS.zephyr);
  render.setWind(wind.angle, wind.strength);
  hud.drawVane(wind.angle, wind.strength, false);
  const c = render.camera;
  if (c.fov !== 55) {
    c.fov = 55;
    c.updateProjectionMatrix();
  }
  c.position.set(58, 140, 216);
  c.lookAt(112, 0, 112);
}

let last = performance.now();
function frame(now) {
  const raw = (now - last) / 1000;
  last = now;
  const dt = Math.min(0.05, Math.max(0, raw));

  if (mode === 'play' && (player.locked || staged)) {
    update(dt);
  } else if (mode === 'title') {
    titleTick(dt);
  }

  if (mode === 'play') {
    hud.drawVane(wind.angle, wind.strength, !!events.current?.storm);
  }

  render.flushDirty(2);
  render.setHand(mode === 'play' ? BLOCK[HOTBAR[player.selected]] : null);
  render.update(dt, player);
  // After the player has moved and the camera synced, a staged scene takes the camera over.
  if (stage) stage.tick(dt);
  render.render();

  run.frames += 1;
  if (run.frames === 3) window.__shotReady = true;
  requestAnimationFrame(frame);
}

// ---- staged scenes -------------------------------------------------------------

const stageApi = {
  name: staged,
  player,
  events,
  wind,
  contracts,
  score,
  hearts,
  hud,
  get world() {
    return world;
  },
  get farms() {
    return farms;
  },
  get seeds() {
    return seeds;
  },
  get erosion() {
    return erosion;
  },
  get camera() {
    return render.camera;
  },
  render,
  startRun: () => startRun(false),
  endRun: (why) => endRun(why),
  forceEvent,
  place(x, y, z) {
    placeBlock({ x, y, z });
  },
  breakAt(x, y, z) {
    breakBlock({ x, y, z });
  },
  catchSeed(golden) {
    onCatch({ golden: !!golden });
  },
  debris(x, y, z, id, count = 12) {
    render.debris(x, y, z, BLOCK[id]?.color ?? 0xffffff, count);
  },
  takeUpgrade(id) {
    const def = UPGRADES.find((u) => u.id === id);
    if (!def) return;
    upgrades.take(def, mods, hearts);
    hud.callout(`${def.name} taken`, 'good', 3000);
  },
};

const stage = staged && staged !== 'title' ? createStage(stageApi) : null;

// ---- boot ---------------------------------------------------------------------

buildWorld(seed);
player.attach();
player.spawnAt(world.spawn);
player.syncCamera();
wind.setEventWind(EVENTS.zephyr, true);
render.setAtmosphere(EVENTS.zephyr.sky);
hud.setHotbar(HOTBAR, 0);

$('play-btn').addEventListener('click', () => {
  audio.unlock();
  startRun(false);
});
$('restart-btn').addEventListener('click', () => {
  audio.unlock();
  startRun(true);
});
canvas.addEventListener('click', () => {
  if (mode === 'play' && !player.locked) requestLock();
});
window.addEventListener('resize', () => render.resize());

if (staged) document.body.classList.add('shot');
if (stage) {
  stage.begin();
} else if (staged === 'title') {
  showScreen('title');
}

window.__gale = {
  get mode() {
    return mode;
  },
  get score() {
    return score.total;
  },
  get hearts() {
    return hearts.amount;
  },
  get cycle() {
    return events.cycle;
  },
  get seeds() {
    return run.seedsBanked;
  },
  get placed() {
    return run.placed.size;
  },
  get eventId() {
    return events.current?.id;
  },
  start: () => startRun(true),
  end: (why) => endRun(why ?? 'blown out'),
};

requestAnimationFrame(frame);
