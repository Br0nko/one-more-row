import { ABILITIES, hasRoom, leadingStyles, MODULES, weightOf } from './effects.js';
import { BASE_SHAPES, PIECE_COLORS, SHAPES, SPECIAL_SHAPES } from './pieces.js';
import { nextRandom } from './rng.js';

// Preise nach gemessener Stärke, siehe tools/bot.mjs
export const PRICES = {
  modules: {
    cornerstone: 5, polish: 4, talent: 5, rainbow: 5, tower: 4, finalSprint: 5, slimDeck: 5, amplifier: 8,
    bulk: 5, heavyLoad: 5, jackpot: 8,
    metronome: 5, echo: 5, greenWave: 7,
    broom: 4, nearly: 5, spotless: 6,
    boiler: 5, longBreath: 5, floodgate: 8,
    savings: 5, interest: 5, piggy: 7,
    homeShape: 5, series: 4, sorted: 7,
    homeColor: 5, mono: 4, dyed: 7,
    sandcastle: 5, dune: 5, aftershock: 7,
    recycler: 5, blaster: 4, chain: 7,
    seal: 3, ritual: 5, coven: 7,
    regular: 5, showcase: 4, freeRoll: 4, guidepost: 4,
    stoneSupplier: 3, colorSupplier: 3, moduleSupplier: 4, abilitySupplier: 4, removeSupplier: 3, extension: 8, attic: 8,
  },
  abilities: {
    crystal: 4, battery: 4, contrast: 4, lead: 3, mirror: 3, refill: 3, ember: 6,
    impact: 3, spark: 3, wax: 3, spring: 3, penny: 3, twin: 3, resonance: 3, sand: 3, bomb: 3, curse: 6,
  },
  shapes: { splinter: 2, corner: 3, longBar: 5 }, // ohne Fähigkeit
  plain: 2, // Grundform ohne Fähigkeit
  alwaysAbility: 1, // Aufschlag fürs Kreuz auf den Preis seiner Fähigkeit
  giveAbility: 1, // Aufschlag, einem Stein im Deck die Fähigkeit zu geben
  remove: 3,
  color: 2,
  reroll: 1,
  sell: 3,
};

const stonePrice = (shape, ability) => (ability
  ? PRICES.abilities[ability] + (SHAPES[shape].alwaysAbility ? PRICES.alwaysAbility : 0)
  : PRICES.shapes[shape] ?? PRICES.plain);
export const MIN_DECK = 7;
export const OFFER_COUNT = 4;
/** Wie oft eine Art gezogen wird. Module und Eingriffe ins Deck wirken stark und sind deshalb seltener. */
export const OFFER_WEIGHTS = { stone: 50, color: 16, module: 16, ability: 10, remove: 8 };
const SUPPLY_FACTOR = 2; // so viel öfter kommt eine Art mit ihrem Lieferanten
const GUIDE_FACTOR = 6; // so viel öfter kommen Module der eigenen Spielweise mit dem Wegweiser
const ONCE = ['color', 'ability', 'remove']; // höchstens einmal je Angebot
const PLAIN_CHANCE = 0.3;
const SPECIAL_CHANCE = 0.2;

const EVERYTHING = { abilities: Object.keys(ABILITIES), modules: Object.keys(MODULES), shapes: SPECIAL_SHAPES };

/** Summe einer Shop-Eigenschaft über die eigenen Module, z. B. extraOffers. */
const bonus = (owned, key) => owned.reduce((sum, id) => sum + (MODULES[id][key] ?? 0), 0);

/** Zieht einen Eintrag nach Gewicht; null, wenn die Liste leer ist. */
function draw(ids, weight, roll) {
  let left = roll() * ids.reduce((sum, id) => sum + weight(id), 0);
  return ids.find((id) => (left -= weight(id)) < 0) ?? ids[0] ?? null;
}

/** Zieht ein Modul, das noch nicht in `taken` steht. styles: Spielweisen, die der Wegweiser bevorzugt */
const drawModule = (modules, taken, roll, styles = []) => draw(
  modules.filter((id) => !taken.includes(id)),
  (id) => weightOf(id) * (styles.includes(MODULES[id].style) ? GUIDE_FACTOR : 1),
  roll,
);
const drawAbility = (abilities, roll) => draw(abilities, (id) => ABILITIES[id].weight ?? 1, roll);

/** Was eine Karte wirklich kostet. Module nie weniger als ihr Verkaufspreis, sonst brächte Weiterverkaufen Gewinn. */
export const priceOf = (run, { kind, price }) =>
  Math.max(kind === 'module' ? PRICES.sell : 1, price - bonus(run.modules, 'discount'));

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
  const styles = ownedModules.some((id) => MODULES[id].guides) ? leadingStyles(ownedModules, deck) : [];
  const make = {
    module: () => {
      const id = drawModule(modules, taken, roll, styles);
      taken.push(id);
      return { id, price: PRICES.modules[id] };
    },
    stone: () => {
      const chance = roll();
      const special = chance < SPECIAL_CHANCE;
      const plain = !special && chance < SPECIAL_CHANCE + PLAIN_CHANCE;
      const shape = pick(special ? shapes : BASE_SHAPES);
      // Spezialformen kommen ohne Fähigkeit, nur das Kreuz trägt immer eine
      const ability = SHAPES[shape].alwaysAbility || !(special || plain) ? drawAbility(abilities, roll) : null;
      return { shape, color: SHAPES[shape].color, ability, price: stonePrice(shape, ability) };
    },
    color: () => ({ color: pick(PIECE_COLORS), price: PRICES.color }),
    ability: () => {
      const ability = drawAbility(abilities, roll);
      return { ability, price: PRICES.abilities[ability] + PRICES.giveAbility };
    },
    remove: () => ({ price: PRICES.remove }),
  };

  const offers = [];
  const possible = (kind) => (kind === 'module' ? modules.some((id) => !taken.includes(id))
    : !ONCE.includes(kind) || !offers.some((o) => o.kind === kind));
  const weight = (kind) => OFFER_WEIGHTS[kind] * (ownedModules.some((id) => MODULES[id].supplies === kind) ? SUPPLY_FACTOR : 1);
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
export function createLoot(seed, ownedModules, pool = null) {
  const { abilities, modules, shapes } = pool ?? EVERYTHING;
  let rng = seed;
  const roll = () => {
    const out = nextRandom(rng);
    rng = out.rng;
    return out.value;
  };
  const pick = (list) => list[Math.floor(roll() * list.length)];
  const module = drawModule(modules, ownedModules, roll);
  const shape = pick(shapes);
  return { module, stone: { shape, color: SHAPES[shape].color, ability: drawAbility(abilities, roll) } };
}

/** Karten, die einen Stein im Deck verändern. Sie brauchen beim Kauf einen gewählten Stein. */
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
