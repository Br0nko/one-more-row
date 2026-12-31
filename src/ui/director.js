import { darkInfo, fuseInfo, pressInfo } from '../core/game.js';
import { DEFEAT_HIT, DEFEAT_TIME, STEP } from './backdrop.js';
import { heatAt, heatOf, HEAT_TIME } from './heat.js';
import { drawHud } from './hud.js';
import { t } from './i18n.js';
import { drawModules, pulseModule } from './modules.js';
import { END_TIME, leftOf, reachOf, slideOf, slideTime, TRAIL_TIME, trailOf } from './motion.js';
import { mark, stepLabel } from './rich.js';
import { settings } from './settings.js';
import { drawStone } from './stone.js';
import { sound } from './sound.js';
import { hideTally, showCrash, showResult, showTally } from './tally.js';
import { dropTimeline, hasSequence, SPEEDS, TIERS } from './timeline.js';

const LAND_SHAKE = 2; // Blockpixel
const SHAKE_TIME = 180; // ms
const FLASH_TIME = 160;
const COUNT_TIME = 300; // Punkteanzeige zählt zum neuen Stand hoch
const BLAST_SHAKE = 4;
const PRESS_SHAKE = 3;
const DEFEAT_SHAKE = 5;
const CALM = matchMedia('(prefers-reduced-motion: reduce)');
const GRAVITY = 0.0004; // Blockpixel pro ms²

/**
 * Spielt Ereignisse der Regeln als Bild und Ton ab. Der Spielstand selbst steht
 * sofort fest; der Regisseur zeigt nur den Weg dorthin und lässt sich jederzeit
 * mit skip() abkürzen.
 */
