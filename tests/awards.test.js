import assert from 'node:assert/strict';
import test from 'node:test';
import { BOSSES } from '../src/core/bosses.js';
import { createRun, playRun, startRound } from '../src/core/run.js';
import de from '../src/lang/de.js';
import { AWARDS, awardStep, bossesFromLog, emptyAwards, readAwards, settle } from '../src/ui/awards.js';
import { emptyStats } from '../src/ui/stats.js';
import { boardFrom } from './helpers.js';

const landed = { type: 'landed' };
const won = { type: 'won' };
const full = { type: 'cleared', steps: [{ source: 'fullClear' }] };
const run = startRound(createRun({ seed: 1 }));
const bossRun = startRound({ ...createRun({ seed: 1 }), round: 2 });
const at = (base, current, extra = {}) => ({ ...base, ...extra, current: { ...base.current, ...current } });
const done = (r, events, awards = emptyAwards(), stats = emptyStats()) => awardStep(awards, stats, r, events).done;

test('Zwanzig Erfolge mit Text, Namen und Seltenheit', () => {
  assert.equal(Object.keys(AWARDS).length, 20);
  for (const [id, award] of Object.entries(AWARDS)) {
    assert.ok(de[`award.${id}`] && de[`award.${id}.text`], id);
    assert.ok(['common', 'uncommon', 'rare', 'veryRare'].includes(award.tier) && Boolean(award.goal) !== Boolean(award.met), id);
    if (award.goal > 1) assert.ok(de[`award.${id}.text`].includes(String(award.goal)), id);
  }
});

test('Ein Sieg aus dem echten Spiel zählt den Boss mit seiner Stufe', () => {
  const near = at(bossRun, { score: 1e6, board: boardFrom(['#.......']) });
  const { run: after, events } = playRun(near, 'drop');
  assert.equal(after.phase, 'reward');
  const awards = awardStep(emptyAwards(), emptyStats(), after, events);
  assert.deepEqual(awards.bosses, { [bossRun.bosses[0]]: 1 });
  assert.deepEqual([...awards.done].sort(), ['bossFast', 'bossNoHold', 'quickRound']);
  // eine niedrigere Stufe überschreibt die höhere nicht
  assert.deepEqual(awardStep({ ...emptyAwards(), bosses: { [bossRun.bosses[0]]: 3 } }, emptyStats(), after, events).bosses, { [bossRun.bosses[0]]: 3 });
});

test('Grenzwerte: Steine, Halten, letzter Stein, gewöhnliche Runden', () => {
  assert.deepEqual(done(at(bossRun, { placed: 11, holds: 1 }), [landed, won]), []);
  assert.deepEqual(done(at(bossRun, { placed: 10, holds: 1 }), [landed, won]), ['bossFast']);
  assert.deepEqual(done(at(bossRun, { placed: 24, holds: 1 }), [landed, won]), ['lastStone']);
  assert.deepEqual(done(at(run, { placed: 5 }), [landed, won]), ['quickRound']);
  assert.deepEqual(done(at(run, { placed: 6 }), [landed, won]), []);
  assert.deepEqual(done(at(bossRun, { placed: 3 }), [landed]), []);
});

test('Zweimal leergeräumt gilt nur in derselben Runde', () => {
  const first = awardStep(emptyAwards(), emptyStats(), at(run, { placed: 7 }), [landed, full]);
  assert.deepEqual([first.cleans, first.done], [1, []]);
  assert.deepEqual(done(at(run, { placed: 12 }), [landed, full], first), ['doubleClean']);
  assert.deepEqual(done(at(run, { placed: 12 }), [landed, full], awardStep(first, emptyStats(), at(run, { placed: 1 }), [landed])), []);
});

test('Gewonnene Runs: Deck, Module, Voller Run mit Nachtschicht', () => {
  const end = (extra) => done(at(run, { placed: 20 }, { phase: 'won', ...extra }), [landed, won]);
  const three = ['cornerstone', 'talent', 'amplifier'];
  assert.deepEqual(end({ modules: three.slice(1) }), []);
  assert.deepEqual(end({ modules: [three[0], 'guidepost'] }), ['fewModules']); // Helfer zählen nicht
  assert.deepEqual(end({ modules: three, deck: run.deck.slice(0, 8) }), ['slimRun']);
  assert.deepEqual(end({ modules: three, mode: 'full', night: true }), ['nightFull']);
  assert.deepEqual(end({ modules: three, night: true }), []);
});

test('Zähler: Die Statistik erfüllt Erfolge auch rückwirkend, Geschafftes bleibt', () => {
  const stats = { ...emptyStats(), rows: 1000, bestCombo: 6, time: 36e6 - 1, styles: { bomb: 2, sand: 1 } };
  assert.deepEqual(settle(emptyAwards(), stats).done, ['rows', 'combo5']);
  const all = Object.fromEntries(Object.keys(BOSSES).map((id) => [id, 3]));
  assert.deepEqual(settle({ ...emptyAwards(), bosses: all }, emptyStats()).done, ['bosses', 'bosses3']);
  assert.deepEqual(settle({ ...emptyAwards(), done: ['wins'] }, emptyStats()).done, ['wins']);
});

test('Altes Protokoll belegt Bosse, Unlesbares zählt nicht', () => {
  const [a, b, c] = Object.keys(BOSSES);
  const runs = [{ lines: [`1-3 ${a}: won 900/800, stones 9, combo 1, coins 3`, `2-3 ${b}: lost(stones) 1/2`, `6-4 ${b}: won full 1/1`, `1-3 ${c}: won endless 1/1`, '1-1: won 1/1', '1-3 weg: won 1/1'] }];
  assert.deepEqual(bossesFromLog(runs), { [a]: 1, [b]: 2, [c]: 3 });
  assert.deepEqual(readAwards(null, runs).bosses, { [a]: 1, [b]: 2, [c]: 3 });
  assert.deepEqual(readAwards({ done: ['rows', 'x'], bosses: { [a]: 9, weg: 1 }, cleans: -1 }, []), { ...emptyAwards(), done: ['rows'] });
});
