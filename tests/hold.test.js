import assert from 'node:assert/strict';
import test from 'node:test';
import { boardFrom, play, roundWith, times } from './helpers.js';

test('Halten parkt den Stein, holt den nächsten und verbraucht keinen Stein', () => {
  const { state } = play(roundWith(['fork', 'bar', 'square']), 'hold');
  assert.equal(state.held.shape, 'fork');
  assert.equal(state.active.piece.shape, 'bar');
  assert.equal(state.queue[0].shape, 'square');
  assert.equal(state.queue.length, 5);
  assert.equal(state.placed, 0);
});

test('Nur einmal pro abgelegtem Stein, danach wieder', () => {
  const once = play(roundWith(['fork', 'bar', 'square', 'fork']), 'hold').state;
  const again = play(once, 'hold');
  assert.equal(again.events[0].type, 'rejected');
  assert.deepEqual(again.state, once);
  const { state } = play(once, 'drop', 'hold');
  assert.equal(state.active.piece.shape, 'fork');
  assert.equal(state.held.shape, 'square');
});

test('Getauschter Stein kommt oben in Grundausrichtung', () => {
  const s = play(roundWith(['fork', 'bar', 'square']), 'rotateCw', ...times(5, 'lower'), 'hold', 'drop', 'hold').state;
  assert.equal(s.active.piece.shape, 'fork');
  assert.equal(s.active.rot, 0);
  assert.equal(s.active.y, 0);
});

test('Passt der getauschte Stein nicht, wird Halten abgelehnt', () => {
  // Der Balken würde oben blockiert, der Quadratstein steht frei.
  const s = roundWith(['square', 'bar']);
  const board = boardFrom(['........', '..#.....', ...Array(14).fill('........')]);
  const before = { ...s, board };
  const { state, events } = play(before, 'hold');
  assert.equal(events[0].type, 'rejected');
  assert.deepEqual(state, before);
  assert.equal(state.status, 'playing');
});
