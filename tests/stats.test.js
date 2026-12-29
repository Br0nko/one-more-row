import assert from 'node:assert/strict';
import test from 'node:test';
import { createRun, playRun, startRound } from '../src/core/run.js';
import { beginRun, countStep, emptyStats, newRecords, readStats, statsFromLog } from '../src/ui/stats.js';
import { boardFrom } from './helpers.js';

const started = (options = {}) => startRound({ ...createRun({ seed: 1 }), ...options });
const cleared = (extra) => [{ type: 'cleared', rows: [15], combo: 1, result: 40, steps: [], ...extra }];
const run = started();

test('Räumungen: Summen wachsen, Bestwerte bleiben die höchsten', () => {
  let stats = countStep(emptyStats(), run, run, cleared({ rows: [14, 15], result: 900, combo: 3, steps: [{ source: 'spin' }] }));
  stats = countStep(stats, run, run, cleared({ steps: [{ source: 'fullClear' }] }));
  assert.deepEqual([stats.rows, stats.bestClear, stats.bestCombo, stats.spins, stats.fullClears], [3, 900, 3, 1, 1]);
  assert.equal(stats.runs, 0);
});

test('Das Rundenende zählt Runde, Etappe, Run und Sieg aus dem echten Spiel', () => {
  const near = { ...run, current: { ...run.current, score: 1e6, board: boardFrom(['#.......']) } };
  const won = playRun(near, 'drop');
  const stats = countStep(emptyStats(), near, won.run, won.events);
  assert.deepEqual([stats.bestRound, stats.furthest, stats.runs, stats.wins], [1e6, 1, 0, 0]);
  const lost = countStep(stats, near, { ...won.run, phase: 'lost', stage: 1 });
  assert.deepEqual([lost.furthest, lost.runs, lost.wins], [2, 1, 0]);
});

test('Ein Sieg zählt für die häufigste Spielweise, ohne Spielweise für keine', () => {
  const end = (modules) => countStep(emptyStats(), run, { ...run, phase: 'won', modules });
  assert.deepEqual(end(['recycler', 'blaster', 'echo', 'cornerstone']).styles, { bomb: 1 });
  const none = end(['cornerstone']);
  assert.deepEqual([none.wins, none.styles], [1, {}]);
});

test('Rekorde gelten gegen den Stand vor dem Run, im ersten Run keine', () => {
  const first = countStep(beginRun(emptyStats()), run, run, cleared({ result: 500 }));
  assert.deepEqual(newRecords(first), []);
  const later = beginRun({ ...first, runs: 1 });
  assert.deepEqual(newRecords(later), []);
  assert.deepEqual(newRecords(countStep(later, run, run, cleared({ result: 501 }))), ['bestClear']);
  assert.deepEqual(newRecords(emptyStats()), []);
});

test('Altes Protokoll wird übernommen, Unlesbares zählt als 0', () => {
  const stats = statsFromLog([
    { seed: 1, end: 'won', lines: ['1-1: won 520/500, stones 12, combo 2, coins 5', 'shop reroll -1', '3-3 toll: won full 2800/2700, stones 20, combo 4, coins 9'] },
    { seed: 2, end: 'lost', lines: ['1-2: lost(stones) 300/700, stones 24, combo 1, coins 0'] },
    { seed: 3, end: null, lines: [] },
  ]);
  assert.deepEqual([stats.runs, stats.wins, stats.furthest, stats.bestRound, stats.bestCombo], [2, 1, 3, 2800, 4]);
  assert.deepEqual(readStats({ runs: -1, wins: 'x', rows: 4, styles: { bomb: 2, sand: null } }), { ...emptyStats(), rows: 4, styles: { bomb: 2 } });
});
