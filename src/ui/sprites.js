import { ABILITIES, MODULES } from '../core/effects.js';
import { shard } from './backdrop.js';
import { PALETTE } from './palette.js';
import { ABILITY_SYMBOLS, AWARD_SYMBOLS, COLORS, GROUNDS, MODULE_SYMBOLS, SIGNS } from './symbols.js';

// Nur Blöcke mit Fähigkeit tragen ein Muster: weiß auf dunklem Kern, die Farbe bleibt als Rahmen.
// Blöcke ohne Fähigkeit sind einfarbig, damit man beide sofort unterscheidet.
// Der 16er-Block nimmt das 12er-Bild aus symbols.js, kleine Bilder in Karten und Deck diese gröbere Fassung.
export const ABILITY_MOTIFS = {
  crystal: ['..##..', '.####.', '######', '######', '.####.', '..##..'],
  ember: ['..#...', '..##..', '.###.#', '##.###', '##..##', '.####.'],
  resonance: ['#..#..', '.#..#.', '..#..#', '..#..#', '.#..#.', '#..#..'],
  mirror: ['#....#', '##..##', '######', '######', '##..##', '#....#'],
  bomb: ['....##', '...#..', '.####.', '######', '######', '.####.'],
  sand: ['#.#.#.', '......', '.#.#.#', '......', '######', '######'],
  impact: ['..##..', '..##..', '######', '.####.', '..##..', '######'],
  spark: ['...##.', '..##..', '.####.', '..##..', '.##...', '.#....'],
  wax: ['.#....', '###...', '.#..#.', '...###', '....#.', '......'],
  spring: ['######', '...##.', '.##...', '...##.', '.##...', '######'],
  curse: ['.####.', '######', '#.##.#', '######', '.####.', '.#..#.'],
  lead: ['..##..', '.#..#.', '..##..', '.####.', '######', '######'],
  penny: ['.####.', '##..##', '#.##.#', '#.##.#', '##..##', '.####.'],
  battery: ['..##..', '######', '#....#', '######', '#....#', '######'],
  refill: ['....#.', '...###', '....#.', '###...', '###...', '###...'],
  twin: ['#..#..', '#..#..', '#..#..', '#..#..', '##.##.', '......'],
};

// Arten von Karten im Shop
const SHOP_ICONS = {
  module: { color: 'violet', motif: ['.#..#.', '######', '.####.', '.####.', '######', '.#..#.'] },
  stone: { color: 'cyan', motif: ['......', '..##..', '..##..', '######', '######', '......'] },
  color: { color: 'yellow', motif: ['..##..', '..##..', '.####.', '######', '######', '.####.'] },
  ability: { color: 'green', motif: ['..##..', '######', '.####.', '.####.', '##..##', '......'] },
  remove: { color: 'red', motif: ['#....#', '##..##', '.####.', '.####.', '##..##', '#....#'] },
  copy: { color: 'orange', motif: ['####..', '#..#..', '#.####', '####.#', '..#..#', '..####'] },
};

// Lieferanten: immer derselbe Lkw, auf der Ladefläche das Symbol der Kartenart (6 × 6 ab Punkt 1, 2).
// Dafür reicht die Auflösung der übrigen Symbole nicht, deshalb 16 × 16 und nie kleiner als 32 Pixel zeigen.
const TRUCK = [ // '#' Schwarz, 'o' Weiß
  '................', '########........', '########........', '########.####...',
  '########.#oo##..', '########.#ooo#..', '########.#ooo##.', '########.######.',
  '########.######.', '###############.', '###############.', '..####...####...',
  '..#oo#...#oo#...', '..#oo#...#oo#...', '...##.....##....', '................'];

function drawTruck(kind, cssSize) {
  const { canvas, ctx } = iconCanvas(16, 16, cssSize);
  const { color, motif } = SHOP_ICONS[kind];
  ctx.fillStyle = PALETTE[color];
  ctx.fillRect(0, 0, 16, 16);
  TRUCK.forEach((row, y) => [...row].forEach((c, x) => {
    if (c === '.') return;
    ctx.fillStyle = PALETTE[c === 'o' ? 'white' : 'black'];
    ctx.fillRect(x, y, 1, 1);
  }));
  ctx.fillStyle = PALETTE.white;
  eachPoint(motif, (x, y) => ctx.fillRect(x + 1, y + 2, 1, 1));
  return canvas;
}

