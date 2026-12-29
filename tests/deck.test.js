import assert from 'node:assert/strict';
import test from 'node:test';
import { createStarterDeck } from '../src/core/deck.js';
import { createRound } from '../src/core/game.js';
import { play, times } from './helpers.js';

/** Zieht n Steine, indem das Feld nach jedem Stein geleert wird. */
function draw(seed, n) {
  let { state } = createRound({ seed, stones: 999 });
  const empty = state.board;
  const out = [];
  while (out.length < n) {
    out.push(state.active.piece);
    state = { ...play(state, 'drop').state, board: empty };
  }
  return out;
}

test('Startdeck: 14 Steine mit eigener Kennung, jede Form zweimal zu 4 Blöcken', () => {
  const deck = createStarterDeck();
  assert.equal(deck.length, 14);
  assert.equal(new Set(deck.map((p) => p.id)).size, 14);
  const counts = Object.groupBy(deck, (p) => p.shape);
  assert.equal(Object.keys(counts).length, 7);
  assert.ok(Object.values(counts).every((l) => l.length === 2));
});

test('Jeder Durchgang spielt das ganze Deck einmal, dann wird neu gemischt', () => {
  const ids = draw(42, 42).map((p) => p.id);
  const rounds = [ids.slice(0, 14), ids.slice(14, 28), ids.slice(28)];
  for (const r of rounds) assert.equal(new Set(r).size, 14);
  assert.notDeepEqual(rounds[0], rounds[1]);
});

test('Gleicher Startwert, gleiche Folge; anderer Startwert, andere Folge', () => {
  assert.deepEqual(draw(7, 30), draw(7, 30));
  assert.notDeepEqual(draw(7, 30), draw(8, 30));
});

test('Vorschau zeigt immer 5 Steine und stimmt', () => {
  let { state } = createRound({ seed: 3 });
  for (let i = 0; i < 6; i++) {
    assert.equal(state.queue.length, 5);
    const [next] = state.queue;
    state = play(state, ...times(i % 2 ? 9 : 0, 'left'), 'drop').state;
    assert.equal(state.active.piece.id, next.id);
  }
});
