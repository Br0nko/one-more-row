import { readLog } from './log.js';
import { progress } from './progress.js';

// Kurze Hinweise im ersten Run, immer nur einer. Jeder verschwindet, sobald man getan hat, was er sagt,
// spätestens nach ein paar Steinen. Welcher dran ist, steht in memory: { seen: [Id], count: Steine seit er da ist }.
const KEY = 'one-more-row.hints';

// Id → nach so vielen Steinen gilt er als gesehen, auch ungenutzt; Reihenfolge = Reihenfolge im Spiel
const PATIENCE = { move: 3, rotate: 3, drop: 1, clear: 12, hold: 4, big: 4, ability: 1 };
export const HINTS = [...Object.keys(PATIENCE), 'shop'];

/** Hinweis für die laufende Runde oder null. */
export function hintFor({ seen }, state) {
  if (state?.status !== 'playing') return null;
  const open = Object.keys(PATIENCE).filter((id) => !seen.includes(id));
  // Der erste Stein mit Fähigkeit geht vor, ohne ihn wartet der Hinweis
  if (open.includes('ability') && state.active?.piece.ability) return 'ability';
  return open.find((id) => id !== 'ability') ?? null;
}

const see = (seen, ...ids) => HINTS.filter((id) => seen.includes(id) || ids.includes(id));

/** Ein Schritt im Spiel: before ist die Runde davor, after danach. */
export function hintStep(memory, before, after, events) {
  const has = (type) => events.some((e) => e.type === type);
  const shown = hintFor(memory, before);
  const done = [];
  if (has('moved')) done.push('move');
  if (has('rotated')) done.push('rotate');
  if (has('held')) done.push('hold');
  if (has('landed')) done.push('drop');
  if (has('cleared')) done.push('clear');
  if (events.some((e) => e.type === 'cleared' && e.rows.length > 1)) done.push('big');
  let count = memory.count + (has('landed') ? 1 : 0);
  if (shown && count >= PATIENCE[shown]) done.push(shown);
  const seen = see(memory.seen, ...done);
  if (hintFor({ seen }, after) !== shown) count = 0;
  return { seen, count };
}

function load() {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY));
    if (Array.isArray(stored)) return see(stored);
  } catch { /* Unlesbares zählt wie nichts */ }
  // Wer schon gespielt hat, braucht keine
  return progress.done.length > 0 || readLog().length > 0 ? HINTS : [];
}

let memory = { seen: load(), count: 0 };

function save(next) {
  const changed = next.seen.length !== memory.seen.length;
  memory = next;
  if (!changed) return;
  try { localStorage.setItem(KEY, JSON.stringify(memory.seen)); } catch { /* gilt nur bis zum Neuladen */ }
}

export const currentHint = (state) => hintFor(memory, state);
export const trackHints = (...step) => save(hintStep(memory, ...step));
export const isOpenHint = (id) => !memory.seen.includes(id);
export const seeHint = (id) => save({ ...memory, seen: see(memory.seen, id) });
/** Option „Hinweise“: von vorn oder keine mehr. */
export const setHints = (on) => save({ seen: on ? [] : HINTS, count: 0 });
export const hintsOn = () => memory.seen.length < HINTS.length;
