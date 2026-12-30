import { ABILITIES, hasRoom, leadingStyles, MODULES, tierOf, weightOf } from './effects.js';
import { BASE_SHAPES, PIECE_COLORS, RARITY, rarityOf, SHAPES, SPECIAL_SHAPES } from './pieces.js';
import { nextRandom } from './rng.js';

// Preise nach gemessener Stärke, siehe tools/bot.mjs
export const PRICES = {
  modules: {
    cornerstone: 5, polish: 4, talent: 5, rainbow: 5, tower: 4, finalSprint: 5, slimDeck: 5, amplifier: 8, opening: 5, mirrorHall: 8,
    bulk: 5, heavyLoad: 5, jackpot: 8, doubleLayer: 5, foreman: 6,
    metronome: 5, echo: 5, greenWave: 7, runUp: 5, breather: 8,
    broom: 4, nearly: 5, spotless: 6, openLane: 5, goodEye: 6,
    boiler: 5, longBreath: 5, floodgate: 8, reservoir: 5, backlog: 7,
    savings: 5, interest: 5, piggy: 7, mint: 5, dividend: 6,
    homeShape: 5, series: 4, sorted: 7, lineup: 5, mould: 6,
    homeColor: 5, mono: 4, dyed: 7, colorField: 5, twoTone: 7,
    sandcastle: 5, dune: 5, aftershock: 7, quicksand: 5, desertWind: 6,
    recycler: 5, blaster: 4, chain: 7, crater: 5, doubleCharge: 6,
    seal: 3, ritual: 5, coven: 7, offering: 5, revenant: 6,
    regular: 5, showcase: 4, freeRoll: 4, guidepost: 4, luckyDip: 4, punchCard: 5, lootBag: 7,
    stoneSupplier: 3, colorSupplier: 3, moduleSupplier: 4, abilitySupplier: 4, removeSupplier: 3, extension: 8, attic: 8,
    bigTrader: 3, comboTrader: 3, cleanTrader: 3, patienceTrader: 3, goldTrader: 3,
    shapeTrader: 3, colorTrader: 3, sandTrader: 3, bombTrader: 3, curseTrader: 3,
  },
  abilities: {
    crystal: 4, battery: 5, lead: 3, mirror: 3, refill: 3, ember: 6,
    impact: 4, spark: 3, wax: 3, spring: 4, penny: 3, twin: 3, resonance: 3, sand: 3, bomb: 3, curse: 6,
  },
  shapes: { bracket: 2, bigCorner: 2, corner: 3, twig: 3, shortBar: 3, slab: 3, splinter: 3, longBar: 5 }, // ohne Fähigkeit
  plain: 2, // Grundform ohne Fähigkeit
  alwaysAbility: 1, // Aufschlag fürs Kreuz auf den Preis seiner Fähigkeit
  giveAbility: 1, // Aufschlag, einem Stein im Deck die Fähigkeit zu geben
  remove: 3,
  copy: 6,
  color: 2,
  reroll: 1,
  sell: 3,
};

const stonePrice = (shape, ability) => (ability
  ? PRICES.abilities[ability] + (SHAPES[shape].alwaysAbility ? PRICES.alwaysAbility : 0)
  : PRICES.shapes[shape] ?? PRICES.plain);
const TIERS = ['common', ...Object.keys(RARITY)];
/** Seltenheit eines Steins: die höhere von Form und Fähigkeit. */
export const pieceTier = ({ shape, ability }) =>
  TIERS[Math.max(TIERS.indexOf(rarityOf(shape)), ability ? TIERS.indexOf(tierOf(ability)) : 0)];
