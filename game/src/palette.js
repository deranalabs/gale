// One palette for the whole game: blocks, sky, fog, water, particles, glows and the HUD.
// Every colour in GALE is either a value below, a mix of two values below, or a shade of one.
// Hex values are authored in sRGB; the renderer bakes voxel colours in linear space so what
// you read here is what the screen shows on a sunlit face.

export const PALETTE = {
  zenith: 0x2e5c8a,
  horizon: 0xf2b880,
  stormZenith: 0x1b2440,
  stormHorizon: 0x55637d,
  seaDeep: 0x0f4c66,
  seaShallow: 0x2fa3a8,
  foam: 0xeaf7f2,
  moss: 0x5e8c3a,
  sand: 0xd9a86c,
  slate: 0x5b6b7e,
  driftwood: 0xa8663b,
  sailRed: 0xe0603f,
  millCream: 0xf4dfa6,
  lamp: 0xffb43c,
  accent: 0x8fe0d2,
};

// Ink, type and signal colours for the HUD and screens: all derived from the palette world.
export const UI = {
  ink: 0x08131c,
  panel: 0x0a1722,
  text: 0xf2f8fb,
  dim: 0xa9c2cf,
  warn: 0xff8a5c,
  heart: 0xff5f74,
  good: 0x9ee08a,
};

// A few named derived colours so no file has to invent a hex of its own.
export const DERIVED = {
  woodDark: mix(PALETTE.driftwood, PALETTE.ink ?? UI.ink, 0.34),
  stone: mix(PALETTE.slate, PALETTE.stormZenith, 0.2),
  stoneDark: mix(PALETTE.slate, UI.ink, 0.42),
  glass: mix(PALETTE.accent, PALETTE.foam, 0.4),
  breakweave: mix(PALETTE.moss, PALETTE.millCream, 0.34),
  seaMid: mix(PALETTE.seaShallow, PALETTE.seaDeep, 0.55),
  path: mix(PALETTE.sand, PALETTE.driftwood, 0.28),
  cloud: mix(PALETTE.foam, PALETTE.millCream, 0.5),
  cloudStorm: mix(PALETTE.stormHorizon, PALETTE.foam, 0.22),
  leaf: mix(PALETTE.moss, PALETTE.accent, 0.18),
  leafDark: mix(PALETTE.moss, PALETTE.stormZenith, 0.25),
};

export function rgb(hex) {
  return [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
}

export function css(hex, alpha = 1) {
  const [r, g, b] = rgb(hex);
  const rr = Math.round(r * 255);
  const gg = Math.round(g * 255);
  const bb = Math.round(b * 255);
  return alpha >= 1 ? `#${hex.toString(16).padStart(6, '0')}` : `rgba(${rr}, ${gg}, ${bb}, ${alpha})`;
}

export function mix(a, b, t) {
  const k = Math.max(0, Math.min(1, t));
  const ar = (a >> 16) & 255;
  const ag = (a >> 8) & 255;
  const ab = a & 255;
  const br = (b >> 16) & 255;
  const bg = (b >> 8) & 255;
  const bb = b & 255;
  return (
    (Math.round(ar + (br - ar) * k) << 16) |
    (Math.round(ag + (bg - ag) * k) << 8) |
    Math.round(ab + (bb - ab) * k)
  );
}

export function scale(hex, f) {
  const r = Math.min(255, Math.round(((hex >> 16) & 255) * f));
  const g = Math.min(255, Math.round(((hex >> 8) & 255) * f));
  const b = Math.min(255, Math.round((hex & 255) * f));
  return (r << 16) | (g << 8) | b;
}

// sRGB -> linear, for baked vertex colours (three.js then encodes the frame back to sRGB).
export function linear(hex) {
  const conv = (v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return [conv((hex >> 16) & 255), conv((hex >> 8) & 255), conv(hex & 255)];
}

// The HUD reads its colours from the same palette: one place to retune the whole game.
export function applyCssVars(root = document.documentElement) {
  const vars = {
    '--ink': css(UI.ink),
    '--panel': css(UI.panel, 0.8),
    '--panel-solid': css(UI.panel),
    '--line': css(mix(UI.dim, PALETTE.accent, 0.35), 0.3),
    '--text': css(UI.text),
    '--dim': css(UI.dim),
    '--accent': css(PALETTE.accent),
    '--warn': css(UI.warn),
    '--good': css(UI.good),
    '--heart': css(UI.heart),
    '--horizon': css(PALETTE.horizon),
    '--sand': css(PALETTE.sand),
    '--cream': css(PALETTE.millCream),
    '--sea': css(PALETTE.seaShallow),
    '--deep': css(PALETTE.seaDeep),
    '--zenith': css(PALETTE.zenith),
    '--moss': css(PALETTE.moss),
  };
  for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
}
