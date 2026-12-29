import assert from 'node:assert/strict';
import test from 'node:test';
import { createStarterDeck } from '../src/core/deck.js';
import { leadingStyles } from '../src/core/effects.js';
import { deckStats } from '../src/ui/deck-stats.js';

test('Startdeck: jede Grundform zweimal, alles gleich häufig, keine Fähigkeit', () => {
  const stats = deckStats({ deck: createStarterDeck(), modules: [] });
  assert.equal(stats.shape.length, 7);
  assert.ok(stats.shape.every((e) => e.count === 2 && !e.most));
  assert.equal(stats.color.reduce((sum, e) => sum + e.count, 0), 14);
  assert.deepEqual([stats.ability, stats.style, stats.plain], [[], [], 14]);
});

test('Das Häufigste steht vorn, Spielweisen zählen Steine und Module', () => {
  const deck = createStarterDeck().map((p, i) => ({ ...p, color: i < 9 ? 'pink' : 'red', ability: ['sand', 'sand', 'bomb', 'crystal'][i] ?? null }));
  const modules = ['dune', 'tower', 'guidepost', 'blaster'];
  const stats = deckStats({ deck, modules });
  assert.deepEqual(stats.color, [{ id: 'pink', count: 9, most: true }, { id: 'red', count: 5, most: false }]);
  assert.deepEqual(stats.ability[0], { id: 'sand', count: 2, most: true });
  assert.deepEqual(stats.style, [{ id: 'sand', count: 3, most: true }, { id: 'bomb', count: 2, most: false }]);
  assert.deepEqual(stats.style.filter((e) => e.most).map((e) => e.id), leadingStyles(modules, deck));
  assert.equal(stats.plain, 10);
});
