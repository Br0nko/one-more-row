import assert from 'node:assert/strict';
import test from 'node:test';
import { END_TIME, leftOf, reachOf, slideOf, slideTime, trailOf } from '../src/ui/motion.js';
import { boardFrom, play, roundWith, times } from './helpers.js';

test('Fallspur: eine je Spalte über dem obersten Block, nicht bei kurzem Weg', () => {
  assert.deepEqual(trailOf([[2, 9], [2, 10], [3, 10]], 5), [[2, 4, 9], [3, 5, 10]]);
  assert.deepEqual(trailOf([[2, 9]], 1), []);
});

test('Nachrutschen führt jeden Block von seinem alten auf seinen neuen Platz', () => {
  const s = { ...roundWith(['bar', 'square'], { target: 9999 }), board: boardFrom(['#.......', '#######.', '##......', '#######.', '#######.']) };
  const { events } = play(s, 'rotateCw', ...times(9, 'right'), 'drop');
  const { board: before } = events.find((e) => e.type === 'landed');
  const { rows, board } = events.find((e) => e.type === 'cleared');
  const shifts = slideOf(rows, board.length);
  assert.equal(Math.max(...shifts), 3);
  board.forEach((row, y) => row.forEach((block, x) => block && assert.deepEqual(before[y - shifts[y]][x], block)));
});

test('Bewegungen enden genau am Ziel und bleiben kurz', () => {
  assert.deepEqual([leftOf(0, 100), leftOf(100, 100), leftOf(500, 100)], [1, 0, 0]);
  assert.ok(slideTime([1, 2, 3, 4]) <= 150);
  assert.deepEqual([reachOf(0, 16), reachOf(END_TIME, 16)], [0, 16]);
  assert.ok(END_TIME < 700);
});