/** Seltenheit einer Karte; Karten ohne Stufen haben keine, nur das Kopieren ist immer eine Rarität. */
export const offerTier = ({ kind, id, ability, ...item }) => ({
  module: () => tierOf(id), stone: () => pieceTier({ ability, ...item }), ability: () => tierOf(ability), copy: () => 'veryRare',
})[kind]?.() ?? null;
export const MIN_DECK = 7;
export const OFFER_COUNT = 4;
/** Wie oft eine Art gezogen wird. Module und Eingriffe ins Deck wirken stark und sind deshalb seltener, Kopieren sehr selten. */
export const OFFER_WEIGHTS = { stone: 50, color: 16, module: 16, ability: 10, remove: 8, copy: 2 };
const SUPPLY_FACTOR = 2; // so viel öfter kommt eine Art mit ihrem Lieferanten
const GUIDE_FACTOR = 6; // so viel öfter kommen Module der eigenen Spielweise mit dem Wegweiser
const TRADE_FACTOR = 4; // so viel öfter kommen Module und Steine der Spielweise eines Händlers
const LUCKY_FACTOR = 2; // so viel öfter kommen seltene Karten mit dem Glücksgriff
const ONCE = ['color', 'ability', 'remove', 'copy']; // höchstens einmal je Angebot
const PLAIN_CHANCE = 0.3;
const SPECIAL_CHANCE = 0.25;

const EVERYTHING = { abilities: Object.keys(ABILITIES), modules: Object.keys(MODULES), shapes: SPECIAL_SHAPES };

/** Summe einer Shop-Eigenschaft über die eigenen Module, z. B. extraOffers. */
const bonus = (owned, key) => owned.reduce((sum, id) => sum + (MODULES[id][key] ?? 0), 0);

/** Zieht einen Eintrag nach Gewicht; null, wenn die Liste leer ist. */
function draw(ids, weight, roll) {
  let left = roll() * ids.reduce((sum, id) => sum + weight(id), 0);
  return ids.find((id) => (left -= weight(id)) < 0) ?? ids[0] ?? null;
}

/** Was Wegweiser, Händler und Glücksgriff an der Häufigkeit ändern. */
function biasOf(owned, deck) {
  const guided = owned.some((id) => MODULES[id].guides) ? leadingStyles(owned, deck) : [];
  const traded = owned.map((id) => MODULES[id].trades).filter(Boolean);
  const lucky = owned.some((id) => MODULES[id].lucky);
  const trade = (style) => (traded.includes(style) ? TRADE_FACTOR : 1);
  const luck = (tier) => (lucky && ['rare', 'veryRare'].includes(tier) ? LUCKY_FACTOR : 1);
  return {
    // Wegweiser und Händler derselben Spielweise verstärken sich nicht noch
    module: (id) => luck(tierOf(id)) * Math.max(trade(MODULES[id].style), guided.includes(MODULES[id].style) ? GUIDE_FACTOR : 1),
    ability: (id) => luck(tierOf(id)) * trade(ABILITIES[id].style),
    shape: (id) => luck(rarityOf(id)),
    kind: (kind) => (kind === 'copy' && lucky ? LUCKY_FACTOR : 1),
  };
}

/** Zieht ein Modul, das noch nicht in `taken` steht. */
const drawModule = (modules, taken, roll, bias) => draw(modules.filter((id) => !taken.includes(id)), (id) => weightOf(id) * bias.module(id), roll);
const drawAbility = (abilities, roll, bias) => draw(abilities, (id) => weightOf(id) * bias.ability(id), roll);
/** Zieht eine Spezialform nach Seltenheit. */
const drawShape = (shapes, roll, bias) => draw(shapes, (id) => RARITY[rarityOf(id)] * bias.shape(id), roll);

/** Mit der Sammelkarte: Ist die nächste Karte in diesem Shop gratis? */
const isFree = ({ modules, shop }) => modules.some((id) => MODULES[id].punchCard && ((shop?.bought ?? 0) + 1) % MODULES[id].punchCard === 0);

/** Was eine Karte wirklich kostet. Module nie weniger als ihr Verkaufspreis, sonst brächte Weiterverkaufen Gewinn. */
export const priceOf = (run, { kind, price }) => (isFree(run) ? 0
  : Math.max(kind === 'module' ? PRICES.sell : 1, price - bonus(run.modules, 'discount')));

/**
 * Angebot eines Shops: vier Karten aus allen Arten. Gleicher Startwert, gleiches Angebot.
 * Karte: { kind, price, sold } und je nach Art id | shape, color, ability | color | ability
 * pool: was freigeschaltet ist, siehe unlocks.js; deck: zeigt dem Wegweiser die Spielweise
 */