// Händler: immer derselbe Marktstand in der Farbe der Spielweise, darunter das Muster ihres Steins.
function drawStall(style, cssSize) {
  const { canvas, ctx } = iconCanvas(16, 16, cssSize);
  const fill = (color, ...rect) => {
    ctx.fillStyle = PALETTE[color];
    ctx.fillRect(...rect);
  };
  fill(GROUNDS.helper.ground, 0, 0, 16, 16);
  fill('black', 1, 6, 14, 9);
  for (let x = 1; x < 15; x += 2) fill(x % 4 === 1 ? GROUNDS[style].ground : style === 'color' ? 'black' : 'white', x, 1, 2, x % 4 === 1 ? 5 : 4);
  fill('mist', 1, 6, 1, 9);
  fill('mist', 14, 6, 1, 9);
  ctx.fillStyle = PALETTE.white;
  const ability = Object.keys(ABILITIES).find((id) => ABILITIES[id].style === style);
  eachPoint(ABILITY_MOTIFS[ability], (x, y) => ctx.fillRect(x + 5, y + 8, 1, 1));
  return canvas;
}

// Geister der Bosse, 12 × 11: '#' Körper, 'o' Weiß, 'x' Schwarz, '-' Schatten
const GHOSTS = {
  wall: { color: 'orange', shade: 'red', motif: [
    '############', '###-###-####', '------------', '#oo#-##oo#-#', '#ox####ox###', '------------',
    '###-xxxx-###', '###-xooxx###', '------------', '##-####-##-#', '##..##..##.#'] },
  blackout: { color: 'steel', shade: 'haze', motif: [
    '....####....', '..########..', '.##########.', '.#xx####xx#.', '############', '#oxo####oxo#',
    '############', '####xxxx####', '###########-', '##-###-###--', '#...##...#..'] },
  toll: { color: 'yellow', shade: 'orange', motif: [
    '...xxxxxx...', '...xxxxxx...', '.xxxxxxxxxx.', '..########..', '.#oo####oo#.', '.#ox####ox#.',
    '############', '##-xoxoxo-##', '############', '#-###--###-#', '#..##..##..#'] },
  scrap: { color: 'mist', shade: 'steel', motif: [
    '..#......#..', '..-......-..', '############', '#oo##--##oo#', '#ox##--##ox#', '############',
    '-##-xxxx-##-', '##xxxxxxxx##', '##x#x##x#x##', '############', '##-##..##-##'] },
  warden: { color: 'blue', shade: 'haze', motif: [
    '..########..', '..###oo###..', 'xxxxxxxxxxxx', '.#oo####oo#.', '.#ox####ox#.', '.##########.',
    '#####xx#####', '#####xx#####', '####xxxx####', '-##########-', '#.##.##.##.#'] },
  rust: { color: 'red', shade: 'wine', motif: [
    '...#####....', '.########-..', '.#########..', '##oo###oo##.', '##ox###ox##-', '#####-#####-',
    '##-########.', '###xxxxx##..', '##########-.', '.##-####.##.', '.#...##...#.'] },
  press: { color: 'violet', shade: 'haze', motif: [
    '------------', '------------', '...######...', '.#oo####oo#.', '.#xo####xo#.', '############',
    '####xxxx####', '###xxxxxx###', '############', '############', '##..####..##'] },
  fuse: { color: 'cyan', shade: 'blue', motif: [
    '#..######..#', '.##########.', '############', '#oo######oo#', '#ox######xo#', '#####xx#####',
    '####xxx#####', '###xxxxxx###', '-#####xxx##-', '--####xx##--', '#.##.##.##.#'] },
};

function eachPoint(motif, draw) {
  motif.forEach((row, y) => [...row].forEach((c, x) => c === '#' && draw(x, y)));
}

function iconCanvas(width, height, cssSize) {
  const dpr = window.devicePixelRatio || 1;
  const scale = Math.max(1, Math.round((cssSize * dpr) / width));
  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  canvas.style.width = `${(width * scale) / dpr}px`;
  canvas.style.height = `${(height * scale) / dpr}px`;
  canvas.className = 'icon';
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d');
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  return { canvas, ctx };
}

