// The on-screen readouts: hearts, score / seeds / charge / multiplier, the wind vane and its
// strength bar, the event banner, contracts, hotbar, live callouts and toasts.
import { BLOCK } from './world.js';
import { TILES, tileHash, tilePixel, tileFor } from './render.js';
import { PALETTE } from './palette.js';

// Hotbar icon: a small isometric cube of the block, its three faces drawn from the block atlas.
const iconCache = new Map();
function blockIcon(def) {
  if (iconCache.has(def.id)) return iconCache.get(def.id);
  const c = document.createElement('canvas');
  c.width = c.height = 30;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  const rgb = [(def.color >> 16) & 255, (def.color >> 8) & 255, def.color & 255];
  const faces = [
    [[0, 1, 0], def.glow ? 1.15 : 1.08, [12, -6.5, 12, 6.5, 3, 8.5]],
    [[-1, 0, 0], def.glow ? 1 : 0.8, [12, 6.5, 0, 13, 3, 8.5]],
    [[0, 0, 1], def.glow ? 0.92 : 0.62, [12, -6.5, 0, 13, 15, 15]],
  ];
  for (const [n, shade, m] of faces) {
    const t = tileFor(def, { n });
    const tile = document.createElement('canvas');
    tile.width = tile.height = 16;
    const tg = tile.getContext('2d');
    const img = tg.createImageData(16, 16);
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const px = tilePixel(TILES[t], x, y, tileHash(x, y, t + 1));
        const o = ((15 - y) * 16 + x) * 4;
        for (let k = 0; k < 3; k++) img.data[o + k] = Math.min(255, rgb[k] * px[k] * shade);
        img.data[o + 3] = 255;
      }
    }
    tg.putImageData(img, 0, 0);
    g.setTransform(m[0] / 16, m[1] / 16, m[2] / 16, m[3] / 16, m[4], m[5]);
    g.drawImage(tile, 0, 0);
  }
  const url = c.toDataURL();
  iconCache.set(def.id, url);
  return url;
}

const HEART_PATH = 'M12 21.2S2.4 15 2.4 8.7A5.6 5.6 0 0 1 12 4.9a5.6 5.6 0 0 1 9.6 3.8c0 6.3-9.6 12.5-9.6 12.5z';

