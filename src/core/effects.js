import { neighbours } from './board.js';
import { MODULE_SLOTS } from './config.js';

// Fähigkeiten und Module als Datenlisten.
//
// Jede Spielweise hat gleich viel: fünf Module (zwei einfache, ein besonderes, ein seltenes mit Multi,
// eine Rarität, die eine Regel ändert), einen Händler und einen eigenen Stein.
// 'generic' passt in jeden Build. Ein Test prüft die Aufteilung.
//
// onClear(ctx) liefert Effekte { op, value }:
//   'points' addiert Punkte, 'multi' addiert Multi, 'times' multipliziert Multi.
// ctx: removed, rows, combo, points, multi sowie facts (siehe game.js):
//   board ist das Feld nach dem Landen, aber vor dem Räumen, remaining die Blöcke danach, deck das Deck,
//   shape, ability und placed gehören zum gelandeten Stein (ability nach dem Spiegeln),
//   waited: Steine ohne Räumung direkt davor (Geduld), echo: Punkte der vorigen Räumung in Folge, charge und blasts:
//   Punkte und Zahl gesprengter Blöcke seit der letzten Räumung, drift: Reihen, die Sand seither fiel.
//   freeCols: leere Spalten danach, favour: siehe favourites(). paid sind die geräumten Blöcke,
//   die Punkte geben (Zöllner).

export const PLAYSTYLES = ['generic', 'big', 'combo', 'clean', 'patience', 'gold', 'shape', 'color', 'sand', 'bomb', 'curse'];

const CRYSTAL_POINTS = 30;
const RESONANCE_POINTS = 20;
const LEAD_POINTS = 60;
const CURSE_FACTOR = 1.5; // bei 2 wächst der Multi mit jedem Fluch ins Uferlose
const BATTERY_POINTS = 10; // je Stein, der nach ihm abgelegt wurde
const TWIN_POINTS = 40;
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
const RESERVOIR_FROM = 3;
const MAX_MINT = 3; // Münzen je Runde
const LINEUP_POINTS = 25;
const DRIFT_POINTS = 10;
const MAX_DRIFT = 100;
const CRATER_BLOCKS = 3;
const DOUBLE_POINTS = 10; // je gesprengtem Block
const OPENING_STONES = 6;

// Wie oft ein Modul angeboten wird
const GENERIC_WEIGHT = 2; // hilft jedem Build
/** Seltenheit wie bei den Formen: Punkte sind normal, Multi ist selten, geänderte Regeln sind Raritäten. */
const TIER_WEIGHT = { common: 1, uncommon: 0.6, rare: 0.35, veryRare: 0.2 };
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

/**
 * Die häufigsten Werte einer Eigenschaft im Deck. sure zählt sicher, von den gleich häufigen ties zählen `open`.
 * most: Steine zusammen. favour.shape.extra und favour.color.wide kommen von Gussform und Zweiklang.
 */
function favourites({ deck, favour = {} }, key) {
  const { extra = 0, wide = 1 } = favour[key] ?? {};
  const count = tally(deck.map((piece) => piece[key]));
  const ids = Object.keys(count).sort((a, b) => count[b] - count[a]);
  const top = ids.slice(0, wide);
  const edge = count[top.at(-1)];
  const sure = ids.filter((id) => count[id] > edge);
  return { most: top.reduce((sum, id) => sum + count[id], extra), sure, ties: ids.filter((id) => count[id] === edge), open: top.length - sure.length };
}

const total = (values) => values.reduce((sum, n) => sum + n, 0);

/** Summe über die häufigsten Werte; bei Gleichstand zählt, was mehr bringt. */
const bestOf = ({ sure, ties, open }, valueOf) =>
  total(sure.map(valueOf)) + total(ties.map(valueOf).sort((a, b) => b - a).slice(0, open));

