// Übersetzt die Ereignisse eines abgelegten Steins in einen Zeitplan. Reine Funktion ohne DOM,
// damit sich der Ablauf testen lässt. Zeiten in ms, Einstieg ist dropTimeline().

export const SPEEDS = { normal: 1, fast: 0.45, off: 0 };

// Abstufung großer Treffer: Stillstand (ms), Wackeln (Blockpixel), Blitz (Deckkraft)
export const TIERS = [
  { from: 0, freeze: 40, shake: 2, flash: 0 },
  { from: 160, freeze: 90, shake: 3, flash: 0.25 },
  { from: 360, freeze: 140, shake: 4, flash: 0.4 },
  { from: 640, freeze: 200, shake: 6, flash: 0.6 },
];

export const tierOf = (result) => TIERS.findLastIndex(({ from }) => result >= from);

const IGNITE_EACH = 32;
const IGNITE_MAX = 800; // Obergrenze für alle Blöcke zusammen
const STEP = 260; // lang genug, um den Namen zu lesen
const STEPS_MAX = 1300; // Obergrenze für alle Rechenschritte zusammen
const CRASH = 170;

/**
 * ignite: ein Block zündet; points/multi sind der Zwischenstand
 * step:   ein weiterer Rechenschritt (Fähigkeit, Combo, Modul)
 * crash:  Punkte und Multi laufen aufeinander zu
 * impact: Aufprall mit Ergebnis; coins/stones: was die Räumung sonst noch einbringt, gainers: Module, die das geben
 * settle: Reihen sind weg, der nächste Stein ist da
 */
export function clearTimeline(event, speed = 1) {
  const { blocks, rows, steps, result, tollRows = [], coins = 0, stones = 0, gainers = [] } = event;
  const impact = { type: 'impact', result, tier: tierOf(result), coins, stones, gainers };
  if (speed === 0) return [{ at: 0, ...impact }, { at: 0, type: 'settle' }];

  const timeline = [];
  const base = steps.find((s) => s.source === 'blocks').value;
  const perRow = blocks.length / rows.length;
  const each = Math.min(IGNITE_EACH, IGNITE_MAX / blocks.length);
  const ordered = [...blocks].sort((a, b) => b.y - a.y || a.x - b.x); // von unten nach oben
  let at = 0;
  let paid = 0; // Zollreihen und Schrott geben keine Punkte
  const pays = ({ y, block }) => !tollRows.includes(y) && !block.scrap;
  const free = blocks.filter(pays).length;
  ordered.forEach(({ x, y, block }, index) => {
    if (pays({ y, block })) paid += 1;
    timeline.push({
      at, type: 'ignite', x, y, block, index, count: blocks.length,
      points: free ? Math.round((base * paid) / free) : 0,
      multi: Math.floor((index + 1) / perRow),
    });
    at += each;
  });
  at += 90;
  const extra = steps.filter(({ source }) => source !== 'blocks' && source !== 'rows');
  for (const step of extra) {
    timeline.push({ at, type: 'step', step });
    at += Math.min(STEP, STEPS_MAX / extra.length);
  }
  timeline.push({ at, type: 'crash', duration: CRASH * speed });
  at += CRASH;
  timeline.push({ at, ...impact });
  at += TIERS[impact.tier].freeze;
  timeline.push({ at, type: 'settle' });
  return timeline.map((entry) => ({ ...entry, at: entry.at * speed }));
}

const COPY = 260;
const FALL_ROW = 45; // je Reihe, die ein Sandblock fällt
const FALL_MAX = 320;
const BLAST = 280;

/** Rieselt, kopiert, räumt oder sprengt der Stein etwas? */
export const hasSequence = (events) =>
  events.some(({ type }) => ['copied', 'fell', 'cleared', 'blasted'].includes(type));

/**
 * Der ganze Ablauf nach dem Landen: copy → blast → fall → fallen → Räumung → settle.
 * Einträge mit `board` zeigen ab dann dieses Feld.
 */
export function dropTimeline(events, speed = 1) {
  const timeline = [];
  let at = 0;
  const add = (entry, duration = 0) => {
    timeline.push({ at, ...entry });
    at += duration * speed;
  };
  for (const event of events) {
    if (event.type === 'copied') {
      add({ type: 'copy', cells: event.cells, board: event.board, duration: COPY * speed }, COPY);
    } else if (event.type === 'fell') {
      const rows = Math.max(...event.moves.map(({ from, to }) => to[1] - from[1]));
      const duration = Math.min(FALL_MAX, 80 + rows * FALL_ROW);
      add({ type: 'fall', moves: event.moves, board: event.board, whole: event.whole, drift: event.drift, duration: duration * speed }, duration);
      add({ type: 'fallen', whole: event.whole });
    } else if (event.type === 'cleared') {
      const start = at;
      const part = clearTimeline(event, speed);
      for (const entry of part.slice(0, -1)) timeline.push({ ...entry, at: start + entry.at });
      at = start + part.at(-1).at;
    } else if (event.type === 'blasted') {
      add({ type: 'blast', blocks: event.blocks, charge: event.charge, blasts: event.blasts, board: event.board }, BLAST);
    }
  }
  add({ type: 'settle' });
  return timeline;
}
