import { MODULES } from '../core/effects.js';
import { buyOffer, createRun, offersFor, openShop, reroll } from '../core/run.js';
import { OFFER_COUNT, PRICES } from '../core/shop.js';

// Beispiele der Helfer für die Sammlung: derselbe Shop erst ohne, dann mit dem Helfer. Rein und getestet.
//
// Bild: { run, ms, owned, marks?, pick?, rolling?, slots?, note? }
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
  freeRoll: () => [[], ['freeRoll']].flatMap((modules) => {
    const run = shopWith(modules);
    const owned = modules.length > 0;
    return [{ run, owned, ms: SHORT * 1.5 }, { run, owned, rolling: true, ms: SHORT }, { run: reroll(run), owned, ms: READ / 1.4 }];
  }),
};

export function helperFrames(id) {
  if (MODULES[id].supplies) return supplierFrames(id);
  if (MODULES[id].slots) return slotFrames(id);
  return FRAMES[id]();
}
