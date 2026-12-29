// Bosse als bewegter Hintergrund des Feldes, jeder passend zu seiner Störung.
// Rein, ohne DOM und ohne Zufall: gleiche Zeit, gleiches Bild. Maße in Blockpixeln.
// Alles bleibt blass, damit Steine und Schattenstein gut lesbar sind.

export const STEP = 80; // ms je Bild, absichtlich ruckelig wie am Automaten
export const GHOST = { pixel: 5, width: 60, height: 55 };
const BODY = 0.26;
const EYES = 0.5;

/** Feste „Zufallszahl“ von 0 bis 1 zu einer ganzen Zahl. */
const noise = (n) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const wave = (time, period, size) => Math.round(Math.sin((time / period) * 2 * Math.PI) * size);
const between = (value, low, high) => Math.max(low, Math.min(high, value));

/** Rammt immer wieder die Mauer, dort bröckelt es. */
function wall(time, { width, top, side, lift = 0 }) {
  const cycle = 3600;
  const hit = 2900;
  const at = time % cycle;
  const left = side === 'left';
  const away = at < 2000 ? 14 : at < 2700 ? 14 + ((at - 2000) / 700) * 12 : at < hit ? 26 * (1 - (at - 2700) / 200) : 0;
  const x = Math.round(left ? away : width - GHOST.width - away);
  const y = top - lift + 44 + (at < 2000 ? wave(at, 1000, 2) : 0);
  const marks = [];
  const age = (time - hit + cycle) % cycle;
  if (time >= hit && age < 1500) {
    const round = Math.floor((time - hit) / cycle);
    // Ziegel leuchten beim Aufprall kurz auf
    if (age < 320) marks.push({ x: left ? -16 : width, y, w: 16, h: GHOST.height, color: 'mist', alpha: 0.35 * (1 - age / 320) });
    for (let i = 0; i < 9; i++) {
      const seed = round * 9 + i;
      const inward = 2 + noise(seed) * 6 + (age / 1500) * noise(seed + 500) * 18;
      const size = 2 + Math.floor(noise(seed + 900) * 2);
      marks.push({
        x: Math.round(left ? inward : width - inward - size),
        y: Math.round(y + noise(seed + 200) * GHOST.height + 0.00011 * age * age),
        w: size, h: size, color: i % 2 ? 'steel' : 'orange', alpha: 0.6 * (1 - age / 1500),
      });
    }
  }
  return { ghost: { x, y }, marks };
}

/** Lässt die Lampe über dem Feld ausgehen. Im Dunkeln bleiben nur seine Augen. */
function blackout(time, { width, height, top, flash, lift = 0 }) {
  const at = time % 7000;
  let light = 1;
  if (at >= 3200 && at < 6000) light = 0;
  if (flash && at >= 3200 && at < 4400) light = at < 3600 ? 0.3 : at < 4000 ? 0.8 : 0;
  // ohne Blitze wird es nur langsam dunkel
  if (!flash && at >= 3200 && at < 4400) light = 1 - (at - 3200) / 1200;
  if (at >= 6000) light = (at - 6000) / 1000;
  const middle = width / 2;
  const marks = [];
  const rows = Math.ceil((height - top) / 16);
  for (let i = 0; light > 0 && i < rows; i++) {
    const half = Math.min(middle, 10 + i * 6);
    marks.push({ x: middle - half, y: top + i * 16, w: half * 2, h: 16, color: 'haze', alpha: 0.4 * light * (1 - i / rows) });
  }
  marks.push({ x: middle - 8, y: top, w: 16, h: 3, color: light > 0.5 ? 'white' : 'steel', alpha: 0.3 + 0.3 * light });
  return {
    ghost: {
      x: Math.round(middle - GHOST.width / 2 + wave(time, 9000, 16)), y: top - lift + 46 + wave(time, 2600, 4),
      body: 0.08 + 0.24 * light, eyes: 0.7 - 0.2 * light,
    },
    marks,
  };
}

