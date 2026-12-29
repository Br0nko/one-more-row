import { createStarterDeck } from './deck.js';

// Fertige Zusammenstellungen fürs Testmenü. `abilities` gilt der Reihe nach für das Startdeck.
const rep = (n, ability) => Array(n).fill(ability);

export const PRESETS = {
  starter: { abilities: [], modules: [] },
  sandstorm: { abilities: rep(9, 'sand'), modules: ['sandcastle', 'aftershock'] },
  demolition: { abilities: [...rep(4, 'bomb'), ...rep(6, 'crystal')], modules: ['recycler'] },
  pact: { abilities: rep(7, 'curse'), modules: ['ritual', 'seal'] },
};

export function presetSetup(name) {
  const { abilities, modules } = PRESETS[name];
  return {
    deck: createStarterDeck().map((piece, i) => ({ ...piece, ability: abilities[i] ?? null })),
    modules: [...modules],
  };
}