export function createHud(doc) {
  const $ = (id) => doc.getElementById(id);
  const el = {
    hud: $('hud'),
    score: $('stat-score'),
    seeds: $('stat-seeds'),
    seedsNote: $('stat-seeds-note'),
    charge: $('stat-charge'),
    chargeNote: $('stat-charge-note'),
    mult: $('stat-mult'),
    multNote: $('stat-mult-note'),
    eventName: $('event-name'),
    eventClock: $('event-clock'),
    eventThreat: $('event-threat'),
    cycleLine: $('cycle-line'),
    vane: $('vane'),
    strengthFill: $('strength-fill'),
    strengthLabel: $('strength-label'),
    hearts: $('hearts'),
    callouts: $('callouts'),
    contractRows: $('contract-rows'),
    hotbar: $('hotbar'),
    toast: $('toast'),
    hint: $('hint'),
    crosshair: $('crosshair'),
  };

  const vctx = el.vane.getContext('2d');
  const cache = { hearts: '', stats: '', hotbar: '', contracts: '', event: '' };
  const timers = new WeakMap();

  el.vane.width = 132;
  el.vane.height = 132;

  function setText(node, value) {
    if (node && node.textContent !== value) node.textContent = value;
  }

  const h = {};

  h.setHearts = function setHearts(count, max) {
    const key = `${count}/${max}`;
    if (cache.hearts === key) return;
    cache.hearts = key;
    const parts = [];
    for (let i = 0; i < max; i++) {
      const full = i < count;
      parts.push(
        `<span class="heart" style="opacity:${full ? 1 : 0.3}">` +
          `<svg viewBox="0 0 24 23" aria-hidden="true"><path d="${HEART_PATH}" ` +
          `fill="${full ? 'var(--heart)' : 'none'}" stroke="var(--heart)" stroke-width="1.6"/></svg></span>`,
      );
    }
    el.hearts.innerHTML = parts.join('');
  };

  h.setStats = function setStats({ score, seeds, seedsNote, charge, chargeNote, mult, multNote }) {
    const key = `${score}|${seeds}|${seedsNote}|${charge}|${chargeNote}|${mult}|${multNote}`;
    if (cache.stats === key) return;
    cache.stats = key;
    setText(el.score, String(score));
    setText(el.seeds, String(seeds));
    setText(el.seedsNote, seedsNote);
    setText(el.charge, charge);
    setText(el.chargeNote, chargeNote);
    setText(el.mult, mult);
    setText(el.multNote, multNote);
  };

  h.setEvent = function setEvent(event, clockText, cycle, threatText) {
    const key = `${event?.id}|${clockText}|${cycle}|${threatText}`;
    if (cache.event === key) return;
    cache.event = key;
    if (event) {
      setText(el.eventName, event.name);
      el.eventName.style.color = event.accent;
      setText(el.eventClock, clockText);
      setText(el.eventThreat, threatText ?? event.live);
      el.eventThreat.style.color = event.storm ? 'var(--warn)' : 'var(--accent)';
    }
    setText(el.cycleLine, `CYCLE ${cycle}`);
  };

  h.setProgress = function setProgress(p) {
    setText(document.getElementById('pg-isles'), `${p.isles}/${p.islesTotal}`);
    setText(document.getElementById('pg-winds'), `${p.winds}/${p.windsTotal}`);
    setText(document.getElementById('pg-storms'), String(p.storms));
    setText(document.getElementById('pg-best'), String(p.best));
    setText(document.getElementById('pg-boons'), `${p.boons}/8`);
  };

  h.setWind = function setWind(wind) {
    el.strengthFill.style.width = `${Math.round(wind.strength * 100)}%`;
    el.strengthFill.style.background = wind.strength > 0.72 ? 'var(--warn)' : 'var(--accent)';
    el.strengthLabel.textContent = `${wind.tierLabel()} ${Math.round(wind.speedMps)} m/s`;
  };

  // Sea chart: the nine isles from above, found ones in colour with their landmark glyph,
  // unfound ones as grey shapes with a question mark, the player and the live wind on top.
  const chart = document.getElementById('chart-map');
  const cctx = chart ? chart.getContext('2d') : null;
  let chartLand = null;
  let chartKey = '';
  h.drawChart = function drawChart(world, player, windAngle) {
    if (!cctx || !world) return;
    const size = chart.width;
    const W = 256;
    const k = size / W;
    const found = world.islands.map((i) => (i.discovered ? 1 : 0)).join('');
    if (found !== chartKey) {
      chartKey = found;
      const img = cctx.createImageData(size, size);
      for (let py = 0; py < size; py++) {
        for (let px = 0; px < size; px++) {
          const x = Math.floor(px / k);
          const z = Math.floor(py / k);
          const h = world.heightAt(x, z);
          const isle = world.islandOf(x, z);
          let c = [11, 58, 92];
          if (h > 13) {
            if (isle < 0) c = [86, 96, 126];
            else if (world.islands[isle].discovered) c = h > 16 ? [95, 168, 58] : [240, 194, 122];
            else c = [70, 86, 104];
          } else if (h > 9) c = [22, 120, 140];
          const o = (py * size + px) * 4;
          img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = 255;
        }
      }
      chartLand = img;
    }
    cctx.putImageData(chartLand, 0, 0);
    cctx.font = '800 11px "Avenir Next", "Segoe UI", Arial, sans-serif';
    cctx.textAlign = 'center';
    cctx.textBaseline = 'middle';
    for (const isle of world.islands) {
      const x = isle.cx * k;
      const y = isle.cz * k;
      if (isle.discovered) {
        cctx.fillStyle = '#ffb02e';
        cctx.beginPath();
        cctx.moveTo(x, y - 4); cctx.lineTo(x + 4, y); cctx.lineTo(x, y + 4); cctx.lineTo(x - 4, y);
        cctx.closePath();
        cctx.fill();
      } else {
        cctx.fillStyle = 'rgba(242, 248, 251, 0.85)';
        cctx.fillText('?', x, y);
      }
    }
    const px = player.x * k;
    const py = player.z * k;
    cctx.strokeStyle = '#f2fffb';
    cctx.lineWidth = 2;
    cctx.beginPath();
    cctx.moveTo(px, py);
    cctx.lineTo(px - Math.sin(player.yaw) * 9, py - Math.cos(player.yaw) * 9);
    cctx.stroke();
    cctx.fillStyle = '#f2fffb';
    cctx.beginPath();
    cctx.arc(px, py, 3.2, 0, Math.PI * 2);
    cctx.fill();
    cctx.save();
    cctx.translate(size - 16, 16);
    cctx.rotate(Math.PI - windAngle);
    cctx.fillStyle = '#6ff0dc';
    cctx.beginPath();
    cctx.moveTo(0, -10); cctx.lineTo(6, 6); cctx.lineTo(0, 2); cctx.lineTo(-6, 6);
    cctx.closePath();
    cctx.fill();
    cctx.restore();
    setText(document.getElementById('chart-count'), `${world.islands.filter((i) => i.discovered).length}/${world.islands.length}`);
  };

  // Keeper dialogue: a portrait drawn from the keeper's colours, name and role, the line typed out.
  const talk = document.getElementById('talk');
  const face = document.getElementById('talk-face');
  let talkTimer = 0;
  let typeTimer = 0;
  const css = (hex) => `#${hex.toString(16).padStart(6, '0')}`;
  h.say = function say(keeper, line, kind) {
    if (!talk || !keeper) return;
    const f = face.getContext('2d');
    const px = (x, y, w, hh, hex) => { f.fillStyle = css(hex); f.fillRect(x * 6, y * 6, w * 6, hh * 6); };
    px(0, 0, 8, 8, PALETTE.stormZenith);
    px(1, 1, 6, 6, PALETTE.sand);
    px(1, 1, 6, 2, PALETTE[keeper.hair] ?? PALETTE.driftwood);
    px(1, 3, 1, 2, PALETTE[keeper.hair] ?? PALETTE.driftwood);
    px(6, 3, 1, 2, PALETTE[keeper.hair] ?? PALETTE.driftwood);
    px(2, 4, 1, 1, PALETTE.stormZenith);
    px(5, 4, 1, 1, PALETTE.stormZenith);
    px(0, 7, 8, 1, PALETTE.sailRed);
    setText(document.getElementById('talk-who'), keeper.name);
    setText(document.getElementById('talk-role'), kind === 'done' ? 'deed done' : keeper.role);
    const out = document.getElementById('talk-line');
    let n = 0;
    clearInterval(typeTimer);
    typeTimer = setInterval(() => {
      n += 2;
      out.textContent = `“${line.slice(0, n)}${n >= line.length ? '”' : ''}`;
      if (n >= line.length) clearInterval(typeTimer);
    }, 24);
    talk.classList.add('on');
    clearTimeout(talkTimer);
    talkTimer = setTimeout(() => talk.classList.remove('on'), 6500);
  };

  // Quest tracker: the tale, Bell Shards found, and the deed the nearest open quest wants.
  const quest = document.getElementById('quest');
  h.setQuest = function setQuest(t) {
    if (!quest) return;
    const key = `${t.shards}|${t.who}|${t.goal}|${t.have}|${t.open}`;
    if (cache.quest === key) return;
    cache.quest = key;
    const count = t.need ? ` <b>${t.have}/${t.need}</b>` : '';
    const more = t.open > 1 ? `<div class="q-more">+${t.open - 1} more open</div>` : '';
    quest.innerHTML =
      `<div class="q-head">${t.title}<span>BELL SHARDS <b>${t.shards}/7</b></span></div>` +
      (t.who ? `<div class="q-who">${t.who}</div>` : '') +
      `<div class="q-goal">${t.goal}${count}</div>${more}`;
  };

  // Chapter card: letterbox bars and a title, like a film's chapter break.
  const chapter = document.getElementById('chapter');
  let chapterTimer = 0;
  h.chapter = function showChapter(ch) {
    if (!chapter || !ch) return;
    setText(document.getElementById('ch-name'), ch.name);
    setText(document.getElementById('ch-line'), ch.line);
    chapter.classList.add('on');
    clearTimeout(chapterTimer);
    chapterTimer = setTimeout(() => chapter.classList.remove('on'), 3600);
  };

  // Compass: up is north (-Z); the needle points where the wind blows toward.
  h.drawVane = function drawVane(angle, strength, storm) {
    const c = vctx;
    const size = 132;
    const cx = size / 2;
    const cy = size / 2;
    const r = 54;
    c.clearRect(0, 0, size, size);

    c.beginPath();
    c.arc(cx, cy, r, 0, Math.PI * 2);
    c.fillStyle = 'rgba(7, 15, 23, 0.62)';
    c.fill();
    c.lineWidth = 2;
    c.strokeStyle = storm ? 'rgba(255,154,106,0.75)' : 'rgba(127,227,212,0.6)';
    c.stroke();

    c.strokeStyle = 'rgba(210,235,245,0.4)';
    c.lineWidth = 1.5;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const inner = i % 2 === 0 ? r - 12 : r - 6;
      c.beginPath();
      c.moveTo(cx + Math.sin(a) * inner, cy - Math.cos(a) * inner);
      c.lineTo(cx + Math.sin(a) * (r - 1), cy - Math.cos(a) * (r - 1));
      c.stroke();
    }

    c.fillStyle = 'rgba(220,240,247,0.8)';
    c.font = '700 9px "Avenir Next", "Segoe UI", Arial, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('N', cx, cy - r + 7);
    c.fillText('E', cx + r - 7, cy);
    c.fillText('S', cx, cy + r - 7);
    c.fillText('W', cx - r + 7, cy);

    // arrow: canvas up is -Z, so a wind blowing to +Z points down
    c.save();
    c.translate(cx, cy);
    c.rotate(Math.PI - angle);
    c.beginPath();
    c.moveTo(0, -38);
    c.lineTo(9, -14);
    c.lineTo(2.5, -16);
    c.lineTo(2.5, 26);
    c.lineTo(-2.5, 26);
    c.lineTo(-2.5, -16);
    c.lineTo(-9, -14);
    c.closePath();
    c.fillStyle = storm ? '#ffb066' : '#7fe3d4';
    c.fill();
    c.restore();

    c.beginPath();
    c.arc(cx, cy, 4, 0, Math.PI * 2);
    c.fillStyle = '#eaf6fa';
    c.fill();

    // strength as a small arc at the top
    c.beginPath();
    c.arc(cx, cy, r - 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, Math.min(1, strength)));
    c.strokeStyle = storm ? '#ffb066' : '#7fe3d4';
    c.lineWidth = 3;
    c.stroke();
  };

  h.callout = function callout(text, kind = '', ttl = 2600) {
    const div = doc.createElement('div');
    div.className = `callout ${kind}`;
    div.innerHTML = text;
    el.callouts.appendChild(div);
    while (el.callouts.children.length > 4) el.callouts.firstElementChild.remove();
    const t = window.setTimeout(() => div.remove(), ttl);
    timers.set(div, t);
  };

  h.clearCallouts = function clearCallouts() {
    el.callouts.innerHTML = '';
  };

  h.toast = function toast(text, ttl = 2200) {
    el.toast.textContent = text;
    el.toast.classList.add('show');
    window.clearTimeout(h._toastTimer);
    h._toastTimer = window.setTimeout(() => el.toast.classList.remove('show'), ttl);
  };

  h.setHotbar = function setHotbar(hotbar, selected) {
    const key = `${hotbar.join(',')}|${selected}`;
    if (cache.hotbar === key) return;
    cache.hotbar = key;
    el.hotbar.innerHTML = hotbar
      .map((id, i) => {
        const def = BLOCK[id];
        const hex = `#${(def?.color ?? 0x888888).toString(16).padStart(6, '0')}`;
        return (
          `<div class="slot ${i === selected ? 'sel' : ''}">` +
          `<span class="key">${i + 1}</span>` +
          `<span class="swatch" style="background:${hex} url(${blockIcon(def)}) center / 100% no-repeat"></span>` +
          `<span class="nm">${def?.name ?? ''}</span></div>`
        );
      })
      .join('');
  };

  h.setContracts = function setContracts(list) {
    const key = list.map((c) => `${c.id}:${c.state}:${Math.floor(c.progress)}`).join('|');
    if (cache.contracts === key) return;
    cache.contracts = key;
    el.contractRows.innerHTML = list
      .map((c) => {
        const box = c.state === 'met' ? '✓' : c.state === 'failed' ? '×' : '';
        return (
          `<div class="contract ${c.state}">` +
          `<span class="box">${box}</span>` +
          `<span class="ctext">${c.text}</span>` +
          `<span class="reward">+${c.reward}</span></div>`
        );
      })
      .join('');
  };

  h.setHint = function setHint(html) {
    if (el.hint.innerHTML !== html) el.hint.innerHTML = html;
  };

  h.showHud = function showHud(on) {
    el.hud.classList.toggle('hidden', !on);
  };

  h.el = el;
  return h;
}
