import assert from 'node:assert/strict';
import test from 'node:test';
import { SPECIAL_SHAPES } from '../src/core/pieces.js';
import { ABILITIES, MODULES, PLAYSTYLES, tierOf } from '../src/core/effects.js';
import { createRun, playRun, startRound } from '../src/core/run.js';
import {
  decodeProgress, encodeProgress, newlyDone, poolFor, TASKS, taskFor,
} from '../src/core/unlocks.js';
import { appendLine } from '../src/ui/log.js';
import {
  choose, importCode, progress, progressCode, readDone, resetProgress, runOptions, tasksFromLog,
} from '../src/ui/progress.js';
import de from '../src/lang/de.js';
import { boardFrom, times } from './helpers.js';

const ALL = Object.keys(TASKS);
const started = (options = {}) => startRound({ ...createRun({ seed: 1 }), ...options });
const cleared = (n, extra = {}) => [{
  type: 'cleared', rows: Array(n).fill(0), combo: 1, result: 0, blocks: [{ y: 0, block: { color: 'red' } }], ...extra,
}];
/** Gewinnt die Runde mit dem nächsten Stein. */
const win = (run, placed = 5) => playRun({ ...run, current: { ...run.current, placed, score: 1e6 } }, 'drop').run;

test('Alles ist entweder von Anfang an offen oder durch genau eine Aufgabe erreichbar', () => {
  const start = poolFor([]);
  assert.deepEqual(start.abilities, ['crystal', 'lead', 'mirror', 'ember', 'impact', 'spark', 'wax', 'spring', 'resonance', 'bomb']);
  const locked = Object.keys(MODULES).filter((id) => !start.modules.includes(id));
  assert.deepEqual(locked.filter((id) => tierOf(id) !== 'veryRare'), ['rainbow', 'finalSprint', 'slimDeck', 'amplifier', 'jackpot', 'spotless', 'floodgate',
    'piggy', 'series', 'sorted', 'mono', 'dyed', 'sandcastle', 'dune', 'aftershock', 'quicksand', 'chain', 'seal', 'ritual', 'coven', 'offering', 'regular', 'showcase', 'sandTrader', 'curseTrader']);
  // Ohne ihren Stein wären sie tote Karten
  for (const style of ['sand', 'curse']) assert.ok(!start.modules.some((id) => MODULES[id].style === style || MODULES[id].trades === style), style);
  // dazu die Rarität jeder Spielweise
  assert.deepEqual(locked.filter((id) => tierOf(id) === 'veryRare').map((id) => MODULES[id].style), PLAYSTYLES.slice(1));
  assert.deepEqual(start.shapes, SPECIAL_SHAPES.filter((id) => id !== 'longBar'));
  const full = poolFor(ALL);
  assert.deepEqual([full.abilities, full.modules], [Object.keys(ABILITIES), Object.keys(MODULES)]);
  assert.equal(full.shapes.length, SPECIAL_SHAPES.length);
  for (const kind of ['abilities', 'modules', 'shapes', 'modes']) {
    const ids = ALL.flatMap((task) => TASKS[task][kind] ?? []);
    assert.equal(new Set(ids).size, ids.length);
  }
  assert.equal(taskFor('modules', 'tower'), null);
  assert.equal(taskFor('modules', 'jackpot'), 'fourRows');
});

test('Zu Beginn eines Runs ist nichts erfüllt', () => {
  assert.deepEqual(newlyDone([], createRun({ seed: 1 })), []);
  assert.deepEqual(newlyDone([], started()), []);
});

test('Aufgaben beim Räumen: Combo 3, vier Reihen, 5 gleiche Blöcke, 1.000 Punkte', () => {
  const run = started();
  assert.deepEqual(newlyDone([], run, cleared(3, { combo: 2 })), []);
  assert.deepEqual(newlyDone([], run, cleared(1, { combo: 3 })), ['combo3']);
  assert.deepEqual(newlyDone([], run, cleared(4)), ['fourRows']);
  assert.deepEqual(newlyDone([], run, cleared(1, { result: 1000 })), ['bigClear']);
  const row = (n, y) => Array(n).fill({ y, block: { color: 'pink' } });
  assert.deepEqual(newlyDone([], run, cleared(1, { blocks: row(5, 3) })), ['sameColor']);
  // auf zwei Reihen verteilt zählt es nicht
  assert.deepEqual(newlyDone([], run, cleared(2, { blocks: [...row(4, 3), ...row(4, 4)] })), []);
});

