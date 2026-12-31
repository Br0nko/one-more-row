import { bossLevel, BOSSES } from '../core/bosses.js';
import { PLAYSTYLES, slotted } from '../core/effects.js';
import { stonesLeft } from '../core/game.js';
import { MODES, roundInfo } from '../core/run.js';
import { readLog } from './log.js';
import { getStats } from './stats.js';

// Erfolge: Ziele ohne Belohnung, nur in diesem Browser. Sie ändern nie etwas am Spiel.
// Entweder zählt etwas hoch (goal, value) oder ein Schritt im Run erfüllt sie (met).
const KEY = 'one-more-row.awards';
const HOUR = 3600000;

const beaten = (level) => ({ bosses }) => Object.values(bosses).filter((n) => n >= level).length;

/** met({ run, won, boss }): run nach dem Schritt, won und boss nur, wenn er eine Runde gewonnen hat. */
export const AWARDS = {
  bossNoHold: { tier: 'common', met: ({ run, boss }) => boss && run.current.holds === 0 },
  bossFast: { tier: 'common', met: ({ run, boss }) => boss && run.current.placed <= 10 },
  lastStone: { tier: 'common', met: ({ run, boss }) => boss && stonesLeft(run.current) === 0 },
  rows: { tier: 'common', goal: 1000, value: ({ stats }) => stats.rows },
  time: { tier: 'common', goal: 10, value: ({ stats }) => Math.floor(stats.time / HOUR) },
  combo5: { tier: 'uncommon', goal: 5, value: ({ stats }) => stats.bestCombo },
  doubleClean: { tier: 'uncommon', met: ({ cleans }) => cleans >= 2 },
  bosses: { tier: 'uncommon', goal: Object.keys(BOSSES).length, value: beaten(1) },
  spins: { tier: 'uncommon', goal: 100, value: ({ stats }) => stats.spins },
  wins: { tier: 'uncommon', goal: 25, value: ({ stats }) => stats.wins },
  bigClear: { tier: 'rare', goal: 10000, value: ({ stats }) => stats.bestClear },
  quickRound: { tier: 'rare', met: ({ run, won }) => won && run.current.placed <= 5 },
  slimRun: { tier: 'rare', met: ({ run }) => run.phase === 'won' && run.deck.length <= 8 },
  fewModules: { tier: 'rare', met: ({ run }) => run.phase === 'won' && slotted(run.modules).length <= 1 },
  endless: { tier: 'rare', goal: 12, value: ({ stats }) => stats.furthest },
  cleans: { tier: 'rare', goal: 100, value: ({ stats }) => stats.fullClears },
  combo7: { tier: 'veryRare', goal: 7, value: ({ stats }) => stats.bestCombo },
  bosses3: { tier: 'veryRare', goal: Object.keys(BOSSES).length, value: beaten(3) },
  nightFull: { tier: 'veryRare', met: ({ run }) => run.phase === 'won' && run.mode === 'full' && run.night },
  styles: { tier: 'veryRare', goal: PLAYSTYLES.length - 1, value: ({ stats }) => PLAYSTYLES.filter((id) => id !== 'generic' && stats.styles[id] > 0).length },
};

/** bosses: je besiegtem Boss die höchste Stufe; cleans: wie oft das Feld in dieser Runde leer war */
export const emptyAwards = () => ({ done: [], bosses: {}, cleans: 0 });

const reached = ({ goal, value }, facts) => Boolean(goal) && value(facts) >= goal;

/** Erfüllt, was die Zähler schon hergeben. */
export const settle = (awards, stats) => ({
  ...awards, done: Object.keys(AWARDS).filter((id) => awards.done.includes(id) || reached(AWARDS[id], { ...awards, stats })),
});

/** Ein Schritt im Run, run und stats danach. */
export function awardStep(awards, stats, run, events) {
  if (!events.some(({ type }) => type === 'landed')) return awards;
  const won = events.some(({ type }) => type === 'won');
  const { boss, level } = roundInfo(run);
  const emptied = events.some(({ type, steps }) => type === 'cleared' && steps.some(({ source }) => source === 'fullClear'));
  const next = {
    ...awards,
    bosses: won && boss ? { ...awards.bosses, [boss]: Math.max(level, awards.bosses[boss] ?? 0) } : awards.bosses,
    cleans: (run.current.placed === 1 ? 0 : awards.cleans) + (emptied ? 1 : 0),
  };
  const facts = { ...next, stats, run, won, boss: won && Boolean(boss) };
  return { ...next, done: Object.keys(AWARDS).filter((id) => next.done.includes(id) || reached(AWARDS[id], facts) || AWARDS[id].met?.(facts)) };
}

/** Besiegte Bosse, die das Protokoll älterer Runs noch kennt. */
export function bossesFromLog(runs) {
  const bosses = {};
  for (const line of runs.flatMap((run) => run.lines)) {
    const [, stage, boss, full, endless] = /^(\d+)-\d+ (\w+): won (full )?(?:night )?(endless )?/.exec(line) ?? [];
    if (!Object.hasOwn(BOSSES, boss ?? '')) continue;
    const level = endless ? 3 : Math.min(3, bossLevel(stage - 1, MODES[full ? 'full' : 'short'].length));
    bosses[boss] = Math.max(level, bosses[boss] ?? 0);
  }
  return bosses;
}

/** Prüft Gespeichertes; ohne Stand zählt das Protokoll. */
export function readAwards(stored, runs) {
  if (!stored || typeof stored !== 'object') return { ...emptyAwards(), bosses: bossesFromLog(runs) };
  return {
    done: Object.keys(AWARDS).filter((id) => Array.isArray(stored.done) && stored.done.includes(id)),
    bosses: Object.fromEntries(Object.entries(stored.bosses ?? {}).filter(([id, n]) => Object.hasOwn(BOSSES, id) && [1, 2, 3].includes(n))),
    cleans: Number.isInteger(stored.cleans) && stored.cleans > 0 ? stored.cleans : 0,
  };
}

function load() {
  let stored = null;
  try { stored = JSON.parse(localStorage.getItem(KEY)); } catch { /* Unlesbares zählt als leer */ }
  return settle(readAwards(stored, readLog()), getStats());
}

let current = load();

function save(next) {
  current = next;
  try { localStorage.setItem(KEY, JSON.stringify(current)); } catch { /* gilt nur bis zum Neuladen */ }
}

/** Nach trackStats() aufrufen; gibt die neu geschafften Erfolge zurück. */
export function trackAwards(run, events) {
  const before = current;
  const next = awardStep(before, getStats(), run, events);
  if (JSON.stringify(next) !== JSON.stringify(before)) save(next);
  return next.done.filter((id) => !before.done.includes(id));
}
export const resetAwards = () => save(emptyAwards());

export const hasAward = (id) => current.done.includes(id);

/** Stand eines zählenden Erfolgs, höchstens das Ziel; null, wenn nichts zählt. */
export function awardProgress(id) {
  const { goal, value } = AWARDS[id];
  return goal ? { goal, value: hasAward(id) ? goal : Math.min(goal, value({ ...current, stats: getStats() })) } : null;
}
