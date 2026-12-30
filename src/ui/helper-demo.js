import { ABILITIES, MODULES, tierOf } from '../core/effects.js';
import { buyOffer, createRun, lootFor, offersFor, openShop, reroll, takeLoot } from '../core/run.js';
import { rarityOf } from '../core/pieces.js';
import { OFFER_COUNT, PRICES } from '../core/shop.js';

// Beispiele aus dem Shop für die Sammlung. Rein und getestet.
// Helfer: derselbe Shop erst ohne, dann mit dem Helfer. Karten, die einen Stein verändern: der Kauf im Deck.
//
// Bild: { run, ms, owned, marks?, pick?, rolling?, slots?, note? }
// Mit run.loot ist statt des Shops die Beute zu sehen, pick ist dann der Platz der Karte.
// owned: Helfer im Besitz, marks: hervorgehobene Karten, blocked: Karte ohne freien Platz, slots: Plätze zeigen
// note: Hinweis darunter, { key } als Text oder { kind, vars: { n, total } } als Zählung einer Kartenart
const READ = 2600;
const SHORT = 1100;
const SEED = 22;

const offer = (kind, price, extra = {}) => ({ kind, price, sold: false, ...extra });
const module = (id) => offer('module', PRICES.modules[id], { id });
const plain = (shape, color) => offer('stone', PRICES.plain, { shape, color, ability: null });

function shopWith(modules, offers = null, seed = SEED) {
  const run = { ...openShop({ ...createRun({ seed }), phase: 'reward', modules }), coins: 20 };
  return offers ? { ...run, shop: { ...run.shop, offers } } : run;
}

/**
 * Karten der Art in so vielen Angeboten, ohne und mit Lieferant. Nahe am gemessenen Schnitt je
 * Angebot: Stein 2,2 → 2,8, Farbe 0,5 → 0,7, Modul 0,7 → 1,2, Fähigkeit 0,35 → 0,55, Entfernen 0,3 → 0,5.
 */
const SHOPS = 4;
export const SUPPLY = { stone: [9, 11], color: [2, 3], module: [3, 5], ability: [1, 2], remove: [1, 2] };

function supplierFrames(id) {
  const kind = MODULES[id].supplies;
  const shops = (seed, modules) => {
    const run = shopWith(modules, null, seed);
    return Array.from({ length: SHOPS }, (_, i) => ({ ...run, shop: { ...run.shop, offers: offersFor(run, i) } }));
  };
  const count = (runs) => runs.flatMap((run) => run.shop.offers).filter((o) => o.kind === kind).length;
  return [[], [id]].flatMap((modules, side) => {
    let seed = 1;
    while (count(shops(seed, modules)) !== SUPPLY[kind][side]) if (++seed > 5000) throw new Error(`Kein Beispiel für ${id}`);
    let n = 0;
    return shops(seed, modules).map((run, i) => {
      const marks = run.shop.offers.flatMap((o, k) => (o.kind === kind ? [k] : []));
      n += marks.length;
      const note = { kind, vars: { n, total: (i + 1) * OFFER_COUNT } };
      return { run, owned: side === 1, marks, note, ms: i === SHOPS - 1 ? READ : SHORT };
    });
  });
}

/** Alle Plätze voll: erst die Erweiterung kaufen, dann passt noch ein Modul. */
function slotFrames(id) {
  const full = ['amplifier', 'sorted', 'homeShape', 'rainbow', 'homeColor'];
  const before = id === 'attic' ? [...full, 'piggy', 'extension'] : full;
  const run = shopWith(before, [module(id), module('jackpot'), plain('bar', 'pink'), offer('color', PRICES.color, { color: 'green' })]);
  const wider = buyOffer(run, 0);
  const done = buyOffer(wider, 1);
  const frame = (state, extra) => ({ run: state, slots: true, owned: state !== run, ms: SHORT, ...extra });
  return [
    frame(run, { blocked: 1, note: { key: 'reason.slots' }, ms: READ }),
    frame(run, { pick: 0 }),
    frame(wider, { note: { key: `module.${id}.text` }, ms: READ }),
    frame(wider, { pick: 1 }),
    frame(done, { ms: READ }),
  ];
}

/** Derselbe Shop ohne und mit Helfer; mit ihm kommen zwei Karten, auf die test zutrifft. */
function moreFrames(id, test) {
  const own = (run) => run.shop.offers.flatMap((o, i) => (test(o) ? [i] : []));
  let seed = 1;
  while (own(shopWith([], null, seed)).length !== 0 || own(shopWith([id], null, seed)).length !== 2) if (++seed > 5000) throw new Error(`Kein Beispiel für ${id}`);
  return [[], [id]].map((modules) => {
    const run = shopWith(modules, null, seed);
    return { run, owned: modules.length > 0, marks: own(run), ms: READ };
  });
}
const isRare = ({ kind, id, shape }) => kind === 'copy' || ['rare', 'veryRare'].includes(kind === 'module' ? tierOf(id) : kind === 'stone' ? rarityOf(shape) : null);