// Rostflecken auf Steinen, die sich nicht drehen lassen: [x, y, Breite, Höhe]
const RUST = {
  16: [[0, 8, 5, 5], [0, 12, 9, 3], [9, 0, 6, 3], [12, 0, 3, 7], [6, 5, 3, 2], [10, 10, 2, 2]],
  8: [[0, 4, 3, 3], [5, 0, 2, 4], [4, 0, 1, 1], [3, 6, 1, 1]],
};

/** Zeichnet einen Block; size ist 16 (Feld) oder 8 (Vorschau). */
export function drawBlock(ctx, px, py, { color, ability, mirrored, rusty }, size = 16) {
  const u = size / 8;
  ctx.fillStyle = PALETTE[color];
  ctx.fillRect(px, py, size, size);
  if (rusty) {
    ctx.fillStyle = PALETTE.wine;
    for (const [x, y, w, h] of RUST[size]) ctx.fillRect(px + x, py + y, w, h);
  }
  ctx.fillStyle = PALETTE.black;
  // dunkle Kante rechts und unten trennt Nachbarblöcke
  ctx.fillRect(px + size - 1, py, 1, size);
  ctx.fillRect(px, py + size - 1, size, 1);
  if (ability) {
    ctx.fillRect(px + u, py + u, size - 2 * u, size - 2 * u);
    ctx.fillStyle = PALETTE.white;
    if (size === 16) eachPoint(ABILITY_SYMBOLS[ability], (x, y) => ctx.fillRect(px + 2 + x, py + 2 + y, 1, 1));
    else eachPoint(ABILITY_MOTIFS[ability], (x, y) => ctx.fillRect(px + 1 + x, py + 1 + y, 1, 1));
  }
  if (size === 16) {
    ctx.fillStyle = PALETTE.white;
    ctx.fillRect(px, py, 5, 1);
    ctx.fillRect(px, py, 1, 5);
    if (mirrored) ctx.fillRect(px + 10, py + 13, 5, 2); // Kopie eines Spiegels
  }
}

/** Nur das Symbol einer Fähigkeit, weiß, 12 × 12. */
export function drawSymbol(ctx, ability, px, py) {
  ctx.fillStyle = PALETTE.white;
  eachPoint(ABILITY_SYMBOLS[ability], (x, y) => ctx.fillRect(px + x, py + y, 1, 1));
}

/** Umriss für den Schattenstein, in der Farbe des Steins, mit dem Muster seiner Fähigkeit. */
export function drawGhost(ctx, px, py, { color, ability }) {
  ctx.fillStyle = PALETTE[color];
  ctx.fillRect(px, py, 15, 1);
  ctx.fillRect(px, py + 14, 15, 1);
  ctx.fillRect(px, py, 1, 15);
  ctx.fillRect(px + 14, py, 1, 15);
  if (!ability) return;
  const { globalAlpha } = ctx;
  ctx.globalAlpha = globalAlpha * 0.6;
  eachPoint(ABILITY_SYMBOLS[ability], (x, y) => ctx.fillRect(px + 2 + x, py + 2 + y, 1, 1));
  ctx.globalAlpha = globalAlpha;
}

/** Der Geist eines Bosses als eigene Leinwand, etwa cssSize breit. */
export function createGhost(id, cssSize) {
  const { color, shade, motif } = GHOSTS[id];
  const colors = { '#': color, '-': shade, o: 'white', x: 'black' };
  const { canvas, ctx } = iconCanvas(12, 11, cssSize);
  motif.forEach((row, y) => [...row].forEach((c, x) => {
    if (c === '.') return;
    ctx.fillStyle = PALETTE[colors[c]];
    ctx.fillRect(x, y, 1, 1);
  }));
  return canvas;
}

/** Der Geist blass im Hintergrund, `pixel` Blockpixel je Punkt. blink schließt die Augen. */
export function drawBackGhost(ctx, id, { x, y, body, eyes, blink }, pixel) {
  const { color, shade, motif } = GHOSTS[id];
  motif.forEach((row, r) => [...row].forEach((c, i) => {
    const lid = blink && r >= 3 && r <= 5; // dort liegen bei allen die Augen
    const hat = c === 'x' && r < 3; // schwarz wäre auf dem dunklen Feld unsichtbar
    if (c === '.' || (c === 'x' && !lid && !hat)) return;
    const white = c === 'o' && !lid;
    ctx.globalAlpha = white ? eyes : body;
    ctx.fillStyle = PALETTE[white ? 'white' : hat ? 'mist' : c === '-' ? shade : color];
    ctx.fillRect(x + i * pixel, y + r * pixel, pixel, pixel);
  }));
  ctx.globalAlpha = 1;
}