test('Aufgaben am Rundenende: Etappe 2, schlankes Deck, knapper Sieg, erster Run', () => {
  assert.deepEqual(newlyDone([], win(started())), []);
  assert.deepEqual(newlyDone([], win(started({ round: 2 }), 8)), ['stage2']);
  const slim = started({ round: 2, deck: createRun({ seed: 1 }).deck.slice(0, 10) });
  assert.deepEqual(newlyDone([], win(slim, 8)), ['stage2', 'slimBoss']);
  assert.deepEqual(newlyDone([], win(started(), 20)), ['closeWin']); // 3 übrig
  assert.deepEqual(newlyDone([], win(started(), 19)), []);
  assert.deepEqual(newlyDone(['stage2'], win(started({ stage: 2, round: 2 }), 8)), ['firstWin']);
});

test('Die Rarität einer Spielweise gibt es für einen Boss mit zwei ihrer Module', () => {
  const boss = (modules) => newlyDone(['stage2'], win(started({ round: 2, modules }), 8));
  assert.deepEqual(boss(['bulk', 'heavyLoad']), ['bigBoss']);
  assert.deepEqual(boss(['bulk', 'echo', 'bigTrader']), []);
  assert.deepEqual(newlyDone(['stage2'], win(started({ round: 1, modules: ['bulk', 'heavyLoad'] }), 8)), []);
  assert.equal(taskFor('modules', 'foreman'), 'bigBoss');
});

test('Die Nachtschicht gibt es erst nach einem gewonnenen Vollen Run', () => {
  const full = (stage) => startRound({ ...createRun({ seed: 1, mode: 'full' }), stage, round: 3 });
  assert.deepEqual(newlyDone(['stage2'], win(full(7), 8)), ['firstWin', 'fullWin']);
  assert.deepEqual(newlyDone(['stage2'], win(full(2), 8)), []);
  assert.deepEqual([taskFor('modes', 'full'), taskFor('modes', 'night')], ['firstWin', 'fullWin']);
  resetProgress();
  importCode(encodeProgress(['firstWin']));
  choose({ mode: 'full', night: true });
  assert.deepEqual([runOptions().mode, runOptions().night], ['full', false]);
  importCode(encodeProgress(['fullWin']));
  assert.equal(runOptions().night, true);
  resetProgress();
});

test('Neue Aufgaben belegt einmalig das Protokoll, nach dem Zurücksetzen nicht mehr', () => {
  const runs = appendLine([], 1, '8-3 fuse: won full 7000/6400, stones 9, combo 3, coins 3', 'won');
  assert.deepEqual(readDone({ done: ['combo3', 'firstWin'] }, runs), ['combo3', 'firstWin', 'fullWin']);
  assert.deepEqual(readDone({ done: [], tasks: ALL.length }, runs), []);
  assert.deepEqual(readDone({ done: ['firstWin'] }, appendLine([], 1, '3-3 toll: won 1/1, stones 9, combo 0, coins 3', 'won')), ['firstWin']);
});

test('Aufgaben im Shop: 12 Münzen, ein Stein mit höchstens 3 Blöcken', () => {
  const run = createRun({ seed: 1 });
  assert.deepEqual(newlyDone([], { ...run, coins: 12 }), ['coins12']);
  const deck = [...run.deck, { id: 'x', shape: 'corner', color: 'orange', ability: null }];
  assert.deepEqual(newlyDone([], { ...run, deck }), ['smallShape']);
  assert.deepEqual(newlyDone(['smallShape'], { ...run, deck }), []);
});

test('Aufgaben: 5 Farben, 4 gleiche Formen, 3 Karten in einem Shop', () => {
  const run = started();
  const colors = (...list) => cleared(1, { blocks: list.map((color) => ({ y: 0, block: { color } })) });
  assert.deepEqual(newlyDone([], run, colors('red', 'pink', 'cyan', 'green', 'red')), []);
  assert.deepEqual(newlyDone([], run, colors('red', 'pink', 'cyan', 'green', 'violet')), ['fiveColors']);
  const { deck } = run;
  assert.deepEqual(newlyDone([], { ...run, deck: [...deck, deck[0]] }), []);
  assert.deepEqual(newlyDone([], { ...run, deck: [...deck, deck[0], deck[0]] }), ['sameShape']);
  assert.deepEqual(newlyDone([], { ...run, shop: { bought: 2 } }), []);
  assert.deepEqual(newlyDone([], { ...run, shop: { bought: 3 } }), ['shopping']);
});

