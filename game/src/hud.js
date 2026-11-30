// The on-screen readouts: hearts, score / seeds / charge / multiplier, the wind vane and its
// strength bar, the event banner, contracts, hotbar, live callouts and toasts.
import { BLOCK } from './world.js';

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
          `<span class="swatch" style="background:${hex}"></span>` +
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