export function createDirector({ renderer }) {
  let shown = null; // Zustand, der gerade gezeichnet wird
  let hud = null; // angezeigte Zahlen, können dem Zustand hinterherhinken
  let sequence = null; // { timeline, start, next, after, combo, steps, onDone }
  let lit = new Map(); // "x,y" → Zeitpunkt des Zündens
  let dust = [];
  let falling = null; // { moves, start, duration }
  let glow = null; // { cells, start, duration }
  let trail = null; // { lines, color, start }
  let slide = null; // { shifts, start, duration }: Reihen rutschen nach dem Räumen nach
  let ending = null; // { status, start } am Ende der Runde
  let shake = null;
  let flash = null;
  let count = null;
  let frame = 0;
  let last = 0;
  let defeat = null; // { start, burst }, sobald der Boss besiegt ist
  let heat = { from: 0, to: 0, start: 0 }; // Combo-Flamme, siehe heat.js
  let idle = 0; // Takt für Boss und Flamme, solange sonst nichts läuft

  /** Schmückende Bewegung nur, wenn sie erwünscht ist. */
  const lively = () => !CALM.matches && settings.speed !== 'off';

  /** Lässt die Flamme zur Combo wachsen oder erlöschen. */
  function burn(combo) {
    const to = heatOf(combo);
    if (to === heat.to) return;
    const now = performance.now();
    const grown = to > heat.to;
    heat = { from: lively() ? heatAt(heat, now) : to, to, start: now };
    renderer.glow(to, grown);
    if (grown && lively()) addFlare(to, now);
    request();
  }

  const paint = (now) => {
    const ages = new Map([...lit].map(([key, at]) => [key, now - at]));
    const alpha = flash ? flash.alpha * Math.max(0, 1 - (now - flash.start) / FLASH_TIME) : 0;
    let drop = null;
    if (falling) {
      const left = leftOf(now - falling.start, falling.duration);
      drop = new Map(falling.moves.map(({ from, to }) => [String(to), (to[1] - from[1]) * left]));
    }
    const shine = glow && { cells: glow.cells, alpha: Math.max(0, 0.9 * (1 - (now - glow.start) / glow.duration)) };
    const reach = ending ? reachOf(now - ending.start, shown.board.length) : 0;
    renderer.paint(shown, {
      trail: trail && { ...trail, alpha: 0.5 * Math.max(0, 1 - (now - trail.start) / TRAIL_TIME) },
      slide: slide && slide.shifts.map((rows) => rows * leftOf(now - slide.start, slide.duration)),
      dark: ending?.status === 'lost' ? reach : 0,
      beam: ending?.status === 'won' && now - ending.start < END_TIME ? reach : null,
      lit: ages, dust, flash: alpha, whiteHot: settings.flash, drop, glow: shine,
      heat: { level: heatAt(heat, now), time: lively() ? now : null },
      bossTime: settings.bosses && !defeat ? now : null,
      defeat: defeat && now - defeat.start < DEFEAT_TIME ? { from: defeat.start, age: Math.max(0, now - defeat.start) } : null,
    });

    let offset = 0;
    if (shake) {
      const age = now - shake.start;
      if (age < SHAKE_TIME) {
        const sign = Math.floor(age / 30) % 2 ? -1 : 1;
        offset = sign * Math.ceil(shake.size * (1 - age / SHAKE_TIME));
      } else shake = null;
    }
    renderer.shake(offset);
  };

  function startShake(size, now) {
    if (settings.shake) shake = { size, start: now };
  }

  function addDust(cells, now, board) {
    const bottoms = cells.filter(([x, y]) => !cells.some(([a, b]) => a === x && b === y + 1));
    for (const [x, y] of bottoms) {
      if (y >= board.length) continue;
      for (const side of [-1, 1]) {
        dust.push({
          x: x * 16 + 8 + side * 6, y: y * 16 + 14,
          vx: side * (0.02 + Math.random() * 0.04), vy: -0.03 - Math.random() * 0.04,
          until: now + 220 + Math.random() * 120, color: 'mist',
        });
      }
    }
  }

  /** Funken an beiden Rändern, wenn die Combo wächst. */
  function addFlare(level, now) {
    const { cols } = shown.config;
    const height = shown.board.length * 16;
    for (let i = 0; i < level * 5; i++) {
      for (const side of [1, -1]) {
        dust.push({
          x: side > 0 ? 2 : cols * 16 - 2, y: height * (1 - (Math.random() * level) / 5),
          vx: side * (0.03 + Math.random() * 0.09), vy: -0.05 - Math.random() * 0.1,
          until: now + 320 + Math.random() * 260, color: ['pink', 'orange', 'yellow', 'white'][level - 1],
        });
      }
    }
  }

  function addSparks({ x, y, block }, now) {
    for (let i = 0; i < 3; i++) {
      dust.push({
        x: x * 16 + 8, y: y * 16 + 8,
        vx: (Math.random() - 0.5) * 0.16, vy: -0.04 - Math.random() * 0.08,
        until: now + 260 + Math.random() * 160, color: block.color,
      });
    }
  }

  /** Klang, wenn der Boss gerade zugeschlagen hat. */
  function changed(before, after) {
    if (fuseInfo(after)?.off !== (before.fuse ?? fuseInfo(before))?.off) sound.fuse();
    if (after.active && darkInfo(after)?.left === 1) sound.dark();
    if (pressInfo(after)?.rows !== (before.press ?? pressInfo(before))?.rows) {
      sound.press();
      startShake(PRESS_SHAKE, performance.now());
    }
  }

  function settle() {
    const { after, rows, onDone } = sequence;
    sequence = null;
    changed(shown, after);
    lit = new Map();
    falling = glow = null;
    if (rows && lively()) slide = { shifts: slideOf(rows, after.board.length), start: performance.now(), duration: slideTime(rows) };
    shown = after;
    renderer.drawPanels(after);
    drawModules(after);
    drawStone(after);
    onDone();
  }

  function perform(entry, now) {
    switch (entry.type) {
      case 'ignite':
        lit.set(`${entry.x},${entry.y}`, now);
        addSparks(entry, now);
        showTally(entry.points, entry.multi);
        sound.ignite(entry.index, entry.count, sequence.after.combo);
        break;
      case 'step':
        if (entry.step.source === 'combo') {
          hud = { ...hud, combo: sequence.after.combo };
          drawHud(shown, hud);
          burn(hud.combo);
        }
        if (entry.step.source === 'module') pulseModule(entry.step.id);
        showTally(
          entry.step.points, entry.step.multi,
          entry.step.op === 'points' ? 'points' : 'multi', stepLabel(entry.step),
        );
        if (['spin', 'fullClear'].includes(entry.step.source)) sound.special();
        else sound.step(sequence.steps);
        sequence.steps += 1;
        break;
      case 'crash':
        showCrash(entry.duration);
        break;
      case 'impact': {
        const tier = TIERS[entry.tier];
        showResult(entry.result, entry.tier, [
          ...(entry.coins > 0 ? [mark('coins', t('gainCoins', { n: entry.coins })), ' '] : []),
          ...(entry.stones > 0 ? [mark('stones', t('gainStones', { n: entry.stones }))] : []),
        ]);
        entry.gainers.forEach(pulseModule);
        if (entry.coins > 0 || entry.stones > 0) sound.coin();
        sound.impact(entry.tier);
        startShake(tier.shake, now);
        if (settings.flash && tier.flash > 0) flash = { alpha: tier.flash, start: now };
        count = { from: hud.score, to: sequence.after.score, start: now };
        hud = { ...hud, combo: sequence.after.combo };
        burn(hud.combo);
        shown = { ...shown, charge: 0, blasts: 0, drift: 0, waited: sequence.after.waited };
        drawModules(shown);
        break;
      }
      case 'copy':
        shown = { ...shown, board: entry.board };
        glow = { cells: entry.cells, start: now, duration: entry.duration };
        sound.copy();
        break;
      case 'fall':
        shown = { ...shown, board: entry.board, drift: entry.drift };
        drawModules(shown);
        glow = null;
        falling = { moves: entry.moves, start: now, duration: entry.duration };
        if (!entry.whole) sound.sand();
        break;
      case 'fallen':
        falling = null;
        if (entry.whole) sound.land();
        break;
      case 'blast':
        shown = { ...shown, board: entry.board, charge: entry.charge, blasts: entry.blasts };
        glow = null;
        for (const target of entry.blocks) for (let i = 0; i < 2; i++) addSparks(target, now);
        startShake(BLAST_SHAKE, now);
        sound.blast();
        drawModules(shown);
        break;
      case 'settle':
        settle();
        break;
      default: throw new Error(`Unbekannter Schritt: ${entry.type}`);
    }
  }

  function tick(now) {
    frame = 0;
    const dt = Math.min(50, now - last);
    last = now;
    while (sequence && now - sequence.start >= sequence.timeline[sequence.next].at) {
      perform(sequence.timeline[sequence.next++], now);
    }
    if (count) {
      const part = Math.min(1, (now - count.start) / COUNT_TIME);
      hud = { ...hud, score: Math.round(count.from + (count.to - count.from) * part) };
      if (part === 1) count = null;
      drawHud(shown, hud);
    }
    dust = dust.filter((p) => p.until > now);
    for (const p of dust) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += GRAVITY * dt;
    }
    if (flash && now - flash.start > FLASH_TIME) flash = null;
    if (trail && now - trail.start > TRAIL_TIME) trail = null;
    if (slide && now - slide.start > slide.duration) slide = null;
    if (defeat && !defeat.burst && now - defeat.start >= DEFEAT_HIT) {
      defeat.burst = true;
      startShake(DEFEAT_SHAKE, now);
      sound.defeat();
    }
    paint(now);
    const falls = defeat && now - defeat.start < DEFEAT_TIME;
    const flaring = now - heat.start < HEAT_TIME;
    if (sequence || flaring || count || dust.length || shake || flash || trail || slide || falls || (ending && now - ending.start < END_TIME)) request();
  }

  function request() {
    if (frame) return;
    if (!sequence && !count && !dust.length) last = performance.now();
    frame = requestAnimationFrame(tick);
  }

  /** Zeigt einen Zustand ohne Umweg. */
  function show(state) {
    shown = state;
    hud = { score: count ? hud.score : state.score, combo: state.combo };
    renderer.drawPanels(state);
    drawModules(state);
    drawStone(state);
    drawHud(state, hud);
    burn(state.combo);
    paint(performance.now());
  }

  return {
    show,

    /** Bewegt den Boss im Hintergrund, solange das Feld zu sehen ist. */
    animate(visible) {
      clearInterval(idle);
      idle = 0;
      if (!visible) return;
      if (shown) paint(performance.now()); // falls die Option gerade geändert wurde
      idle = setInterval(() => {
        const moving = (shown?.boss && settings.bosses) || (heat.to > 0 && lively());
        if (moving && !frame && !document.hidden) paint(performance.now());
      }, STEP);
    },

    /** Läuft gerade eine Auswertung? */
    get busy() { return sequence !== null; },

    /** Zeigt die Folgen von „fallen lassen“. onDone, sobald der nächste Stein da ist. */
    drop(before, after, events, onDone) {
      const landed = events.find((e) => e.type === 'landed');
      const now = performance.now();
      last = now;
      sound.land();
      slide = null;
      const lines = lively() ? trailOf(landed.cells, landed.distance) : [];
      trail = lines.length ? { lines, color: landed.piece.color, start: now } : null;
      startShake(LAND_SHAKE, now);
      addDust(landed.cells, now, landed.board);
      if (!hasSequence(events)) {
        changed(before, after);
        show(after);
        onDone();
      } else {
        // Feld mit gelandetem Stein, Zahlen noch auf altem Stand
        shown = { ...after, board: landed.board, active: null, charge: before.charge, blasts: before.blasts, drift: before.drift, waited: events.some((e) => e.type === 'cleared') ? before.waited : after.waited, fuse: fuseInfo(before), press: pressInfo(before), dark: darkInfo(before) };
        hud = { score: before.score, combo: before.combo };
        count = null;
        drawHud(shown, hud);
        hideTally();
        const timeline = dropTimeline(events, SPEEDS[settings.speed]);
        sequence = { timeline, start: now, next: 0, after, steps: 0, rows: events.find((e) => e.type === 'cleared')?.rows, onDone };
        paint(now);
      }
      request();
    },

    /** Kürzt die laufende Auswertung ab: nur noch Aufprall, Sprengung und Ergebnis. */
    skip() {
      if (!sequence) return;
      const now = performance.now();
      const rest = sequence.timeline.slice(sequence.next);
      for (const entry of rest) if (['impact', 'blast', 'settle'].includes(entry.type)) perform(entry, now);
      drawHud(shown, hud);
      paint(now);
      request();
    },

    /** Lässt den Boss zerfallen. false, wenn keiner zu sehen ist. */
    defeat() {
      if (!shown?.boss || !settings.bosses) return false;
      defeat = { start: performance.now(), burst: false }; // die Summe bleibt darüber stehen
      request();
      return true;
    },

    /** Rundenende ohne Boss: Nach einem Sieg läuft Licht nach oben, nach einer Niederlage geht das Feld aus. */
    finish(status) {
      if (!lively() || (status === 'won' && !settings.flash)) return;
      ending = { status, start: performance.now() };
      request();
    },

    /** Neue Runde: alle laufenden Effekte verwerfen. */
    reset() {
      cancelAnimationFrame(frame);
      frame = 0;
      sequence = shake = flash = count = falling = glow = defeat = trail = slide = ending = null;
      lit = new Map();
      dust = [];
      heat = { from: 0, to: 0, start: 0 };
      renderer.glow(0);
      renderer.shake(0);
      hideTally();
    },

    /** Nach Größenänderung neu zeichnen. */
    refresh() {
      if (!shown) return;
      renderer.layout(shown);
      renderer.drawPanels(shown);
      paint(performance.now());
    },
  };
}
