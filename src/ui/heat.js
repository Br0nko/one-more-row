// Combo am Feld: Ab Combo 2 brennt an beiden Rändern eine Flamme, je Combo höher und heißer.
// Rein, ohne DOM und ohne Zufall: gleiche Zeit, gleiches Bild. Maße in Blockpixeln.

export const MAX_HEAT = 4;
export const HEAT_TIME = 260; // ms, so lange wächst oder erlischt die Flamme
const COLORS = ['pink', 'orange', 'yellow', 'white'];
const STEP = 80; // ms je Bild, ruckelig wie am Automaten
const PIXEL = 4;

/** 0 ohne Combo, 1 bei Combo 2 … 4 ab Combo 5. */
export const heatOf = (combo) => Math.min(MAX_HEAT, Math.max(0, combo - 1));

/** Farbe der Flamme ab Combo 2. */
export const heatColor = (combo) => COLORS[heatOf(combo) - 1];

/** Zwischenstand von from nach to, age ms nach dem Wechsel. */
export const heatAt = ({ from, to, start }, now) => from + (to - from) * Math.min(1, Math.max(0, now - start) / HEAT_TIME);

const noise = (n) => {
  const x = Math.sin(n * 91.7 + 47.3) * 43758.5453;
  return x - Math.floor(x);
};

/**
 * level: 0 bis MAX_HEAT, auch dazwischen; time: null = steht still und ohne Funken.
 * flames liegen vor den Steinen, aber nur am Rand, embers blass dahinter.
 */
export function heatScene(time, level, { width, height, top }) {
  if (level <= 0) return { flames: [], embers: [] };
  const color = COLORS[Math.ceil(level) - 1];
  const room = height - top;
  const rows = Math.round((room * level) / MAX_HEAT / PIXEL);
  const tick = time === null ? 0 : Math.floor(time / STEP);
  const flames = [];
  for (let i = 0; i < rows; i++) {
    const near = (rows - i) / 6; // zur Spitze hin schmaler
    const w = 1 + Math.round(Math.min(1, near) * (1.5 + 1.5 * noise(i + tick * 13)));
    const mark = { y: height - (i + 1) * PIXEL, w, h: PIXEL, color, alpha: 0.4 + 0.5 * Math.min(1, near) };
    flames.push({ ...mark, x: 0 }, { ...mark, x: width - w });
  }
  if (time === null) return { flames, embers: [] };
  const embers = Array.from({ length: Math.ceil(level) * 5 }, (_, i) => {
    const period = 1800 + noise(i) * 1600;
    const at = time / period + noise(i + 50);
    const part = at % 1;
    const start = noise(i * 7 + Math.floor(at)) * (width - 2);
    const x = start + Math.sin(part * 9 + i) * 4;
    return {
      x: Math.round(Math.max(0, Math.min(width - 2, x))), y: Math.round(height - 2 - part * (room - 2)), w: 2, h: 2, color, alpha: 0.6 * (1 - part),
    };
  });
  return { flames, embers };
}
