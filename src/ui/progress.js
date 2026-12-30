import { MODES } from '../core/run.js';
import { decodeProgress, encodeProgress, isOpen, newlyDone, poolFor, TASKS } from '../core/unlocks.js';
import { readLog } from './log.js';

// Fortschritt über alle Runs hinweg: erfüllte Aufgaben und die gewählte Art des Runs.
const KEY = 'one-more-row.progress';
/** Zusätze eines Runs, an oder aus; heißen wie die Option in createRun(). */
export const EXTRAS = ['night'];
const extras = (isOn) => Object.fromEntries(EXTRAS.map((id) => [id, isOn(id)]));

/** Was das Protokoll älterer Runs sicher belegt. */
export function tasksFromLog(runs) {
  const lines = runs.flatMap((r) => r.lines);
  const some = (pattern, check) => lines.some((line) => {
    const match = pattern.exec(line);
    return Boolean(match) && check(Number(match[1]));
  });
  const proofs = {
    stage2: some(/^(\d)-/, (n) => n >= 2) || some(/^1-3 .*: won ()/, () => true),
    combo3: some(/combo (\d+)/, (n) => n >= 3),
    firstWin: runs.some((r) => r.end === 'won'),
    fullWin: runs.some((r) => r.end === 'won' && r.lines.some((line) => line.includes(': won full '))),
    coins12: some(/coins (\d+)$/, (n) => n >= 12),
    closeWin: some(/: won .*stones (\d+)/, (n) => n >= 21),
    smallShape: some(/^shop stone (?:splinter|twig|shortBar|corner)()/, () => true),
  };
  return Object.keys(TASKS).filter((id) => proofs[id]);
}

const OLD_TASKS = 17; // so viele gab es, bevor der Stand ihre Anzahl mitspeicherte

/** Gespeicherte Aufgaben. Für seither neue zählt einmalig, was das Protokoll belegt. */
export function readDone(stored, runs) {
  const ids = Object.keys(TASKS);
  const proven = tasksFromLog(runs);
  if (!Array.isArray(stored?.done)) return proven;
  const fresh = ids.slice(stored.tasks ?? OLD_TASKS);
  return ids.filter((id) => stored.done.includes(id) || (fresh.includes(id) && proven.includes(id)));
}

function load() {
  let stored = null;
  try { stored = JSON.parse(localStorage.getItem(KEY)); } catch { /* Unlesbares zählt als leer */ }
  const done = readDone(stored, readLog());
  return { done, tasks: Object.keys(TASKS).length, mode: Object.hasOwn(MODES, stored?.mode ?? '') ? stored.mode : 'short', ...extras((id) => stored?.[id] === true) };
}

/** Nur über die Funktionen unten ändern. */
export const progress = load();

function change(next) {
  Object.assign(progress, next);
  try { localStorage.setItem(KEY, JSON.stringify(progress)); } catch { /* gilt nur bis zum Neuladen */ }
}
change({});

export const choose = (options) => change(options);

/** Prüft einen Schritt im Run und gibt die neu erfüllten Aufgaben zurück. */
export function trackProgress(run, events) {
  const fresh = newlyDone(progress.done, run, events);
  if (fresh.length > 0) change({ done: [...progress.done, ...fresh] });
  return fresh;
}

/** Optionen für createRun(): gewählte Art und das freigeschaltete Angebot. */
export function runOptions() {
  const free = (id) => isOpen('modes', id, progress.done);
  return { mode: free(progress.mode) ? progress.mode : 'short', ...extras((id) => free(id) && progress[id]), pool: poolFor(progress.done) };
}

/** Vergisst alle Freischaltungen und die gewählte Art des Runs. */
export const resetProgress = () => change({ done: [], mode: 'short', ...extras(() => false) });

export const progressCode = () => encodeProgress(progress.done);

/** Fügt den Stand eines Codes hinzu, vorhandener Fortschritt bleibt. Anzahl neuer Aufgaben oder null. */
export function importCode(code) {
  const done = decodeProgress(code);
  if (!done) return null;
  const fresh = done.filter((id) => !progress.done.includes(id));
  change({ done: [...progress.done, ...fresh] });
  return fresh.length;
}
