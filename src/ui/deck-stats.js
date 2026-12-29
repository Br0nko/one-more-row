import { styleCounts } from '../core/effects.js';

// Zählt für die Übersicht im Shop, was im Deck steckt. Rein und getestet.

function ranked(counts) {
  const list = Object.entries(counts).map(([id, count]) => ({ id, count })).sort((a, b) => b.count - a.count);
  const even = list.length > 1 && list[0].count === list.at(-1).count; // nichts sticht heraus
  return list.map((entry) => ({ ...entry, most: !even && entry.count === list[0].count }));
}

const count = (ids) => ids.reduce((sum, id) => ({ ...sum, [id]: (sum[id] ?? 0) + 1 }), {});

/**
 * Je Gruppe [{ id, count, most }], das Häufigste zuerst; most gilt auch bei Gleichstand, aber nicht, wenn alles gleich oft vorkommt.
 * style zählt wie der Wegweiser Steine und Module, plain sind die Steine ohne Fähigkeit.
 */
export function deckStats({ deck, modules }) {
  return {
    color: ranked(count(deck.map((p) => p.color))),
    shape: ranked(count(deck.map((p) => p.shape))),
    ability: ranked(count(deck.map((p) => p.ability).filter(Boolean))),
    style: ranked(styleCounts(modules, deck)),
    plain: deck.filter((p) => !p.ability).length,
  };
}