export function createOffers(seed, ownedModules, pool = null, deck = []) {
  const { abilities, modules, shapes } = pool ?? EVERYTHING;
  let rng = seed;
  const roll = () => {
    const out = nextRandom(rng);
    rng = out.rng;
    return out.value;
  };
  const pick = (list) => list[Math.floor(roll() * list.length)];

  const taken = [...ownedModules];
  const bias = biasOf(ownedModules, deck);
  const make = {
    module: () => {
      const id = drawModule(modules, taken, roll, bias);
      taken.push(id);
      return { id, price: PRICES.modules[id] };
    },
    stone: () => {
      const chance = roll();
      const special = chance < SPECIAL_CHANCE;
      const plain = !special && chance < SPECIAL_CHANCE + PLAIN_CHANCE;
      const shape = special ? drawShape(shapes, roll, bias) : pick(BASE_SHAPES);
      // Spezialformen kommen ohne Fähigkeit, nur das Kreuz trägt immer eine
      const ability = SHAPES[shape].alwaysAbility || !(special || plain) ? drawAbility(abilities, roll, bias) : null;
      return { shape, color: SHAPES[shape].color, ability, price: stonePrice(shape, ability) };
    },
    color: () => ({ color: pick(PIECE_COLORS), price: PRICES.color }),
    ability: () => {
      const ability = drawAbility(abilities, roll, bias);
      return { ability, price: PRICES.abilities[ability] + PRICES.giveAbility };
    },
    remove: () => ({ price: PRICES.remove }),
    copy: () => ({ price: PRICES.copy }),
  };

  const offers = [];
  const possible = (kind) => (kind === 'module' ? modules.some((id) => !taken.includes(id))
    : !ONCE.includes(kind) || !offers.some((o) => o.kind === kind));
  const weight = (kind) => OFFER_WEIGHTS[kind] * bias.kind(kind) * (ownedModules.some((id) => MODULES[id].supplies === kind) ? SUPPLY_FACTOR : 1);
  while (offers.length < OFFER_COUNT + bonus(ownedModules, 'extraOffers')) {
    const kinds = Object.keys(OFFER_WEIGHTS).filter(possible);
    let left = roll() * kinds.reduce((sum, kind) => sum + weight(kind), 0);
    const kind = kinds.find((k) => (left -= weight(k)) < 0) ?? kinds[0];
    offers.push({ kind, ...make[kind](), sold: false });
  }
  return offers;
}

/**
 * Beute nach einem Boss: ein Modul, das noch fehlt (null = alle da), und eine Spezialform mit Fähigkeit.
 * Außer beim Kreuz gibt es diese Verbindung im Shop nie.
 */
export function createLoot(seed, ownedModules, pool = null, deck = []) {
  const { abilities, modules, shapes } = pool ?? EVERYTHING;
  let rng = seed;
  const roll = () => {
    const out = nextRandom(rng);
    rng = out.rng;
    return out.value;
  };
  const bias = biasOf(ownedModules, deck);
  const module = drawModule(modules, ownedModules, roll, bias);
  const shape = drawShape(shapes, roll, bias);
  return { module, stone: { shape, color: SHAPES[shape].color, ability: drawAbility(abilities, roll, bias) } };
}

/** Karten, die einen Stein im Deck verändern oder kopieren. Sie brauchen beim Kauf einen gewählten Stein. */
export const needsPiece = ({ kind }) => ONCE.includes(kind);

/**
 * Warum ein Kauf nicht geht: 'sold' | 'coins' | 'slots' | 'deck' | 'same', sonst null.
 * piece: der gewählte Stein; ohne ihn zählt, ob irgendeiner im Deck geht
 */
export function blockedReason(run, item, piece = null) {
  const { kind } = item;
  if (item.sold) return 'sold';
  if (kind === 'module' && !hasRoom(run.modules, item.id)) return 'slots';
  if (kind === 'remove' && run.deck.length <= MIN_DECK) return 'deck';
  if ((kind === 'color' || kind === 'ability')
    && (piece ? [piece] : run.deck).every((p) => p[kind] === item[kind])) return 'same';
  if (run.coins < priceOf(run, item)) return 'coins';
  return null;
}