/** Geräumte Blöcke in der häufigsten Form oder Farbe des Decks. */
function homeBlocks(ctx, key) {
  const cleared = tally(ctx.paid.map(({ block }) => block[key]));
  return bestOf(favourites(ctx, key), (value) => cleared[value] ?? 0);
}

const setMulti = (ctx, key) => Math.min(SORTED_MAX, favourites(ctx, key).most - SORTED_FROM + 1);

/** Verschiedene Steine unter den Blöcken, auf die test zutrifft. */
const stonesWith = (blocks, test) => new Set(blocks.filter(({ block }) => test(block)).map(({ block }) => block.stone)).size;
const cursesIn = (removed) => stonesWith(removed, (block) => block.ability === 'curse');

/**
 * onClear wird einmal je Stein aufgerufen, ctx.stoneBlocks sind seine geräumten Blöcke.
 * style:        Spielweise
 * rarity:       wie bei den Modulen, sonst normal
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
  lead: { style: 'generic', fixed: true, onClear: () => points(LEAD_POINTS) },
  mirror: { style: 'generic', copiesBelow: true },
  refill: { style: 'generic', extraStone: true },
  ember: { style: 'generic', rarity: 'rare', onClear: ({ stoneBlocks }) => multi(stoneBlocks.length) },
  impact: { style: 'big', onClear: ({ rows }) => points(25 * rows) },
  spark: { style: 'combo', onClear: ({ combo }) => points(combo >= 2 ? 25 * combo : 0) },
  wax: { style: 'clean', onClear: ({ remaining }) => points(remaining === 0 ? 100 : 0) },
  spring: { style: 'patience', onClear: ({ waited }) => points(Math.min(MAX_SPRING, SPRING_POINTS * waited)) },
  penny: { style: 'gold', coins: 1 },
  twin: {
    style: 'shape',
    onClear: ({ stoneBlocks, paid }) =>
      points(TWIN_POINTS * (stonesWith(paid, (block) => block.shape === stoneBlocks[0].block.shape) - 1)),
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
 * style: Spielweise, rarity: 'uncommon' | 'rare' (gibt Multi) | 'veryRare' (ändert eine Regel), sonst normal
 * extraCombo:  zusätzliche Combo-Schritte; ctx.ability ist die Fähigkeit des gelandeten Steins
 * storesBlast: Punkte gesprengter Blöcke werden für die nächste Räumung gesammelt (state.charge)
 * countsBlast: gesprengte Blöcke werden für die nächste Räumung gezählt (state.blasts)
 * waivesCurse: liegen gebliebene Fluchsteine kosten nichts
 * gains:       (ctx) => { coins, stones } zusätzlich zu den Punkten; ctx.minted: Münzen, die mint schon gab
 * comboRests:  so viele Steine ohne Räumung übersteht die Combo
 * emptyUpTo:   bis zu so vielen Blöcken gilt das Feld als leer
 * keepsWait:   nach dem Räumen bleibt die halbe Wartezeit
 * stonesPerCoin: ersetzt den Wert aus REWARDS
 * extraShape:  die häufigste Form zählt so viel mehr, extraColors: so viele Farben zählen zusätzlich mit
 * storesFall:  Reihen, die Sand fällt, werden für die nächste Räumung gezählt (state.drift)
 * sandNext:    der Stein nach Sand wird zu Sand
 * extraDigs:   Bomben sprengen so oft zusätzlich
 * copiesLeft:  wirkt wie das Modul links daneben, siehe acting()
 * interest:    am Rundenende +1 Münze je `per` Münzen im Besitz, höchstens `max`
 *
 * helper: Helfer. Module, die Punkte, Multi oder Münzen bringen, belegen einen Platz. Helfer wirken nur
 * zwischen den Runden (Shop, Plätze), belegen keinen und kommen nicht in den Zustand der Runde.
 *   discount (Münzen Rabatt je Karte), extraOffers (mehr Karten), freeReroll (erstes Würfeln je Shop gratis),
 *   supplies (diese Kartenart kommt doppelt so oft), guides (Module der häufigsten Spielweise öfter),
 *   slots (zusätzliche Plätze), trades (Module und Steine dieser Spielweise öfter),
 *   lucky (seltene Karten öfter), punchCard (jede so vielte Karte je Shop gratis), extraLoot (mehr Beute)
 */
