import { neighbours } from './board.js';
import { MODULE_SLOTS } from './config.js';

// Fähigkeiten und Module als Datenlisten.
//
// Jede Spielweise hat gleich viel: zwei einfache Module, ein seltenes starkes und einen eigenen Stein.
// 'generic' passt in jeden Build. Ein Test prüft die Aufteilung.
//
// onClear(ctx) liefert Effekte { op, value }:
//   'points' addiert Punkte, 'multi' addiert Multi, 'times' multipliziert Multi.
// ctx: removed, rows, combo, points, multi sowie facts (siehe game.js):
//   board ist das Feld nach dem Landen, aber vor dem Räumen, remaining die Blöcke danach, deck das Deck,
//   shape, ability und placed gehören zum gelandeten Stein (ability nach dem Spiegeln),
//   waited: Steine ohne Räumung direkt davor (Geduld), echo: Punkte der vorigen Räumung in Folge, charge und blasts:
//   Punkte und Zahl gesprengter Blöcke seit der letzten Räumung. paid sind die geräumten Blöcke,
//   die Punkte geben (Zöllner).

export const PLAYSTYLES = ['generic', 'big', 'combo', 'clean', 'patience', 'gold', 'shape', 'color', 'sand', 'bomb', 'curse'];

const CRYSTAL_POINTS = 30;
const RESONANCE_POINTS = 20;
const LEAD_POINTS = 60;
const CURSE_FACTOR = 1.5; // bei 2 wächst der Multi mit jedem Fluch ins Uferlose
const BATTERY_POINTS = 10; // je Stein, der nach ihm abgelegt wurde
const TWIN_POINTS = 40;
const CONTRAST_POINTS = 15;
const SPRINT_STONES = 6;
const MONO_BLOCKS = 6;
const COINS_PER_MULTI = 5;
const SORTED_FROM = 3; // so viele gleiche Steine braucht das Deck, damit sie zählen
const SORTED_MAX = 5;
const RAINBOW_COLORS = 5;
const NEARLY_BLOCKS = 6;
const HEAVY_ROWS = 3;
const MAX_BLAST_MULTI = 8;
const MAX_SAVINGS = 100;
const BOILER_POINTS = 15; // je Stein ohne Räumung, wie die nächsten Werte auch
const MAX_BOILER = 120;
const BREATH_FROM = 4;
const STONES_PER_MULTI = 2;
const MAX_FLOOD = 5;
const SPRING_POINTS = 20;
const MAX_SPRING = 100;

// Wie oft ein Modul angeboten wird
const GENERIC_WEIGHT = 2; // hilft jedem Build
const RARE_WEIGHT = 0.35; // Multi wirkt am stärksten
const SUPPLIER_WEIGHT = 1;
const SLOT_WEIGHT = 0.3; // mehr Plätze sollen selten bleiben
export const CURSE_COINS = 3;
export const MAX_EXTRA_STONES = 5; // je Runde, sonst ginge sie mit genug Nachschub nie zu Ende
export const STARTER_DECK_SIZE = 14;

const points = (value) => (value > 0 ? [{ op: 'points', value }] : []);
const multi = (value) => (value > 0 ? [{ op: 'multi', value }] : []);
const colorsOf = (removed) => new Set(removed.map(({ block }) => block.color));

/** Wie oft jeder Wert vorkommt. */
function tally(values) {
  const count = {};
  for (const value of values) count[value] = (count[value] ?? 0) + 1;
  return count;
}

/** Die häufigsten Werte einer Eigenschaft im Deck und wie viele Steine sie haben. */
function mostCommon(deck, key) {
  const count = tally(deck.map((piece) => piece[key]));
  const most = Math.max(...Object.values(count));
  return { most, values: Object.keys(count).filter((value) => count[value] === most) };
}

/** Geräumte Blöcke in der häufigsten Form oder Farbe des Decks; bei Gleichstand zählt, was mehr bringt. */
function homeBlocks(paid, deck, key) {
  const cleared = tally(paid.map(({ block }) => block[key]));
  return Math.max(...mostCommon(deck, key).values.map((value) => cleared[value] ?? 0));
}

