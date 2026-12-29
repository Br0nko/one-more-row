import { BASE_SHAPES, createPiece } from './pieces.js';
import { shuffle } from './rng.js';

/** Startdeck: jede Grundform zweimal. */
export function createStarterDeck() {
  return [...BASE_SHAPES, ...BASE_SHAPES].map((shape, i) => createPiece(`s${i + 1}`, shape));
}

/** Füllt `queue` auf `count` Steine auf und mischt das Deck neu, sobald es leer ist. */
export function fillQueue({ deck, pile, queue, rng }, count) {
  if (deck.length === 0) throw new Error('Das Deck ist leer');
  pile = [...pile];
  queue = [...queue];
  while (queue.length < count) {
    if (pile.length === 0) ({ items: pile, rng } = shuffle(deck, rng));
    queue.push(pile.shift());
  }
  return { pile, queue, rng };
}