/** Läuft auf und ab und zieht Münzen aus den Zollreihen ein. */
function toll(time, { width, top, tollRows, lift = 0 }) {
  const room = width - GHOST.width;
  const path = (at) => Math.round((room / 2) * (1 - Math.cos((at / 8000) * 2 * Math.PI)));
  const y = top - lift + 40 - Math.abs(wave(time, 800, 3));
  const marks = [];
  const flight = 1600;
  const every = 800;
  for (let n = Math.max(0, Math.floor((time - flight) / every) + 1); n * every <= time; n++) {
    const part = (time - n * every) / flight;
    const from = { x: 6 + noise(n) * (width - 16), y: tollRows[n % tollRows.length] * 16 + 4 };
    const to = { x: path(n * every + flight) + GHOST.width / 2, y: top - lift + 40 + GHOST.height - 12 };
    const ease = part * part;
    // die Münze dreht sich: mal breit, mal schmal
    const w = Math.floor(time / STEP + n) % 4 === 0 ? 2 : 6;
    const x = from.x + (to.x - from.x) * ease;
    marks.push({
      x: Math.round(between(x, 0, width - 6)) + (6 - w) / 2, y: Math.round(from.y + (to.y - from.y) * ease),
      w, h: 6, color: 'yellow', alpha: 0.65,
    });
  }
  return { ghost: { x: path(time), y }, marks };
}

/** Sprüht Funken und wird unruhiger, je näher der nächste Ausfall rückt. */
function fuse(time, { width, top, left, flash, lift = 0 }) {
  const rage = left === null ? 0 : between((5 - left) / 4, 0, 1);
  const step = Math.floor(time / STEP);
  const jitter = Math.round(rage * 2);
  const x = Math.round((width - GHOST.width) / 2) + (step % 2 ? jitter : -jitter) + wave(time, 5000, 10);
  const y = top - lift + 46 + wave(time, 1800, 3);
  const marks = [];
  for (let i = 0; i < 3 + Math.round(rage * 6); i++) {
    const seed = Math.floor(step / 2) * 11 + i;
    marks.push({
      x: Math.round(between(x - 8 + noise(seed) * (GHOST.width + 16), 0, width - 2)),
      y: Math.round(y - 6 + noise(seed + 300) * (GHOST.height + 16)),
      w: 2, h: 2, color: i % 2 ? 'cyan' : 'white', alpha: 0.6,
    });
  }
  // Entladung zur Seitenwand, nie öfter als zweimal je Sekunde
  const every = Math.round(2400 - rage * 1800);
  const at = time % every;
  if (flash && at < 240) {
    const round = Math.floor(time / every);
    const right = round % 2 === 1;
    let px = right ? x + GHOST.width - 4 : x + 4;
    let py = y + 22;
    for (let i = 0; px > 0 && px < width; i++) {
      const next = right ? Math.min(width, px + 6) : Math.max(0, px - 6);
      const goal = py + Math.round((noise(round * 31 + i) - 0.5) * 18);
      marks.push({ x: Math.min(px, next), y: py, w: Math.abs(next - px), h: 2, color: 'cyan', alpha: 0.6 * (1 - at / 320) });
      marks.push({ x: right ? next - 2 : next, y: Math.min(py, goal), w: 2, h: Math.abs(goal - py) + 2, color: 'cyan', alpha: 0.6 * (1 - at / 320) });
      px = next;
      py = goal;
    }
  }
  return { ghost: { x, y }, marks };
}

/** Wühlt hin und her, Schrott regnet herab. */
function scrap(time, { width, height, top, lift = 0 }) {
  const room = (width - GHOST.width) / 2;
  const marks = [];
  const flight = 2400;
  const every = 600;
  for (let n = Math.max(0, Math.floor((time - flight) / every) + 1); n * every <= time; n++) {
    const part = (time - n * every) / flight;
    const size = 3 + Math.floor(noise(n + 40) * 4);
    marks.push({
      x: Math.round(noise(n) * (width - size)), y: Math.round(top + (height - top - size) * part * part),
      w: size, h: Math.floor(time / STEP + n) % 4 < 2 ? size : 2, color: n % 3 ? 'steel' : 'orange', alpha: 0.55 * (1 - part * 0.6),
    });
  }
  return { ghost: { x: Math.round(room + wave(time, 6000, room * 0.8)), y: top - lift + 42 + Math.abs(wave(time, 700, 3)) }, marks };
}