const setMulti = (deck, key) => Math.min(SORTED_MAX, mostCommon(deck, key).most - SORTED_FROM + 1);

/** Verschiedene Steine unter den Blöcken, auf die test zutrifft. */
const stonesWith = (blocks, test) => new Set(blocks.filter(({ block }) => test(block)).map(({ block }) => block.stone)).size;
const cursesIn = (removed) => stonesWith(removed, (block) => block.ability === 'curse');

/**
 * onClear wird einmal je Stein aufgerufen, ctx.stoneBlocks sind seine geräumten Blöcke.
 * style:        Spielweise
 * weight:       wie oft sie angeboten wird, sonst 1
 * blockPoints:  Zusatzwert eines Blocks, wenn er gesprengt statt geräumt wird
 * fixed:        lässt sich nicht drehen
 * coins:        Münzen beim Räumen, einmal je Stein und Räumung
 * extraStone:   +1 Stein für die Runde, wenn der letzte seiner Blöcke geräumt wird
 * copiesBelow, crumbles, digs: Effekte beim Landen, siehe landing.js
 */
export const ABILITIES = {
  crystal: {
    style: 'generic',
    blockPoints: CRYSTAL_POINTS,
    onClear: ({ stoneBlocks }) => points(CRYSTAL_POINTS * stoneBlocks.length),
  },
  battery: { style: 'generic', onClear: ({ stoneBlocks, placed }) => points(BATTERY_POINTS * (placed - stoneBlocks[0].block.stone)) },
  contrast: { style: 'generic', onClear: ({ removed }) => points(CONTRAST_POINTS * colorsOf(removed).size) },
  lead: { style: 'generic', fixed: true, onClear: () => points(LEAD_POINTS) },
  mirror: { style: 'generic', copiesBelow: true },
  refill: { style: 'generic', extraStone: true },
  ember: { style: 'generic', weight: RARE_WEIGHT, onClear: ({ stoneBlocks }) => multi(stoneBlocks.length) },
  impact: { style: 'big', onClear: ({ rows }) => points(25 * rows) },
  spark: { style: 'combo', onClear: ({ combo }) => points(combo >= 2 ? 25 * combo : 0) },
  wax: { style: 'clean', onClear: ({ remaining }) => points(remaining === 0 ? 100 : 0) },
  spring: { style: 'patience', onClear: ({ waited }) => points(Math.min(MAX_SPRING, SPRING_POINTS * waited)) },
  penny: { style: 'gold', coins: 1 },
  twin: {
    style: 'shape',
    onClear: ({ stoneBlocks, removed }) =>
      points(TWIN_POINTS * (stonesWith(removed, (block) => block.shape === stoneBlocks[0].block.shape) - 1)),
  },
  resonance: {
    // nur Blöcke anderer Steine, jeder höchstens einmal
    style: 'color',
    onClear: ({ stoneBlocks, board }) => {
      const { stone, color } = stoneBlocks[0].block;
      const cells = stoneBlocks.map(({ x, y }) => [x, y]);
      return points(RESONANCE_POINTS
        * neighbours(board, cells).filter(({ block }) => block.stone !== stone && block.color === color).length);
    },
  },
  sand: { style: 'sand', crumbles: true },
  bomb: { style: 'bomb', digs: true },
  curse: { style: 'curse', onClear: () => [{ op: 'times', value: CURSE_FACTOR }] },
};

/**
 * onClear wird von links nach rechts aufgerufen.
 * style: Spielweise, rare: das seltene starke Modul seiner Spielweise
 * extraCombo:  zusätzliche Combo-Schritte; ctx.ability ist die Fähigkeit des gelandeten Steins
 * storesBlast: gesprengte Punkte werden mit diesem Faktor für die nächste Räumung gesammelt (state.charge)
 * countsBlast: gesprengte Blöcke werden für die nächste Räumung gezählt (state.blasts)
 * waivesCurse: liegen gebliebene Fluchsteine kosten nichts
 * interest:    am Rundenende +1 Münze je `per` Münzen im Besitz, höchstens `max`
 *
 * helper: Helfer. Module, die Punkte, Multi oder Münzen bringen, belegen einen Platz. Helfer wirken nur
 * zwischen den Runden (Shop, Plätze), belegen keinen und kommen nicht in den Zustand der Runde.
 *   discount (Münzen Rabatt je Karte), extraOffers (mehr Karten), freeReroll (erstes Würfeln je Shop gratis),
 *   supplies (diese Kartenart kommt doppelt so oft), guides (Module der häufigsten Spielweise öfter),
 *   slots (zusätzliche Plätze)
 * weight: wie oft das Modul im Verhältnis zu anderen angeboten wird, sonst nach style und rare, siehe weightOf()
 */
