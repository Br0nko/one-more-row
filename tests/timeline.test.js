import assert from 'node:assert/strict';
import test from 'node:test';
import { clearTimeline, dropTimeline, hasSequence, SPEEDS, tierOf } from '../src/ui/timeline.js';
import { boardFrom, play, roundWith, times } from './helpers.js';

function clearedEvent(rows, combo = 0) {
  const s = {
    ...roundWith(['bar', 'square'], { target: 9999 }),
    combo,
    board: boardFrom(Array(rows).fill('#######.')),
  };
  const { events } = play(s, 'rotateCw', ...times(9, 'right'), 'drop');
  return { landed: events.find((e) => e.type === 'landed'), cleared: events.find((e) => e.type === 'cleared') };
}

test('landed liefert das Feld mit Stein, aber vor dem Räumen', () => {
  const { landed, cleared } = clearedEvent(2);
  for (const { x, y, block } of cleared.blocks) assert.deepEqual(landed.board[y][x], block);
});

test('Jeder Block zündet einmal, der Zwischenstand endet beim Grundwert', () => {
  const { cleared } = clearedEvent(4);
  const lit = clearTimeline(cleared).filter((e) => e.type === 'ignite');
  assert.equal(lit.length, 32);
  assert.equal(new Set(lit.map((e) => `${e.x},${e.y}`)).size, 32);
  assert.deepEqual([lit.at(-1).points, lit.at(-1).multi], [160, 4]);
  assert.ok(lit.every((e, i) => i === 0 || e.points > lit[i - 1].points));
});

test('Reihenfolge: zünden, Combo, Aufprall, weiter', () => {
  const { cleared } = clearedEvent(1, 1);
  const timeline = clearTimeline(cleared);
  assert.deepEqual([...new Set(timeline.map((e) => e.type))], ['ignite', 'step', 'crash', 'impact', 'settle']);
  assert.ok(timeline.every((e, i) => i === 0 || e.at >= timeline[i - 1].at));
  assert.equal(timeline.find((e) => e.type === 'step').step.multi, 2);
  assert.equal(timeline.find((e) => e.type === 'impact').result, cleared.result);
});

test('Tempo: normal bleibt unter 2 Sekunden, schnell ist kürzer, aus ist sofort', () => {
  const { cleared } = clearedEvent(4, 1);
  const end = (speed) => clearTimeline(cleared, speed).at(-1).at;
  assert.ok(end(SPEEDS.normal) < 2000);
  assert.ok(end(SPEEDS.fast) < end(SPEEDS.normal) / 2);
  assert.equal(end(SPEEDS.off), 0);
});

test('Treffer sind nach Ergebnis abgestuft', () => {
  assert.deepEqual([40, 159, 160, 360, 640, 9000].map(tierOf), [0, 0, 1, 2, 3, 3]);
});

test('Ganzer Ablauf: Kopie, Sprengung, Sinken, Räumung, zuletzt settle', () => {
  const { cleared } = clearedEvent(1);
  const board = cleared.board;
  const events = [
    { type: 'landed', board },
    { type: 'copied', ability: 'sand', cells: [], board },
    { type: 'blasted', blocks: [], charge: 0, board },
    { type: 'fell', whole: true, moves: [{ from: [0, 1], to: [0, 9] }], board },
    cleared,
  ];
  const timeline = dropTimeline(events);
  assert.deepEqual([...new Set(timeline.map((e) => e.type))],
    ['copy', 'blast', 'fall', 'fallen', 'ignite', 'crash', 'impact', 'settle']);
  assert.ok(timeline.every((e, i) => i === 0 || e.at >= timeline[i - 1].at));
  assert.ok(dropTimeline(events, 0).every((e) => e.at === 0));
  assert.ok(hasSequence(events) && !hasSequence(events.slice(0, 1)));
});

test('Viele Rechenschritte werden schneller, statt die Runde aufzuhalten', () => {
  const { cleared } = clearedEvent(1);
  const step = { source: 'ability', id: 'ember', op: 'multi', value: 1, points: 40, multi: 2 };
  const many = { ...cleared, steps: [...cleared.steps, ...Array(20).fill(step)] };
  assert.ok(clearTimeline(many).at(-1).at < 2200);
});