/** Geht hinter Gitterstäben Streife und lässt den Schlüssel kreisen. */
function warden(time, { width, height, top, lift = 0 }) {
  const room = (width - GHOST.width) / 2;
  const x = Math.round(room + wave(time, 9000, room - 8));
  const y = top - lift + 44 + Math.abs(wave(time, 900, 2));
  const marks = [];
  for (let bar = 8; bar < width; bar += 28) marks.push({ x: bar, y: top, w: 3, h: height - top, color: 'steel', alpha: 0.22 });
  const turn = (time / 1600) * 2 * Math.PI;
  const kx = between(x + GHOST.width / 2 - 3 + Math.round(Math.cos(turn) * 36), 0, width - 8);
  const ky = y + 24 + Math.round(Math.sin(turn) * 12);
  marks.push({ x: kx, y: ky, w: 6, h: 6, color: 'yellow', alpha: 0.6 }, { x: kx + 2, y: ky + 6, w: 2, h: 8, color: 'yellow', alpha: 0.6 });
  marks.push({ x: kx + 4, y: ky + 11, w: 3, h: 2, color: 'yellow', alpha: 0.6 });
  return { ghost: { x, y }, marks };
}

/** Schwebt träge, rostige Tropfen laufen von der Decke. */
function rust(time, { width, height, top, lift = 0 }) {
  const marks = [];
  for (let i = 0; i < 7; i++) {
    const cycle = 4200 + Math.floor(noise(i) * 2400);
    const at = (time + noise(i + 60) * cycle) % cycle;
    const x = Math.round(4 + (i + noise(i + 20) * 0.6) * ((width - 12) / 7));
    const grown = Math.min(at / 1800, 1);
    marks.push({ x, y: top, w: 4, h: Math.round(4 + grown * 18), color: i % 2 ? 'orange' : 'red', alpha: 0.35 });
    if (at > 1800) {
      const fall = (at - 1800) / (cycle - 1800);
      marks.push({ x, y: Math.round(top + 22 + (height - top - 28) * fall * fall), w: 4, h: 6, color: i % 2 ? 'orange' : 'red', alpha: 0.5 * (1 - fall * 0.5) });
    }
  }
  return { ghost: { x: Math.round((width - GHOST.width) / 2 + wave(time, 11000, 18)), y: top - lift + 46 + wave(time, 3800, 4) }, marks };
}

/** Hängt an zwei Kolben unter der Decke und stampft, je näher die nächste Reihe, desto schneller. */
function press(time, { width, top, left, lift = 0 }) {
  const cycle = left === 1 ? 800 : left !== null && left <= 3 ? 1600 : 2400;
  const at = (time % cycle) / cycle;
  const push = Math.round(at < 0.6 ? 14 * (at / 0.6) : at < 0.7 ? 14 * (1 - (at - 0.6) / 0.1) : 0); // langsam ausholen, schnell nach oben
  const x = Math.round((width - GHOST.width) / 2);
  const y = top + Math.max(6, 24 - lift / 2) + push;
  const marks = [10, GHOST.width - 18].map((dx) => ({ x: x + dx, y: top, w: 8, h: y - top, color: 'steel', alpha: 0.4 }));
  if (at >= 0.7 && at < 0.9) {
    for (let i = 0; i < 6; i++) {
      const away = 6 + (at - 0.7) * 90 + noise(i) * 10;
      marks.push({ x: Math.round(between(width / 2 + (i % 2 ? 1 : -1) * (24 + away + i * 2), 0, width - 3)), y: top + 6 + Math.round(noise(i + 9) * 12), w: 3, h: 3, color: 'mist', alpha: 0.5 });
    }
  }
  return { ghost: { x, y }, marks };
}

export const SCENES = { wall, blackout, toll, scrap, warden, rust, press, fuse };

