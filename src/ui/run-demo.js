import { slotted } from '../core/effects.js';
import {
  buyOffer, createRun, leaveShop, openShop, playRun, reroll, roundInfo, startRound, takeLoot,
} from '../core/run.js';
import { PRICES } from '../core/shop.js';
import { sceneFrames, setUp } from './demos.js';

// Abläufe für die Seiten „Der Run“, „Shop und Deck“ und „Seltenheit“ in „So geht's“. Rein und getestet.
// Alles läuft über die echten Funktionen des Runs, nur Angebote und Felder sind vorgegeben.
//
// Bild: { view, run, ms, text?, station?, … }
// view: 'rarity' (tier: hervorgehobene Stufe) | 'map' | 'board' (board: Bild aus sceneFrames) | 'coins' | 'loot' | 'shop'
// details: Platz für das Detailfenster freihalten, look: Karte mit offenen Details, pick: gekaufte oder genommene Karte, target: gewählter Stein im Deck, fresh: gerade veränderter Stein
// text: Schlüssel der Erklärung, station: Platz in STATIONS

export const STATIONS = ['round1', 'shop', 'round2', 'shop', 'boss', 'loot'];
const SEED = 12; // erster Boss ist der Zöllner, die Beute ein Modul
const READ = 2800; // ms, um eine Erklärung zu lesen
const SHORT = 1100;

const offer = (kind, price, extra = {}) => ({ kind, price, sold: false, ...extra });
const module = (id) => offer('module', PRICES.modules[id], { id });
const stone = (shape, color, ability, price) => offer('stone', price, { shape, color, ability });
const { crystal, bomb, battery } = PRICES.abilities;

/** Spielt eine Runde, der nur noch eine Reihe zum Ziel fehlt. */
function playRound(run, station, text) {
  const started = startRound(run);
  const { target, boss, level } = roundInfo(run);
  const scene = {
    rows: ['#.......', '####....'], pieces: [{ shape: 'bar' }], script: ['right', 'right', 'drop'], modules: slotted(run.modules),
    config: { target, boss, level, stones: 24, score: target - 40, placed: 14 },
  };
  const frames = sceneFrames(scene).map((board) => ({ view: 'board', run, station, text, board, ms: board.ms }));
  let next = { ...started, current: setUp(scene) };
  for (const command of scene.script) next = playRun(next, command).run;
  return { run: next, frames: [...frames, { view: 'coins', run: next, station, text, ms: READ }] };
}

/** Öffnet den Shop mit festem Angebot und kauft die erste Karte. */
function visitShop(before, station, offers) {
  const opened = openShop(before);
  const run = { ...opened, shop: { ...opened.shop, offers } };
  const bought = buyOffer(run, 0);
  const frame = (extra) => ({ view: 'shop', station, text: 'howto.run.shop', ...extra });
  return {
    run: leaveShop(bought),
    frames: [frame({ run, ms: SHORT }), frame({ run, pick: 0, ms: SHORT }), frame({ run: bought, pick: 0, ms: SHORT })],
  };
}

export function runFrames() {
  const frames = [];
  let run = createRun({ seed: SEED });
  const add = (part) => {
    frames.push(...part.frames);
    run = part.run;
  };
  frames.push({ view: 'map', run, text: 'howto.run.map', ms: READ });
  add(playRound(run, 0, 'howto.run.round'));
  add(visitShop(run, 1, [module('cornerstone'), stone('stepUp', 'orange', null, PRICES.plain), offer('color', PRICES.color, { color: 'green' }), offer('remove', PRICES.remove)]));
  add(playRound(run, 2, 'howto.run.round'));
  add(visitShop(run, 3, [stone('fork', 'green', 'crystal', crystal), module('tower'), stone('bar', 'pink', null, PRICES.plain), stone('square', 'red', 'bomb', bomb)]));
  add(playRound(run, 4, 'howto.run.boss'));
  const taken = takeLoot(run, 'module');
  frames.push({ view: 'loot', details: true, run, station: 5, text: 'howto.run.loot', ms: READ });
  frames.push({ view: 'loot', details: true, run, station: 5, text: 'howto.run.details', look: 1, ms: READ });
  frames.push({ view: 'loot', details: true, run, station: 5, text: 'howto.run.details', pick: 1, ms: SHORT * 1.5 });
  frames.push({ view: 'map', run: leaveShop(taken), text: 'howto.run.next', ms: READ * 1.3 });
  return frames;
}

/** Beispiele je Seltenheit: ein Modul, ein Stein und etwas Drittes (Test prüft die Stufen). */
export const TIER_ITEMS = {
  common: [{ kind: 'module', id: 'cornerstone' }, { kind: 'stone', shape: 'bar', color: 'pink', ability: null }, { kind: 'ability', ability: 'crystal' }],
  uncommon: [{ kind: 'module', id: 'opening' }, { kind: 'stone', shape: 'bracket', color: 'pink', ability: null }, { kind: 'module', id: 'guidepost' }],
  rare: [{ kind: 'module', id: 'amplifier' }, { kind: 'stone', shape: 'corner', color: 'orange', ability: null }, { kind: 'ability', ability: 'ember' }],
  veryRare: [{ kind: 'module', id: 'mirrorHall' }, { kind: 'stone', shape: 'splinter', color: 'cyan', ability: null }, { kind: 'copy' }],
};

export const rarityFrames = () => [null, ...Object.keys(TIER_ITEMS)].map((tier) =>
  ({ view: 'rarity', tier, text: `howto.rarity.${tier ?? 'start'}`, ms: READ }));

export function shopFrames() {
  const frames = [];
  let run = { ...openShop({ ...createRun({ seed: SEED }), phase: 'reward' }), coins: 27 };
  const show = (text, ms, extra = {}) => frames.push({ view: 'shop', deck: true, run, text, ms, ...extra });
  const restock = (offers) => { run = { ...run, shop: { ...run.shop, offers } }; };
  const buy = (pick, target = null) => {
    const { kind } = run.shop.offers[pick];
    const text = `howto.shop.${kind}`;
    show(text, target === null ? READ / 2 : SHORT, { pick });
    if (target !== null) show(text, SHORT, { pick, target });
    const before = run;
    run = buyOffer(run, pick, target);
    if (run === before) throw new Error(`Kauf klemmt: ${kind}`);
    show(text, READ / 1.4, { pick, fresh: kind === 'stone' || kind === 'copy' ? run.deck.length - 1 : kind === 'remove' ? null : target });
  };
  restock([
    stone('splinter', 'cyan', null, PRICES.shapes.splinter), module('cornerstone'), offer('color', PRICES.color, { color: 'green' }),
    stone('stepUp', 'orange', 'battery', battery),
  ]);
  show('howto.shop.start', READ);
  show('howto.shop.details', READ, { look: 1 });
  buy(0);
  buy(1);
  buy(2, 3);
  show('howto.shop.reroll', SHORT, { rolling: true });
  run = reroll(run);
  restock([
    offer('ability', crystal + PRICES.giveAbility, { ability: 'crystal' }), offer('copy', PRICES.copy),
    offer('remove', PRICES.remove), module('jackpot'),
  ]);
  show('howto.shop.reroll', READ / 1.4);
  buy(0, 0);
  buy(1, 0);
  buy(2, 6);
  show('howto.shop.leave', READ);
  return frames;
}
