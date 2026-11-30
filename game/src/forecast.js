// The HUD forecast: the next two winds, their countdown, and what each one threatens, so the
// player can decide whether to build, farm, shelter or glide before it arrives.

export function formatClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function createForecast(el) {
  let last = '';

  return {
    render(rows) {
      const key = rows.map((r) => `${r.def.id}|${Math.ceil(r.seconds)}`).join('|');
      if (key === last) return;
      last = key;
      el.innerHTML = rows
        .map(
          (r) =>
            `<div class="fc-row">` +
            `<span class="fc-name" style="color:${r.def.accent}">${r.def.name}</span>` +
            `<span class="fc-time" style="color:${r.def.storm ? 'var(--warn)' : 'var(--accent)'}">${formatClock(r.seconds)}</span>` +
            `<span class="fc-threat">${r.def.threat}</span>` +
            `</div>`,
        )
        .join('');
    },
  };
}