/**
 * Bild eines Bosses zur Zeit now (ms).
 * view: { width, height, top (Beginn des sichtbaren Feldes), side, tollRows, left (Steine bis zum Ausfall oder zur nächsten Reihe der Presse), flash,
 *         lift (so viel höher schwebt der Geist, für das kleine Feld in „So geht's“) }
 * → { ghost: { x, y, blink, body, eyes }, marks: [{ x, y, w, h, color, alpha }] }
 */
export function bossScene(id, now, view) {
  const time = Math.floor(now / STEP) * STEP;
  const { ghost, marks } = SCENES[id](time, view);
  return { ghost: { body: BODY, eyes: EYES, blink: time % 4200 < 160, ...ghost }, marks };
}

// --- Besiegt: kurz getroffen, dann zerfällt er, jeder auf seine Art ----------

export const DEFEAT_HIT = 250; // ms, bis er zerfällt
export const DEFEAT_TIME = 850; // ms insgesamt, bewusst kurz

/** Wohin ein Punkt des Geistes (Spalte i, Zeile r) nach t ms Zerfall geflogen ist. */
const SHARDS = {
  // bröckelt von unten nach oben zu Schutt
  wall: (i, r, t) => {
    const falling = Math.max(0, t - (10 - r) * 22);
    return { dx: (noise(r * 12 + i) - 0.5) * 0.06 * falling, dy: 0.0008 * falling * falling };
  },
  // löst sich im wieder hellen Licht nach oben auf
  blackout: (i, r, t) => ({
    dx: Math.sin(t / 110 + r) * 5 * (t / 600), dy: -(0.03 + noise(r * 12 + i) * 0.1) * t,
  }),
  // zerspringt zu Münzen
  toll: (i, r, t) => ({
    dx: ((i - 5.5) * 0.018 + (noise(r * 12 + i) - 0.5) * 0.06) * t, dy: -(0.08 + noise(i * 11 + r) * 0.14) * t + 0.0006 * t * t,
    color: (i + r) % 3 ? 'yellow' : 'orange',
  }),
  // fällt in groben Stücken auseinander
  scrap: (i, r, t) => {
    const chunk = Math.floor(i / 3) * 5 + Math.floor(r / 3);
    return { dx: (noise(chunk) - 0.5) * 0.12 * t, dy: 0.0004 * t * t * (0.6 + noise(chunk + 30)) - 0.05 * t };
  },
  // die Reihen gleiten auseinander wie ein aufgesperrtes Gitter
  warden: (i, r, t) => ({ dx: (r % 2 ? 1 : -1) * 0.0004 * t * t, dy: 0 }),
  // rieselt von oben her als Rost herunter
  rust: (i, r, t) => {
    const falling = Math.max(0, t - r * 14 - noise(i * 11 + r) * 80);
    return { dx: (noise(r * 12 + i) - 0.5) * 0.03 * falling, dy: 0.0007 * falling * falling, color: (i + r) % 3 ? null : 'orange' };
  },
  // wird platt gedrückt
  press: (i, r, t) => {
    const flat = Math.min(1, t / 260);
    return { dx: (i - 5.5) * 6 * flat * flat, dy: (10 - r) * 4.6 * flat };
  },
  // entlädt sich nach allen Seiten
  fuse: (i, r, t) => {
    const reach = (1 - (1 - t / 600) ** 2) * (8 + noise(r * 12 + i) * 6);
    return { dx: (i - 5.5) * reach, dy: (r - 5) * reach, color: (i + r) % 2 ? 'cyan' : 'white' };
  },
};

/** Ein Punkt des Geistes, age ms nach dem Treffer: { dx, dy, alpha, color } (color null = eigene Farbe). */
export function shard(id, i, r, age) {
  if (age < DEFEAT_HIT) return { dx: Math.floor(age / 40) % 2 ? -3 : 3, dy: 0, alpha: 0.9, color: null };
  const t = Math.min(age, DEFEAT_TIME) - DEFEAT_HIT;
  const part = t / (DEFEAT_TIME - DEFEAT_HIT);
  return { color: null, alpha: 0.9 * Math.min(1, 2 * (1 - part)), ...SHARDS[id](i, r, t) };
}