export const MODULES = {
  // Allgemein
  cornerstone: { style: 'generic', onClear: () => points(30) },
  polish: { style: 'generic', onClear: ({ paid }) => points(2 * paid.length) },
  talent: { style: 'generic', onClear: ({ paid }) => points(15 * paid.filter(({ block }) => block.ability).length) },
  rainbow: { style: 'generic', onClear: ({ removed }) => points(colorsOf(removed).size >= RAINBOW_COLORS ? 40 : 0) },
  tower: { style: 'generic', onClear: ({ height }) => points(height >= 10 ? 60 : 0) },
  finalSprint: { style: 'generic', onClear: ({ left }) => points(left < SPRINT_STONES ? 80 : 0) },
  slimDeck: { style: 'generic', onClear: ({ deckSize }) => points(15 * (STARTER_DECK_SIZE - deckSize)) },
  amplifier: { style: 'generic', rare: true, onClear: () => multi(2) },
  // Große Räumung
  bulk: { style: 'big', onClear: ({ rows }) => points(40 * (rows - 1)) },
  heavyLoad: { style: 'big', onClear: ({ rows }) => points(rows >= HEAVY_ROWS ? 120 : 0) },
  jackpot: { style: 'big', rare: true, onClear: ({ rows }) => (rows >= 4 ? [{ op: 'times', value: 2 }] : []) },
  // Combo
  metronome: { style: 'combo', onClear: ({ combo }) => points(combo >= 2 ? 20 * combo : 0) },
  echo: { style: 'combo', onClear: ({ echo }) => points(Math.floor(echo / 2)) },
  greenWave: { style: 'combo', rare: true, onClear: ({ combo }) => (combo >= 2 ? [{ op: 'times', value: 2 }] : []) },
  // Leergeräumt
  broom: { style: 'clean', onClear: ({ remaining }) => points(remaining === 0 ? 100 : 0) },
  nearly: { style: 'clean', onClear: ({ remaining }) => points(remaining <= NEARLY_BLOCKS ? 60 : 0) },
  spotless: { style: 'clean', rare: true, onClear: ({ remaining }) => multi(remaining === 0 ? 5 : 0) },
  // Geduld
  boiler: { style: 'patience', onClear: ({ waited }) => points(Math.min(MAX_BOILER, BOILER_POINTS * waited)) },
  longBreath: { style: 'patience', onClear: ({ waited }) => points(waited >= BREATH_FROM ? 80 : 0) },
  floodgate: { style: 'patience', rare: true, onClear: ({ waited }) => multi(Math.min(MAX_FLOOD, Math.floor(waited / STONES_PER_MULTI))) },
  // Gold
  savings: { style: 'gold', onClear: ({ coins }) => points(Math.min(MAX_SAVINGS, 5 * coins)) },
  interest: { style: 'gold', interest: { per: 5, max: 3 } },
  piggy: { style: 'gold', rare: true, onClear: ({ coins }) => multi(Math.min(5, Math.floor(coins / COINS_PER_MULTI))) },
  // Form
  homeShape: { style: 'shape', onClear: ({ paid, deck }) => points(10 * homeBlocks(paid, deck, 'shape')) },
  series: {
    style: 'shape',
    onClear: ({ shape, deck }) => {
      const { most, values } = mostCommon(deck, 'shape');
      return points(most >= SORTED_FROM && values.includes(shape) ? 50 : 0);
    },
  },
  sorted: { style: 'shape', rare: true, onClear: ({ deck }) => multi(setMulti(deck, 'shape')) },
  // Farbe
  homeColor: { style: 'color', onClear: ({ paid, deck }) => points(10 * homeBlocks(paid, deck, 'color')) },
  mono: {
    style: 'color',
    onClear: ({ removed }) => points(
      Object.values(tally(removed.map(({ y, block }) => `${y}/${block.color}`))).some((n) => n >= MONO_BLOCKS) ? 60 : 0,
    ),
  },
  dyed: { style: 'color', rare: true, onClear: ({ deck }) => multi(setMulti(deck, 'color')) },
  // Sand
  sandcastle: { style: 'sand', onClear: ({ paid }) => points(15 * paid.filter(({ block }) => block.ability === 'sand').length) },
  dune: { style: 'sand', onClear: ({ ability }) => points(ability === 'sand' ? 60 : 0) },
  aftershock: { style: 'sand', rare: true, extraCombo: ({ ability }) => (ability === 'sand' ? 2 : 0) },
  // Bombe
  recycler: { style: 'bomb', storesBlast: 3, onClear: ({ charge }) => points(charge) },
  blaster: { style: 'bomb', onClear: ({ ability }) => points(ability === 'bomb' ? 60 : 0) },
  chain: { style: 'bomb', rare: true, countsBlast: true, onClear: ({ blasts }) => multi(Math.min(MAX_BLAST_MULTI, blasts)) },
  // Fluch
  seal: { style: 'curse', waivesCurse: true },
  ritual: { style: 'curse', onClear: ({ removed }) => points(40 * cursesIn(removed)) },
  coven: { style: 'curse', rare: true, onClear: ({ removed }) => multi(3 * (cursesIn(removed) - 1)) },
  // Helfer
  regular: { helper: true, discount: 1 },
  showcase: { helper: true, extraOffers: 1 },
  freeRoll: { helper: true, freeReroll: true },
  guidepost: { helper: true, guides: true },
  stoneSupplier: { helper: true, weight: SUPPLIER_WEIGHT, supplies: 'stone' },
  colorSupplier: { helper: true, weight: SUPPLIER_WEIGHT, supplies: 'color' },
  moduleSupplier: { helper: true, weight: SUPPLIER_WEIGHT, supplies: 'module' },
  abilitySupplier: { helper: true, weight: SUPPLIER_WEIGHT, supplies: 'ability' },
  removeSupplier: { helper: true, weight: SUPPLIER_WEIGHT, supplies: 'remove' },
  extension: { helper: true, weight: SLOT_WEIGHT, slots: 1 },
  attic: { helper: true, weight: SLOT_WEIGHT, slots: 1 },
};