export const MODULES = {
  // Allgemein
  cornerstone: { style: 'generic', onClear: () => points(30) },
  polish: { style: 'generic', onClear: ({ paid }) => points(2 * paid.length) },
  talent: { style: 'generic', onClear: ({ paid }) => points(15 * paid.filter(({ block }) => block.ability).length) },
  rainbow: { style: 'generic', onClear: ({ paid }) => points(colorsOf(paid).size >= RAINBOW_COLORS ? 40 : 0) },
  tower: { style: 'generic', onClear: ({ height }) => points(height >= 10 ? 60 : 0) },
  finalSprint: { style: 'generic', onClear: ({ left }) => points(left < SPRINT_STONES ? 80 : 0) },
  slimDeck: { style: 'generic', onClear: ({ deckSize }) => points(15 * (STARTER_DECK_SIZE - deckSize)) },
  amplifier: { style: 'generic', rarity: 'rare', onClear: () => multi(2) },
  opening: { style: 'generic', rarity: 'uncommon', onClear: ({ placed }) => points(placed <= OPENING_STONES ? 60 : 0) },
  mirrorHall: { style: 'generic', rarity: 'veryRare', copiesLeft: true },
  // Große Räumung
  bulk: { style: 'big', onClear: ({ rows }) => points(40 * (rows - 1)) },
  heavyLoad: { style: 'big', onClear: ({ rows }) => points(rows >= HEAVY_ROWS ? 120 : 0) },
  jackpot: { style: 'big', rarity: 'rare', onClear: ({ rows }) => (rows >= 4 ? [{ op: 'times', value: 2 }] : []) },
  doubleLayer: { style: 'big', rarity: 'uncommon', onClear: ({ rows }) => points(rows === 2 ? 80 : 0) },
  foreman: { style: 'big', rarity: 'veryRare', gains: ({ rows }) => ({ stones: rows >= HEAVY_ROWS ? 1 : 0 }) },
  // Combo
  metronome: { style: 'combo', onClear: ({ combo }) => points(combo >= 2 ? 20 * combo : 0) },
  echo: { style: 'combo', onClear: ({ echo }) => points(Math.floor(echo / 2)) },
  greenWave: { style: 'combo', rarity: 'rare', onClear: ({ combo }) => (combo >= 2 ? [{ op: 'times', value: 2 }] : []) },
  runUp: { style: 'combo', rarity: 'uncommon', onClear: ({ combo }) => points(combo >= 3 ? 80 : 0) },
  breather: { style: 'combo', rarity: 'veryRare', comboRests: 1 },
  // Leergeräumt
  broom: { style: 'clean', onClear: ({ remaining }) => points(remaining === 0 ? 100 : 0) },
  nearly: { style: 'clean', onClear: ({ remaining }) => points(remaining <= NEARLY_BLOCKS ? 60 : 0) },
  spotless: { style: 'clean', rarity: 'rare', onClear: ({ remaining }) => multi(remaining === 0 ? 5 : 0) },
  openLane: { style: 'clean', rarity: 'uncommon', onClear: ({ freeCols }) => points(15 * freeCols) },
  goodEye: { style: 'clean', rarity: 'veryRare', emptyUpTo: 2 },
  // Geduld
  boiler: { style: 'patience', onClear: ({ waited }) => points(Math.min(MAX_BOILER, BOILER_POINTS * waited)) },
  longBreath: { style: 'patience', onClear: ({ waited }) => points(waited >= BREATH_FROM ? 80 : 0) },
  floodgate: { style: 'patience', rarity: 'rare', onClear: ({ waited }) => multi(Math.min(MAX_FLOOD, Math.floor(waited / STONES_PER_MULTI))) },
  reservoir: { style: 'patience', rarity: 'uncommon', onClear: ({ waited, rows }) => points(waited >= RESERVOIR_FROM ? 30 * rows : 0) },
  backlog: { style: 'patience', rarity: 'veryRare', keepsWait: 1 },
  // Gold
  savings: { style: 'gold', onClear: ({ coins }) => points(Math.min(MAX_SAVINGS, 5 * coins)) },
  interest: { style: 'gold', interest: { per: 5, max: 3 } },
  piggy: { style: 'gold', rarity: 'rare', onClear: ({ coins }) => multi(Math.min(5, Math.floor(coins / COINS_PER_MULTI))) },
  mint: { style: 'gold', rarity: 'uncommon', gains: ({ rows, minted }) => ({ coins: rows >= HEAVY_ROWS && minted < MAX_MINT ? 1 : 0 }) },
  dividend: { style: 'gold', rarity: 'veryRare', stonesPerCoin: 2 },
  // Form
  homeShape: { style: 'shape', onClear: (ctx) => points(10 * homeBlocks(ctx, 'shape')) },
  series: {
    style: 'shape',
    onClear: (ctx) => {
      const { most, sure, ties } = favourites(ctx, 'shape');
      return points(most >= SORTED_FROM && [...sure, ...ties].includes(ctx.shape) ? 50 : 0);
    },
  },
  sorted: { style: 'shape', rarity: 'rare', onClear: (ctx) => multi(setMulti(ctx, 'shape')) },
  lineup: {
    style: 'shape',
    rarity: 'uncommon',
    onClear: (ctx) => points(LINEUP_POINTS * (bestOf(favourites(ctx, 'shape'), (shape) => stonesWith(ctx.paid, (block) => block.shape === shape)) - 1)),
  },
  mould: { style: 'shape', rarity: 'veryRare', extraShape: 2 },
  // Farbe
  homeColor: { style: 'color', onClear: (ctx) => points(10 * homeBlocks(ctx, 'color')) },
  mono: {
    style: 'color',
    onClear: ({ paid }) => points(
      Object.values(tally(paid.map(({ y, block }) => `${y}/${block.color}`))).some((n) => n >= MONO_BLOCKS) ? 60 : 0,
    ),
  },
  dyed: { style: 'color', rarity: 'rare', onClear: (ctx) => multi(setMulti(ctx, 'color')) },
  colorField: {
    // nur Reihen, die Punkte geben; Schrott hat keine Farbe
    style: 'color',
    rarity: 'uncommon',
    onClear: ({ paid, board }) => points(80 * [...new Set(paid.map(({ y }) => y))]
      .map((row) => paid.filter(({ y }) => y === row))
      .filter((blocks) => blocks.length === board[0].length && colorsOf(blocks).size <= 2).length),
  },
  twoTone: { style: 'color', rarity: 'veryRare', extraColors: 1 },
  // Sand
  sandcastle: { style: 'sand', onClear: ({ paid }) => points(15 * paid.filter(({ block }) => block.ability === 'sand').length) },
  dune: { style: 'sand', onClear: ({ ability }) => points(ability === 'sand' ? 60 : 0) },
  aftershock: { style: 'sand', rarity: 'rare', extraCombo: ({ ability }) => (ability === 'sand' ? 2 : 0) },
  quicksand: { style: 'sand', rarity: 'uncommon', storesFall: true, onClear: ({ drift }) => points(Math.min(MAX_DRIFT, DRIFT_POINTS * drift)) },
  desertWind: { style: 'sand', rarity: 'veryRare', sandNext: true },
  // Bombe
  recycler: { style: 'bomb', storesBlast: true, onClear: ({ charge }) => points(3 * charge) },
  blaster: { style: 'bomb', onClear: ({ ability }) => points(ability === 'bomb' ? 60 : 0) },
  chain: { style: 'bomb', rarity: 'rare', countsBlast: true, onClear: ({ blasts }) => multi(Math.min(MAX_BLAST_MULTI, blasts)) },
  crater: { style: 'bomb', rarity: 'uncommon', countsBlast: true, onClear: ({ blasts }) => points(blasts >= CRATER_BLOCKS ? 80 : 0) },
  doubleCharge: { style: 'bomb', rarity: 'veryRare', extraDigs: 1, countsBlast: true, onClear: ({ blasts }) => points(DOUBLE_POINTS * blasts) },
  // Fluch
  seal: { style: 'curse', waivesCurse: true },
  ritual: { style: 'curse', onClear: ({ paid }) => points(40 * cursesIn(paid)) },
  coven: { style: 'curse', rarity: 'rare', onClear: ({ removed }) => multi(3 * (cursesIn(removed) - 1)) },
  offering: { style: 'curse', rarity: 'uncommon', gains: ({ removed }) => ({ coins: cursesIn(removed) }) },
  revenant: { style: 'curse', rarity: 'veryRare', gains: ({ removed }) => ({ stones: cursesIn(removed) }) },
  // Helfer
  regular: { helper: true, rarity: 'uncommon', discount: 1 },
  showcase: { helper: true, rarity: 'uncommon', extraOffers: 1 },
  freeRoll: { helper: true, rarity: 'uncommon', freeReroll: true },
  guidepost: { helper: true, rarity: 'uncommon', guides: true },
  luckyDip: { helper: true, rarity: 'uncommon', lucky: true },
  punchCard: { helper: true, rarity: 'uncommon', punchCard: 3 },
  ...Object.fromEntries(PLAYSTYLES.slice(1).map((style) => [`${style}Trader`, { helper: true, rarity: 'uncommon', trades: style }])),
  stoneSupplier: { helper: true, supplies: 'stone' },
  colorSupplier: { helper: true, supplies: 'color' },
  moduleSupplier: { helper: true, supplies: 'module' },
  abilitySupplier: { helper: true, supplies: 'ability' },
  removeSupplier: { helper: true, supplies: 'remove' },
  extension: { helper: true, rarity: 'veryRare', slots: 1 },
  attic: { helper: true, rarity: 'veryRare', slots: 1 },
  lootBag: { helper: true, rarity: 'veryRare', extraLoot: 1 },
};

