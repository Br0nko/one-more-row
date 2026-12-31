import { leadingStyles, PLAYSTYLES } from '../core/effects.js';
import { readLog } from './log.js';

// Statistik über alle Runs hinweg, nur in diesem Browser. Zählt mit, ändert aber nie etwas am Spiel.
const KEY = 'one-more-row.stats';
export const RECORDS = ['furthest', 'bestClear', 'bestRound', 'bestCombo'];
export const COMBOS = ['combo2', 'combo3', 'combo4', 'combo5']; // nach erreichter Länge, combo5 heißt 5 und mehr
const COUNTS = ['runs', 'wins', ...RECORDS, 'rows', 'fullClears', 'spins', ...COMBOS, 'time'];
const PAUSE = 120000; // ms, so viel Bedenkzeit zählt höchstens zur Spielzeit

/** base: Stand zu Beginn des laufenden Runs, damit am Ende neue Rekorde auffallen. */
export const emptyStats = () => ({ ...Object.fromEntries(COUNTS.map((id) => [id, 0])), styles: {}, base: null });

const comboId = (combo) => (combo > 1 ? `combo${Math.min(combo, 5)}` : null);

/** Ein Schritt im Run: before und after sind der Run davor und danach. */
export function countStep(stats, before, after, events = []) {
  const next = { ...stats };
  const raise = (id, value) => { next[id] = Math.max(next[id], value); };
  for (const { type, rows, combo, result, steps } of events) {
    if (type !== 'cleared') continue;
    next.rows += rows.length;
    raise('bestClear', result);
    raise('bestCombo', combo);
    // Jede Combo zählt einmal, mit ihrer Länge: Wächst sie, rückt sie ein Feld weiter
    const from = comboId(before.current.combo);
    if (from) next[from] = Math.max(0, next[from] - 1);
    if (comboId(combo)) next[comboId(combo)] += 1;
    if (steps.some(({ source }) => source === 'fullClear')) next.fullClears += 1;
    if (steps.some(({ source }) => source === 'spin')) next.spins += 1;
  }
  if (before.phase === 'round' && after.phase !== 'round') {
    raise('bestRound', after.current.score);
    raise('furthest', after.stage + 1);
    if (after.phase !== 'reward' && !after.endless) next.runs += 1; // Endlos zählte schon als Sieg
    if (after.phase === 'won') {
      next.wins += 1;
      next.styles = { ...next.styles };
      for (const style of leadingStyles(after.modules, after.deck)) next.styles[style] = (next.styles[style] ?? 0) + 1;
    }
  }
  return next;
}

/** Spielzeit seit der letzten Eingabe: Pausen zählen nur bis PAUSE. */
export const addTime = (stats, gap) => ({ ...stats, time: stats.time + Math.round(Math.min(PAUSE, Math.max(0, gap))) });

/** Millisekunden als ganze Stunden und Minuten. */
export const hoursOf = (time) => ({ h: Math.floor(time / 3600000), m: Math.floor(time / 60000) % 60 });

/** Fürs Fenster: Siegquote in Prozent (null ohne Run) und Siege je Spielweise, die meisten zuerst, share gegen die beste. */
export function statsSummary({ runs, wins, styles }) {
  const list = PLAYSTYLES.filter((id) => id !== 'generic').map((id) => ({ id, wins: styles[id] ?? 0 })).sort((a, b) => b.wins - a.wins);
  const most = Math.max(1, list[0].wins);
  return { rate: runs ? Math.round((wins / runs) * 100) : null, styles: list.map((entry) => ({ ...entry, share: entry.wins / most })) };
}

export const beginRun = (stats) => ({ ...stats, base: Object.fromEntries(['runs', ...RECORDS].map((id) => [id, stats[id]])) });

/** Im laufenden Run überbotene Bestwerte. Im allerersten Run wäre alles einer, deshalb keiner. */
export const newRecords = ({ base, ...stats }) => (base?.runs > 0 ? RECORDS.filter((id) => base[id] > 0 && stats[id] > base[id]) : []);

/** Was das Protokoll älterer Runs noch hergibt. */
export function statsFromLog(runs) {
  const stats = emptyStats();
  for (const { end, lines } of runs) {
    if (end) stats.runs += 1;
    if (end === 'won') stats.wins += 1;
    for (const line of lines) {
      const [, stage, score, combo] = /^(\d+)-\d.*?: (?:won|lost).* (\d+)\/\d+, .*combo (\d+)/.exec(line) ?? [];
      if (!stage) continue;
      stats.furthest = Math.max(stats.furthest, Number(stage));
      stats.bestRound = Math.max(stats.bestRound, Number(score));
      stats.bestCombo = Math.max(stats.bestCombo, Number(combo));
    }
  }
  return stats;
}

const isCount = (n) => Number.isInteger(n) && n >= 0;
const counts = (source, ids) => Object.fromEntries(ids.map((id) => [id, isCount(source?.[id]) ? source[id] : 0]));

/** Prüft Gespeichertes; Fehlendes oder Unlesbares zählt als 0. */
export const readStats = (stored) => ({
  ...counts(stored, COUNTS),
  styles: Object.fromEntries(Object.entries(stored?.styles ?? {}).filter(([, n]) => isCount(n))),
  base: stored?.base ? counts(stored.base, ['runs', ...RECORDS]) : null,
});

function load() {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY));
    if (stored && typeof stored === 'object') return readStats(stored);
  } catch { /* Unlesbares zählt als leer */ }
  return statsFromLog(readLog());
}

let current = load();
export const getStats = () => current;

function save(next) {
  current = next;
  unsaved = false;
  try { localStorage.setItem(KEY, JSON.stringify(current)); } catch { /* gilt nur bis zum Neuladen */ }
}

/** Schreibt nur, wenn ein Stein gelegt wurde. */
export function trackStats(before, after, events) {
  if (events.some(({ type }) => type === 'landed')) save(countStep(current, before, after, events));
}
let lastInput = null;
let unsaved = false;

/** Bei jeder Eingabe: Die Zeit seit der vorigen zählt, wenn beide im Run lagen. Gespeichert wird beim nächsten Stein. */
export function trackTime(inRun, now = performance.now()) {
  if (inRun && lastInput !== null) {
    current = addTime(current, now - lastInput);
    unsaved = true;
  }
  lastInput = inRun ? now : null;
}
/** Nur wenn hier gespielt wurde, sonst überschriebe ein zweiter offener Tab den neueren Stand. */
export function saveTime() {
  if (unsaved) save(current);
}
export const startStats = () => save(beginRun(current));
export const resetStats = () => save(emptyStats());
