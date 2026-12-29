import assert from 'node:assert/strict';
import test from 'node:test';
import { dispatch } from '../src/core/game.js';
import de from '../src/lang/de.js';
import { HINTS, hintFor, hintStep } from '../src/ui/hints.js';
import { boardFrom, roundWith } from './helpers.js';

function step(memory, state, command) {
  const out = dispatch(state, command);
  return [hintStep(memory, state, out.state, out.events), out.state];
}
const seen = (...open) => ({ seen: HINTS.filter((id) => !open.includes(id)), count: 0 });

test('Wer tut, was da steht, bekommt den nächsten Hinweis', () => {
  let state = roundWith(['fork', 'fork', 'fork']);
  let memory = { seen: [], count: 0 };
  for (const [hint, command] of [['move', 'left'], ['rotate', 'rotateCw'], ['drop', 'drop'], ['clear', 'left']]) {
    assert.equal(hintFor(memory, state), hint);
    [memory, state] = step(memory, state, command);
  }
  assert.equal(hintFor(memory, state), 'clear');
});

test('Ungenutzte Hinweise geben nach ein paar Steinen auf', () => {
  let state = roundWith(['square', 'square', 'square', 'square', 'square']);
  let memory = seen('move', 'hold');
  for (let i = 0; i < 3; i += 1) {
    assert.equal(hintFor(memory, state), 'move');
    [memory, state] = step(memory, state, 'drop');
  }
  assert.equal(hintFor(memory, state), 'hold');
  assert.equal(memory.count, 0);
});

test('Eine Räumung erledigt „clear“, zwei Reihen auf einmal auch „big“', () => {
  const state = { ...roundWith(['square', 'square']), board: boardFrom(['###..###', '###..###', '#.......']) };
  const [one] = step(seen('clear', 'big'), { ...state, board: boardFrom(['###..###', '#......#']) }, 'drop');
  assert.ok(one.seen.includes('clear'));
  const [two] = step(seen('clear', 'big'), { ...state, board: boardFrom(['###..###', '###..###']) }, 'drop');
  assert.deepEqual(two.seen, HINTS);
});

test('Der erste Stein mit Fähigkeit geht vor, danach ist Ruhe', () => {
  const plain = roundWith(['square', 'square']);
  const able = { ...plain, active: { ...plain.active, piece: { ...plain.active.piece, ability: 'crystal' } } };
  assert.equal(hintFor(seen('ability'), plain), null);
  assert.equal(hintFor(seen('ability', 'hold'), able), 'ability');
  const [memory] = step(seen('ability'), able, 'drop');
  assert.deepEqual(memory.seen, HINTS);
  assert.equal(hintFor(seen('hold'), { ...plain, status: 'won' }), null);
});

test('Jeder Hinweis hat einen Text, allgemein oder für Tasten und Gesten', () => {
  for (const id of HINTS) assert.ok(de[`hint.${id}`] || (de[`hint.${id}.keys`] && de[`hint.${id}.touch`]), id);
});