/** Wie oft das Modul im Verhältnis zu anderen angeboten wird. */
export const weightOf = (id) => {
  const { weight, rare, style, helper } = MODULES[id];
  if (rare) return RARE_WEIGHT;
  return weight ?? (helper || style === 'generic' ? GENERIC_WEIGHT : 1);
};

/** Wie oft jede Spielweise vorkommt, gezählt an Modulen und Steinen; allgemeine zählen nicht. */
export function styleCounts(modules, deck) {
  const styles = [...modules.map((id) => MODULES[id].style), ...deck.map(({ ability }) => ABILITIES[ability]?.style)];
  return tally(styles.filter((style) => style && style !== 'generic'));
}

/** Die häufigsten Spielweisen eines Runs. */
export function leadingStyles(modules, deck) {
  const count = styleCounts(modules, deck);
  const most = Math.max(...Object.values(count));
  return Object.keys(count).filter((style) => count[style] === most);
}

export const isHelper = (id) => Boolean(MODULES[id].helper);

/** Module, die werten und deshalb einen Platz belegen. */
export const slotted = (modules) => modules.filter((id) => !isHelper(id));

/** Plätze insgesamt, Erweiterungen eingerechnet. */
export const slotsOf = (modules) => modules.reduce((sum, id) => sum + (MODULES[id].slots ?? 0), MODULE_SLOTS);

/** Passt dieses Modul noch dazu? */
export const hasRoom = (modules, id) => isHelper(id) || slotted(modules).length < slotsOf(modules);