test('Aufgaben zu Leergeräumt, Geduld, Bombe und Fluch', () => {
  const run = started();
  const step = (source) => cleared(1, { steps: [{ source }] });
  assert.deepEqual(newlyDone([], run, step('fullClear')), ['fullClear']);
  assert.deepEqual([3, 4].map((waited) => newlyDone([], run, cleared(1, { waited }))), [[], ['spinClear']]);
  const blast = (n) => [{ type: 'blasted', blocks: Array(n).fill({}) }];
  assert.deepEqual([2, 3].map((n) => newlyDone([], run, blast(n))), [[], ['bigBlast']]);
  const curses = (...stones) => cleared(1, { blocks: stones.map((stone) => ({ y: 0, block: { stone, color: 'red', ability: 'curse' } })) });
  assert.deepEqual(newlyDone([], run, curses(1, 1)), []);
  assert.deepEqual(newlyDone([], run, curses(1, 2)), ['twoCurses']);
});

test('Eine echte Räumung im Run erfüllt die Aufgabe, auch wenn der Run verloren geht', () => {
  const run = started();
  const bar = { ...run.current.active, piece: { ...run.deck[0] }, x: 2, y: 0, rot: 0 };
  const current = { ...run.current, placed: 23, board: boardFrom(Array(4).fill('#######.')), active: bar };
  let step = { run: { ...run, current: { ...current, config: { ...current.config, target: 9999 } } }, events: [] };
  for (const command of ['rotateCw', ...times(9, 'right'), 'drop']) step = playRun(step.run, command);
  assert.equal(step.run.phase, 'lost');
  assert.ok(newlyDone([], step.run, step.events).includes('fourRows'));
});

test('Sicherungscode: hin und zurück, Tippfehler fallen auf', () => {
  for (const done of [[], ['combo3'], ['stage2', 'firstWin', 'smallShape'], ALL]) {
    const code = encodeProgress(done);
    assert.match(code, /^OMR-[0-9A-F]{4,7}-[0-9A-F]{2}$/);
    assert.deepEqual(decodeProgress(code), done);
    assert.deepEqual(decodeProgress(` ${code.toLowerCase()} `), done);
  }
  assert.equal(decodeProgress(''), null);
  assert.equal(decodeProgress('OMR-FFFF-00'), null);
  const code = encodeProgress(['combo3']);
  assert.equal(decodeProgress(code.replace('0002', '0003')), null);
});

test('Das Protokoll älterer Runs belegt Aufgaben', () => {
  const log = (...lines) => lines.reduce((runs, line) => appendLine(runs, 1, line), []);
  assert.deepEqual(tasksFromLog([]), []);
  assert.deepEqual(tasksFromLog(log('1-1: won 520/500, stones 15, combo 1, coins 7')), []);
  assert.deepEqual(tasksFromLog(log('1-3 wall: won 920/900, stones 22, combo 3, coins 12', 'shop stone corner/orange -3')),
    ['stage2', 'combo3', 'coins12', 'closeWin', 'smallShape']);
  assert.deepEqual(tasksFromLog(log('1-3 wall: lost(stones) 700/900, stones 24, combo 1, coins 4')), []);
  assert.deepEqual(tasksFromLog(appendLine([], 1, '3-3 toll: won 1/1, stones 9, combo 0, coins 3', 'won')), ['stage2', 'firstWin']);
});

test('Jede Aufgabe hat einen Text', () => {
  for (const id of ALL) assert.ok(de[`task.${id}`], id);
});

test('Zurücksetzen vergisst Freischaltungen, der Code stellt sie wieder her', () => {
  importCode(encodeProgress(['combo3', 'firstWin']));
  choose({ mode: 'full', night: true });
  const code = progressCode();
  assert.equal(runOptions().mode, 'full');
  resetProgress();
  assert.deepEqual(progress.done, []);
  assert.deepEqual(runOptions(), { mode: 'short', night: false, pool: poolFor([]) });
  assert.equal(importCode(code), 2);
  resetProgress();
});