/** Seltenheit eines Moduls oder einer Fähigkeit: 'common' | 'uncommon' | 'rare' | 'veryRare' */
export const tierOf = (id) => (MODULES[id] ?? ABILITIES[id]).rarity ?? 'common';

/** Wie oft das Modul oder die Fähigkeit im Verhältnis zu anderen angeboten wird. */
export const weightOf = (id) => (MODULES[id]?.style === 'generic' && tierOf(id) === 'common' ? GENERIC_WEIGHT : TIER_WEIGHT[tierOf(id)]);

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

/** Module mit dem, was sie gerade tun: Das Spiegelkabinett wirkt wie das Modul links daneben. → [{ id, as }] */
export const acting = (modules) => slotted(modules).map((id, i, all) => ({ id, as: MODULES[id].copiesLeft ? all[i - 1] ?? id : id }));

export const isHelper = (id) => Boolean(MODULES[id].helper);

/** Module, die werten und deshalb einen Platz belegen. */
export const slotted = (modules) => modules.filter((id) => !isHelper(id));

/** Plätze insgesamt, Erweiterungen eingerechnet. */
export const slotsOf = (modules) => modules.reduce((sum, id) => sum + (MODULES[id].slots ?? 0), MODULE_SLOTS);

/** Passt dieses Modul noch dazu? */
export const hasRoom = (modules, id) => isHelper(id) || slotted(modules).length < slotsOf(modules);
