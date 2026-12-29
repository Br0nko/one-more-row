import assert from 'node:assert/strict';
import test from 'node:test';
import { BASE_SHAPES } from '../src/core/pieces.js';
import { activeCells, KICKS } from '../src/core/rotation.js';
import { boardFrom, play, roundWith, times } from './helpers.js';

const sorted = (active) => activeCells(active).map(String).sort();

test('Vier Drehungen ergeben wieder die Ausgangslage, zurück hebt vor auf', () => {
  for (const shape of BASE_SHAPES) {
    const s = play(roundWith([shape]), ...times(5, 'lower')).state;
    assert.deepEqual(sorted(play(s, ...times(4, 'rotateCw')).state.active), sorted(s.active), shape);
    assert.deepEqual(sorted(play(s, 'rotateCw', 'rotateCcw').state.active), sorted(s.active), shape);
  }
});

test('Drehen im Uhrzeigersinn: Gabel zeigt nach rechts', () => {
  const s = play(roundWith(['fork']), ...times(5, 'lower')).state;
  const { x, y } = s.active;
  const want = [[1, 0], [1, 1], [1, 2], [2, 1]].map(([a, b]) => String([x + a, y + b])).sort();
  assert.deepEqual(sorted(play(s, 'rotateCw').state.active), want);
});

test('An der Wand wird der Stein verschoben', () => {
  for (const [side, back] of [['left', 'rotateCw'], ['right', 'rotateCcw']]) {
    const upright = play(roundWith(['bar']), ...times(4, 'lower'), back, ...times(9, side)).state;
    const { state, events } = play(upright, 'rotateCw');
    assert.equal(events[0].type, 'rotated', side);
    assert.ok(activeCells(state.active).every(([x]) => x >= 0 && x < 8));
  }
});

test('Am Boden darf der Stein eine Reihe nach oben ausweichen', () => {
  const s = play(roundWith(['fork']), ...times(20, 'lower')).state;
  const { state } = play(s, 'rotateCw');
  assert.equal(state.active.y, s.active.y - 1);
});

test('Ohne Platz wird die Drehung abgelehnt und nichts ändert sich', () => {
  const well = Array(6).fill('#.######');
  let s = { ...roundWith(['bar']), board: boardFrom(well) };
  s = play(s, ...times(4, 'lower'), 'rotateCw', ...times(9, 'left')).state;
  s = play(s, ...times(1 - activeCells(s.active)[0][0], 'right'), ...times(20, 'lower')).state;
  assert.equal(Math.max(...activeCells(s.active).map(([, y]) => y)), 15);
  const { state, events } = play(s, 'rotateCw');
  assert.equal(events[0].type, 'rejected');
  assert.deepEqual(state.active, s.active);
});

test('Verschiebungen: höchstens 2 seitlich oder 1 nach oben, nie nach unten', () => {
  for (const [dx, dy] of KICKS) {
    assert.ok((dy === 0 && Math.abs(dx) <= 2) || (dx === 0 && dy === -1));
  }
});