/** Der besiegte Geist, age ms nach dem Treffer. white: kurz weiß aufleuchten. */
export function drawDefeat(ctx, id, { x, y }, pixel, age, white) {
  const { color, shade, motif } = GHOSTS[id];
  const colors = { '#': color, '-': shade, o: 'white', x: 'black' };
  motif.forEach((row, r) => [...row].forEach((c, i) => {
    if (c === '.') return;
    const part = shard(id, i, r, age);
    ctx.globalAlpha = part.alpha;
    ctx.fillStyle = PALETTE[white ? 'white' : part.color ?? (c === 'x' && r < 3 ? 'steel' : colors[c])]; // Hut wie oben
    ctx.fillRect(Math.round(x + i * pixel + part.dx), Math.round(y + r * pixel + part.dy), pixel, pixel);
  }));
  ctx.globalAlpha = 1;
}

/** Symbol als eigene kleine Leinwand; kind: 'module' | 'ability' | 'shop' */
/** Erfolg: Gold auf Schwarz, der Glanz weiß. */
export function createAward(id, cssSize = 32) {
  const { canvas, ctx } = iconCanvas(14, 14, cssSize);
  ctx.fillStyle = PALETTE.black;
  ctx.fillRect(0, 0, 14, 14);
  AWARD_SYMBOLS[id].forEach((row, y) => [...row].forEach((c, x) => {
    if (c === '.') return;
    ctx.fillStyle = PALETTE[c === 'o' ? 'white' : 'yellow'];
    ctx.fillRect(x + 1, y + 1, 1, 1);
  }));
  return canvas;
}

export function createIcon(kind, id, cssSize = 16) {
  const supplies = kind === 'module' && MODULES[id].supplies;
  if (supplies) return drawTruck(supplies, cssSize);
  if (kind === 'module' && MODULES[id].trades) return drawStall(MODULES[id].trades, cssSize);
  if (kind === 'shop') {
    const { canvas, ctx } = iconCanvas(8, 8, cssSize);
    ctx.fillStyle = PALETTE[SHOP_ICONS[id].color];
    ctx.fillRect(0, 0, 8, 8);
    ctx.fillStyle = PALETTE.black;
    eachPoint(SHOP_ICONS[id].motif, (x, y) => ctx.fillRect(x + 1, y + 1, 1, 1));
    return canvas;
  }
  const { canvas, ctx } = iconCanvas(16, 16, cssSize);
  if (kind === 'ability') {
    ctx.fillStyle = PALETTE.steel;
    ctx.fillRect(0, 0, 16, 16);
    ctx.fillStyle = PALETTE.black;
    ctx.fillRect(1, 1, 14, 14);
    ctx.fillStyle = PALETTE.white;
    eachPoint(ABILITY_SYMBOLS[id], (x, y) => ctx.fillRect(x + 2, y + 2, 1, 1));
    return canvas;
  }
  const { helper, style = 'generic' } = MODULES[id];
  const { ground, ink, shine } = GROUNDS[helper ? 'helper' : style];
  const colors = { '#': ink, o: shine, ...COLORS };
  ctx.fillStyle = PALETTE[ground];
  ctx.fillRect(0, 0, 16, 16);
  MODULE_SYMBOLS[id].forEach((row, y) => [...row].forEach((c, x) => {
    if (c === '.') return;
    ctx.fillStyle = PALETTE[colors[c]];
    ctx.fillRect(x + 2, y + 2, 1, 1);
  }));
  return canvas;
}

/** Zeichen ohne Grund für Knöpfe und Kacheln, etwa cssSize groß. */
export function createSign(id, cssSize = 24, color = 'white') {
  const { canvas, ctx } = iconCanvas(12, 12, cssSize);
  ctx.fillStyle = PALETTE[color];
  eachPoint(SIGNS[id], (x, y) => ctx.fillRect(x, y, 1, 1));
  return canvas;
}
