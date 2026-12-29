import assert from 'node:assert/strict';
import test from 'node:test';
import { clearRows, fullRows } from '../src/core/board.js';
import { scoreClear } from '../src/core/scoring.js';
import { boardFrom, boardText, play, roundWith, times } from './helpers.js';

const upright = ['rotateCw', ...times(9, 'right')];

test('Volle Reihen verschwinden, alles darüber rutscht nach', () => {
  const board = boardFrom(['#.......', '########', '.#......', '########', '..#.....']);
  assert.deepEqual(fullRows(board), [12, 14]);
  const out = clearRows(board, [12, 14]);
  assert.deepEqual(boardText(out.board, 5), ['........', '........', '#.......', '.#......', '..#.....']);
  assert.equal(out.board.length, 16);
  assert.equal(out.removed.length, 16);
});

for (const [rows, result] of [[1, 40], [2, 160], [3, 360], [4, 640]]) {
  test(`${rows} Reihe(n) geben ${result} Punkte`, () => {
    const s = {
      ...roundWith(['bar', 'square'], { target: 9999 }),
      board: boardFrom(Array(rows).fill('#######.')),
    };
    const { state, events } = play(s, ...upright, 'drop');
    const cleared = events.find((e) => e.type === 'cleared');
    assert.equal(cleared.rows.length, rows);
    assert.equal(cleared.blocks.length, rows * 8);
    assert.equal(state.score, result);
    assert.equal(state.board.flat().filter(Boolean).length, 4 - rows);
  });
}

test('Combo: +1, dann +2; ein Stein ohne Räumung setzt zurück', () => {
  // Jeder waagerechte Balken schließt genau eine Reihe.
  let s = roundWith(times(9, 'bar'), { target: 9999 });
  s = { ...s, board: boardFrom(Array(5).fill('....####')) };
  const clear = [...times(9, 'left'), 'drop'];
  const scores = [];
  for (let i = 0; i < 3; i++) {
    s = play(s, ...clear).state;
    scores.push(s.score);
  }
  assert.deepEqual(scores, [40, 40 + 80, 40 + 80 + 120]);
  assert.equal(s.combo, 3);
  s = play(s, ...times(9, 'right'), 'drop').state; // räumt nichts
  assert.equal(s.combo, 0);
  assert.equal(s.bestCombo, 3);
  const before = s.score;
  s = { ...s, board: boardFrom(['....####']) };
  s = play(s, ...clear).state;
  assert.equal(s.score - before, 40);
});

test('Halten unterbricht die Combo nicht', () => {
  let s = roundWith(times(6, 'bar'), { target: 9999 });
  s = { ...s, board: boardFrom(Array(3).fill('....####')) };
  s = play(s, ...times(9, 'left'), 'drop', 'hold', ...times(9, 'left'), 'drop').state;
  assert.equal(s.score, 120);
});

test('Kette: Steine, Combo, Module (Beispiel aus dem Konzept: 660)', () => {
  const removed = Array.from({ length: 16 }, (_, i) => ({
    x: i % 8, y: 14 + Math.floor(i / 8), block: { stone: i, ability: i === 0 ? 'crystal' : null },
  }));
  const out = scoreClear({ removed, rows: 2, combo: 2, pointsPerBlock: 5, modules: ['greenWave'] });
  assert.equal(out.result, 660);
  assert.deepEqual(out.steps.map((s) => s.source), ['blocks', 'rows', 'ability', 'combo', 'module']);
  assert.deepEqual(out.steps.map((s) => s.id), [null, null, 'crystal', null, 'greenWave']);
});
