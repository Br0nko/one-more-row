import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { createRound, dispatch, stonesLeft } from '../src/core/game.js';
import de from '../src/lang/de.js';
import en from '../src/lang/en.js';
import { boardFrom, play, roundWith, times } from './helpers.js';

const upright = ['rotateCw', ...times(9, 'right')];

test('Sieg, sobald das Ziel erreicht ist; danach gelten keine Befehle mehr', () => {
  const s = { ...roundWith(['bar', 'square']), board: boardFrom(Array(4).fill('#######.')) };
  const { state, events } = play(s, ...upright, 'drop');
  assert.equal(state.status, 'won');
  assert.equal(state.score, 640);
  assert.equal(events.at(-1).type, 'won');
  assert.deepEqual(dispatch(state, 'drop'), { state, events: [] });
});

test('Genau das Ziel reicht, ein Punkt weniger nicht', () => {
  const s = (score) => ({ ...roundWith(['bar', 'square']), score, board: boardFrom(['#######.']) });
  assert.equal(play(s(460), ...upright, 'drop').state.status, 'won');
  assert.equal(play(s(459), ...upright, 'drop').state.status, 'playing');
});

test('Sieg mit dem 24. Stein zählt', () => {
  const s = { ...roundWith(['bar']), placed: 23, board: boardFrom(Array(4).fill('#######.')) };
  assert.equal(play(s, ...upright, 'drop').state.status, 'won');
});

test('Niederlage nach 24 Steinen', () => {
  let s = roundWith(['square']);
  for (let i = 0; i < 24; i++) {
    assert.equal(s.status, 'playing');
    assert.equal(stonesLeft(s), 24 - i);
    s = { ...play(s, 'drop').state, board: boardFrom([]) };
  }
  assert.equal(s.status, 'lost');
  assert.equal(s.reason, 'stones');
  assert.equal(stonesLeft(s), 0);
});

test('Ablegen in den Startreihen ist erlaubt; verloren erst, wenn der nächste nicht passt', () => {
  let s = roundWith(times(9, 'square'));
  for (let i = 0; i < 7; i++) s = play(s, 'drop').state;
  assert.equal(s.status, 'playing');
  // Der achte Stein landet am Rand der Startzone und versperrt nichts.
  const side = play({ ...s, board: boardFrom(Array(14).fill('##......')) }, ...times(9, 'left'), 'drop').state;
  assert.equal(side.status, 'playing');
  assert.ok(side.board[0][0] && side.board[1][1]);
  s = play(s, 'drop').state;
  assert.equal(s.status, 'lost');
  assert.equal(s.reason, 'blocked');
});

test('Zufällige Runden: Zustand bleibt gültig und endet immer', () => {
  const commands = ['left', 'right', 'lower', 'rotateCw', 'rotateCcw', 'hold', 'drop'];
  for (let seed = 0; seed < 200; seed++) {
    let { state } = createRound({ seed });
    let r = seed;
    for (let i = 0; state.status === 'playing'; i++) {
      assert.ok(i < 5000);
      r = (Math.imul(r, 1103515245) + 12345) >>> 0;
      state = dispatch(state, commands[(r >>> 16) % commands.length]).state;
      assert.ok(state.board.every((row) => !row.every(Boolean)));
      assert.equal(state.queue.length, 5);
    }
    assert.ok(state.placed <= 24);
    assert.deepEqual(JSON.parse(JSON.stringify(state)), state);
  }
});

test('Der Kern benutzt weder DOM noch Canvas noch Math.random', () => {
  const dir = new URL('../src/core/', import.meta.url);
  for (const file of readdirSync(dir)) {
    const code = readFileSync(new URL(file, dir), 'utf8').replace(/\/\/.*|\/\*[\s\S]*?\*\//g, '');
    assert.doesNotMatch(code, /Math\.random|\bdocument\b|\bwindow\b|canvas|Date\b|\.\.\/ui/i, file);
  }
});

test('Beide Sprachdateien haben dieselben Schlüssel, der Neustart heißt überall gleich', () => {
  assert.deepEqual(Object.keys(de).sort(), Object.keys(en).sort());
  assert.equal(de.restart, 'One More Row');
  assert.equal(en.restart, 'One More Row');
});