const FRAMES = {
  regular: () => [[], ['regular']].map((modules) => ({
    run: shopWith(modules, [plain('bar', 'pink'), offer('remove', PRICES.remove), module('amplifier'), module('seal')]),
    owned: modules.length > 0, ms: READ,
  })),
  showcase: () => [[], ['showcase']].map((modules) => ({
    run: shopWith(modules), owned: modules.length > 0, marks: modules.length ? [OFFER_COUNT] : [], ms: READ,
  })),
  // erst zwei Kartenfolgen ohne, dann mit Wegweiser: Module der Spielweise Combo sind markiert
  guidepost: () => [[], ['guidepost']].flatMap((modules) => {
    const base = ['metronome', ...modules];
    const own = (run) => run.shop.offers.flatMap((o, i) => (o.kind === 'module' && MODULES[o.id].style === 'combo' ? [i] : []));
    let seed = 1;
    while (own(shopWith(base, null, seed)).length !== modules.length || !shopWith(base, null, seed).shop.offers.some((o) => o.kind === 'module')) seed += 1;
    const run = shopWith(base, null, seed);
    return [{ run, owned: modules.length > 0, marks: own(run), ms: READ }];
  }),
  luckyDip: () => moreFrames('luckyDip', isRare),
  punchCard: () => {
    const first = shopWith(['punchCard'], [plain('bar', 'pink'), plain('square', 'red'), module('amplifier'), offer('remove', PRICES.remove)]);
    const second = buyOffer(first, 0);
    const third = buyOffer(second, 1);
    return [
      { run: first, ms: SHORT }, { run: first, pick: 0, ms: SHORT }, { run: second, pick: 1, ms: SHORT },
      { run: third, marks: [2, 3], ms: READ }, { run: buyOffer(third, 2), ms: READ },
    ].map((frame) => ({ ...frame, owned: true }));
  },
  lootBag: () => {
    const run = createRun({ seed: SEED });
    const loot = (modules) => ({ ...run, phase: 'reward', modules, loot: lootFor(run) });
    const bag = loot(['lootBag']);
    return [
      { run: loot([]), ms: SHORT }, { run: loot([]), pick: 0, ms: READ },
      { run: bag, owned: true, ms: SHORT }, { run: bag, owned: true, pick: 0, ms: SHORT }, { run: takeLoot(bag, 'coins'), owned: true, pick: 2, ms: READ },
    ];
  },
  freeRoll: () => [[], ['freeRoll']].flatMap((modules) => {
    const run = shopWith(modules);
    const owned = modules.length > 0;
    return [{ run, owned, ms: SHORT * 1.5 }, { run, owned, rolling: true, ms: SHORT }, { run: reroll(run), owned, ms: READ / 1.4 }];
  }),
};

/** Karten, die einen Stein im Deck verändern: [Karte, gewählter Stein] */
const CARDS = {
  color: [offer('color', PRICES.color, { color: 'green' }), 1],
  ability: [offer('ability', PRICES.abilities.ember + PRICES.giveAbility, { ability: 'ember' }), 0],
  remove: [offer('remove', PRICES.remove), 5],
  copy: [offer('copy', PRICES.copy), 0],
};
export const CARD_IDS = Object.keys(CARDS);

/** Bild: { run, ms, pick?, target?, fresh?, note } wie bei den Helfern, dazu gewählter und veränderter Stein. */
export function cardFrames(id) {
  const [card, target] = CARDS[id];
  const shop = shopWith([], [plain('stepUp', 'orange'), card, module('tower'), plain('square', 'red')]);
  const run = id === 'copy' ? { ...shop, deck: shop.deck.map((p, i) => (i === target ? { ...p, ability: 'ember' } : p)) } : shop;
  const done = buyOffer(run, 1, target);
  const fresh = { remove: null, copy: done.deck.length - 1 }[id];
  return [
    { run, ms: SHORT * 1.5, note: `shop.${id}` },
    { run, pick: 1, ms: SHORT, note: 'stockHint' },
    { run, pick: 1, target, ms: SHORT, note: 'stockHint' },
    { run: done, fresh: fresh === undefined ? target : fresh, ms: READ, note: `shop.${id}` },
  ];
}

export function helperFrames(id) {
  if (MODULES[id].supplies) return supplierFrames(id);
  if (MODULES[id].slots) return slotFrames(id);
  const { trades } = MODULES[id];
  if (trades) return moreFrames(id, (o) => (MODULES[o.id] ?? ABILITIES[o.ability])?.style === trades);
  return FRAMES[id]();
}
