import { isResting } from '../src/core/game.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import { landing } from '../src/core/game.js';
import { activeCells } from '../src/core/rotation.js';
import { boardFrom, boardText, play, roundWith, times } from './helpers.js';

test('Start: leeres Feld, Stein mittig in den Startreihen', () => {
  for (const shape of ['bar', 'square', 'fork', 'hookLeft', 'hookRight', 'stepUp', 'stepDown']) {
    const s = roundWith([shape]);
    assert.equal(s.board.length, 16);
    assert.ok(s.board.flat().every((b) => b === null));
    const cells = activeCells(s.active);
    assert.equal(Math.max(...cells.map(([, y]) => y)), 1, shape);
    assert.ok(cells.every(([x]) => x >= 2 && x <= 5), shape);
  }
});

test('Schieben endet an beiden Wänden', () => {
  const s = roundWith(['square']);
  const xs = (st) => activeCells(st.active).map(([x]) => x);
  assert.equal(Math.min(...xs(play(s, ...times(20, 'left')).state)), 0);
  assert.equal(Math.max(...xs(play(s, ...times(20, 'right')).state)), 7);
  assert.equal(play(s, ...times(4, 'left')).events.at(-1).type, 'rejected');
});

test('Schieben wird durch Blöcke gestoppt', () => {
  const s = { ...roundWith(['square']), board: boardFrom(['..#.....', '..#.....']) };
  const { state } = play(s, ...times(20, 'lower'), 'left');
  assert.equal(state.active.x, 3);
});

test('Senken legt nie ab, auch nicht am Boden', () => {
  const { state } = play(roundWith(['square']), ...times(50, 'lower'));
  assert.equal(state.placed, 0);
  assert.equal(state.active.y, 14);
  assert.ok(state.board.flat().every((b) => !b));
  assert.equal(play(state, 'left').state.active.x, state.active.x - 1);
});

test('Stein lässt sich unter einen Überhang schieben und dort ablegen', () => {
  const s = { ...roundWith(['square']), board: boardFrom(['##......', '........', '........']) };
  const { state } = play(s, ...times(20, 'lower'), ...times(3, 'left'), 'drop');
  assert.deepEqual(boardText(state.board, 3), ['##......', '##......', '##......']);
});

test('Fallen lassen legt an der Schattenstelle ab', () => {
  const s = { ...roundWith(['square', 'bar']), board: boardFrom(['...#....']) };
  const cells = activeCells(landing(s));
  const { state, events } = play(s, 'drop');
  assert.deepEqual(events[0].cells, cells);
  for (const [x, y] of cells) assert.equal(state.board[y][x].pieceId, 't0');
  assert.equal(state.placed, 1);
  assert.equal(state.active.piece.shape, 'bar');
});

test('Blöcke merken sich Deckstein und abgelegten Stein', () => {
  const { state } = play(roundWith(['square', 'square']), 'drop', 'drop');
  const blocks = state.board.flat().filter(Boolean);
  assert.deepEqual(blocks.map((b) => b.stone).sort(), [1, 1, 1, 1, 2, 2, 2, 2]);
  assert.deepEqual([...new Set(blocks.map((b) => b.pieceId))].sort(), ['t0', 't1']);
});

test('dispatch verändert den alten Zustand nicht', () => {
  const s = roundWith(['fork', 'bar']);
  const before = JSON.stringify(s);
  play(s, 'left', 'rotateCw', 'hold', 'drop');
  assert.equal(JSON.stringify(s), before);
});

test('isResting: erst wahr, wenn der Stein nicht weiter sinken kann', () => {
  const s = roundWith(['square']);
  assert.equal(isResting(s), false);
  assert.equal(isResting(play(s, ...times(13, 'lower')).state), false);
  assert.equal(isResting(play(s, ...times(14, 'lower')).state), true);
  assert.equal(isResting({ ...s, active: null }), false);
});
