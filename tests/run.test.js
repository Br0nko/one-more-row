import assert from 'node:assert/strict';
import test from 'node:test';
import { BOSSES } from '../src/core/bosses.js';
import { ABILITIES, MODULES, isHelper, slotsOf } from '../src/core/effects.js';
import { BASE_SHAPES, PIECE_COLORS, RARITY, rarityOf, SHAPES, SPECIAL_SHAPES } from '../src/core/pieces.js';
import {
  buyOffer, createRun, leaveShop, moveModule, openShop, playRun, reroll, rerollPrice, REWARDS,
  roundInfo, sellModule, STAGES, stagesOf, startRound, takeLoot,
} from '../src/core/run.js';
import { upgrade } from '../src/ui/save.js';
import { blockedReason, createLoot, createOffers, MIN_DECK, OFFER_WEIGHTS, priceOf, PRICES } from '../src/core/shop.js';
import { poolFor } from '../src/core/unlocks.js';
import de from '../src/lang/de.js';
import en from '../src/lang/en.js';

const SEEDS = Array.from({ length: 300 }, (_, i) => i);

/** Gewinnt die laufende Runde mit dem nächsten Stein. */
function winRound(run, { placed = 0, board = run.current.board } = {}) {
  const current = { ...run.current, placed, score: run.current.config.target, board };
  return playRun({ ...run, current }, 'drop').run;
}
const toShop = (run, options) => openShop(winRound(startRound(run), options));
const rich = (run, coins = 100) => ({ ...run, coins });

/** Shop mit festem Angebot */
function shopWith(...offers) {
  const run = rich(toShop(createRun({ seed: 1 })));
  return { ...run, shop: { ...run.shop, offers: offers.map((o) => ({ ...o, sold: false })) } };
}

test('Ablauf: 3 Etappen zu 3 Runden mit den Zielen aus dem Konzept, dritte ist ein Boss', () => {
  let run = createRun({ seed: 5 });
  const seen = [];
  const bosses = [];
  while (run.phase !== 'won') {
    assert.equal(run.phase, 'map');
    const info = roundInfo(run);
    seen.push(info.target);
    if (info.boss) bosses.push(info.boss);
    run = startRound(run);
    assert.equal(run.current.config.target, info.target);
    assert.equal(run.current.boss, info.boss);
    run = winRound(run);
    if (run.phase === 'won') break;
    assert.equal(run.phase, 'reward');
    assert.equal(run.loot !== null, info.boss !== null);
    run = leaveShop(run.loot ? takeLoot(run, 'coins') : openShop(run));
  }
  assert.equal(run.loot, null);
  assert.deepEqual(seen, STAGES.flat());
  assert.ok(new Set(bosses).size === 3 && !bosses.includes('fuse'));
  assert.equal(run.roundsWon, 9);
});

test('Niederlage beendet den Run', () => {
  const run = startRound(createRun({ seed: 1 }));
  const lost = playRun({ ...run, current: { ...run.current, placed: 23 } }, 'drop').run;
  assert.equal(lost.phase, 'lost');
  assert.deepEqual(playRun(lost, 'drop').events, []);
  assert.equal(openShop(lost), lost);
});

test('Münzen: 4 je Runde, 6 je Boss, 1 je 3 übrige Steine, Flüche kosten 3', () => {
  const start = startRound(createRun({ seed: 1 }));
  assert.equal(winRound(start, { placed: 23 }).coins, 4);
  assert.equal(winRound(start, { placed: 13 }).coins, 4 + 3); // 10 übrig
  const boss = startRound({ ...createRun({ seed: 1 }), round: 2 });
  assert.equal(winRound(boss, { placed: 23 }).coins, 6);
  const curse = (stone) => ({ stone, pieceId: 'x', shape: 'bar', color: 'red', ability: 'curse' });
  const board = start.current.board.map((row, y) => (y === 15 ? [curse(90), curse(91), ...row.slice(2)] : row));
  assert.deepEqual(winRound(start, { placed: 23, board }).reward, { win: 4, stones: 0, pennies: 0, curses: 6, interest: 0 });
  assert.equal(winRound(start, { placed: 23, board }).coins, 0); // nie unter 0
  assert.equal(winRound(rich(start, 10), { placed: 23, board }).coins, 8);
});

test('Shop: immer vier Karten aus allen Arten, starke seltener', () => {
  const kinds = {};
  const shapes = {};
  const colors = new Set();
  const stones = { plain: 0, special: 0, ability: 0 };
  for (const seed of Array.from({ length: 1500 }, (_, i) => i)) {
    const offers = createOffers(seed, ['tower', 'seal']);
    assert.equal(offers.length, 4);
    const count = {};
    for (const item of offers) {
      const { kind, ability, shape, color, price } = item;
      count[kind] = (count[kind] ?? 0) + 1;
      kinds[kind] = (kinds[kind] ?? 0) + 1;
      if (kind === 'module') assert.ok(!['tower', 'seal'].includes(item.id) && price === PRICES.modules[item.id]);
      if (kind === 'ability') assert.equal(price, PRICES.abilities[ability] + PRICES.giveAbility);
      if (kind === 'color') colors.add(color);
      if (['color', 'remove', 'copy'].includes(kind)) assert.equal(price, PRICES[kind]);
      if (kind !== 'stone') continue;
      shapes[shape] = (shapes[shape] ?? 0) + 1;
      const special = SPECIAL_SHAPES.includes(shape);
      stones[special ? 'special' : ability ? 'ability' : 'plain'] += 1;
      if (special) assert.equal(ability !== null, shape === 'cross');
      const base = ability ? PRICES.abilities[ability] : PRICES.shapes[shape] ?? PRICES.plain;
      assert.equal(price, base + (shape === 'cross' ? PRICES.alwaysAbility : 0));
    }
    for (const kind of ['color', 'ability', 'remove', 'copy']) assert.ok((count[kind] ?? 0) <= 1, kind);
    const ids = offers.filter((o) => o.kind === 'module').map((o) => o.id);
    assert.equal(new Set(ids).size, ids.length);
  }
  assert.deepEqual(Object.keys(kinds).sort(), Object.keys(OFFER_WEIGHTS).sort());
  for (const kind of ['module', 'ability', 'remove']) assert.ok(kinds[kind] * 2 < kinds.stone, kind);
  assert.ok(kinds.copy * 2 < kinds.remove);
  assert.deepEqual(Object.keys(shapes).sort(), Object.keys(SHAPES).sort());
  // je seltener die Stufe, desto weniger Karten je Form
  const perShape = ['common', 'uncommon', 'rare', 'veryRare'].map((rarity) => {
    const ids = Object.keys(SHAPES).filter((id) => rarityOf(id) === rarity);
    return ids.reduce((sum, id) => sum + shapes[id], 0) / ids.length;
  });
  assert.deepEqual(perShape, [...perShape].sort((a, b) => b - a));
  assert.ok(BASE_SHAPES.every((id) => rarityOf(id) === 'common'));
  assert.deepEqual([...colors].sort(), [...PIECE_COLORS].sort());
  assert.ok(stones.ability > stones.plain && stones.plain > stones.special && stones.special > 0);
});

test('Gleicher Startwert, gleicher Run; Würfeln ändert die nächste Runde nicht', () => {
  const a = toShop(createRun({ seed: 77 }));
  assert.deepEqual(a, toShop(createRun({ seed: 77 })));
  const queue = (run) => startRound(leaveShop(run)).current.queue;
  assert.deepEqual(queue(rich(a)), queue(reroll(rich(a))));
  assert.notDeepEqual(queue(a), startRound(createRun({ seed: 77 })).current.queue);
});

test('Neu würfeln kostet 1, dann 2, im nächsten Shop wieder 1', () => {
  let run = rich(toShop(createRun({ seed: 3 })), 3);
  const before = run.shop;
  run = reroll(run);
  assert.equal(run.coins, 2);
  assert.notDeepEqual(run.shop.offers, before.offers);
  assert.equal(rerollPrice(run), 2);
  run = reroll(run);
  assert.equal(run.coins, 0);
  assert.equal(reroll(run), run);
  assert.equal(rerollPrice(toShop(leaveShop(run))), 1);
});

test('Module kaufen: Preis, 5 Plätze, nur einmal je Angebot', () => {
  const run = shopWith({ kind: 'module', id: 'tower', price: 6 });
  const bought = buyOffer(run, 0);
  assert.deepEqual([bought.coins, bought.modules], [94, ['tower']]);
  assert.equal(buyOffer(bought, 0), bought);
  assert.equal(buyOffer({ ...run, coins: 5 }, 0).modules.length, 0);
  const full = { ...run, modules: ['seal', 'recycler', 'greenWave', 'slimDeck', 'aftershock'] };
  assert.equal(buyOffer(full, 0), full);
  assert.deepEqual(startRound(leaveShop(bought)).current.modules, ['tower']);
});

test('Module verkaufen und sortieren', () => {
  const run = { ...shopWith(), modules: ['tower', 'seal', 'recycler'] };
  assert.deepEqual(moveModule(run, 0, 1).modules, ['seal', 'tower', 'recycler']);
  assert.equal(moveModule(run, 0, -1), run);
  assert.equal(moveModule(run, 2, 1), run);
  const sold = sellModule(run, 1);
  assert.deepEqual([sold.modules, sold.coins], [['tower', 'recycler'], 100 + PRICES.sell]);
});

test('Stein kaufen: kommt mit eigener Kennung ins Deck und in die nächste Runde', () => {
  const stone = { kind: 'stone', shape: 'cross', color: 'red', ability: 'bomb', price: 5 };
  const both = buyOffer(buyOffer(shopWith(stone, stone), 0), 1);
  assert.equal(new Set(both.deck.map((p) => p.id)).size, 16);
  assert.deepEqual(both.deck.at(-1), { id: 's16', shape: 'cross', color: 'red', ability: 'bomb' });
  assert.equal(both.coins, 90);
  assert.equal(startRound(leaveShop(both)).current.deck.length, 16);
});

test('Stein entfernen: der gewählte, nie unter 7 Steine', () => {
  const run = shopWith({ kind: 'remove', price: PRICES.remove });
  const removed = buyOffer(run, 0, 3);
  assert.deepEqual([removed.deck.length, removed.coins], [13, 100 - PRICES.remove]);
  assert.ok(!removed.deck.some((p) => p.id === 's4'));
  assert.equal(buyOffer(removed, 0, 0), removed);
  const small = { ...run, deck: run.deck.slice(0, MIN_DECK) };
  assert.equal(buyOffer(small, 0, 0), small);
  for (const target of [null, 99]) assert.equal(buyOffer(run, 0, target), run); // kein Stein gewählt
});

test('Stein kopieren: ein eigener Stein mit derselben Form, Farbe und Fähigkeit', () => {
  const run = shopWith({ kind: 'copy', price: PRICES.copy });
  const deck = run.deck.map((p, i) => (i === 3 ? { ...p, color: 'red', ability: 'ember' } : p));
  const next = buyOffer({ ...run, deck }, 0, 3);
  assert.deepEqual([next.deck.length, next.coins, next.nextId], [15, 100 - PRICES.copy, run.nextId + 1]);
  assert.deepEqual(next.deck.at(-1), { ...deck[3], id: `s${run.nextId}` });
  assert.deepEqual(next.deck.slice(0, -1), deck);
  assert.equal(new Set(next.deck.map((p) => p.id)).size, 15);
  for (const target of [null, 99]) assert.equal(buyOffer(run, 0, target), run);
});

test('Farbe tauschen und Fähigkeit geben: nur das Angebotene, nur wenn es etwas ändert', () => {
  const color = shopWith({ kind: 'color', color: 'green', price: 2 });
  assert.deepEqual(buyOffer(color, 0, 0).deck[0], { ...color.deck[0], color: 'green' });
  assert.equal(buyOffer(color, 0, 0).coins, 98);
  assert.equal(buyOffer(color, 0, 2), color); // Gabel ist schon grün
  const [item] = color.shop.offers;
  assert.equal(blockedReason(color, item, color.deck[2]), 'same');
  assert.equal(blockedReason(color, item), null);
  assert.equal(blockedReason({ ...color, deck: color.deck.map((p) => ({ ...p, color: 'green' })) }, item), 'same');

  const run = shopWith({ kind: 'ability', ability: 'ember', price: 6 }, { kind: 'ability', ability: 'lead', price: 5 });
  const given = buyOffer(run, 0, 0);
  assert.deepEqual([given.deck[0].ability, given.coins], ['ember', 94]);
  assert.equal(buyOffer({ ...run, deck: given.deck }, 0, 0).deck, given.deck); // hat sie schon
  assert.equal(buyOffer(given, 1, 0).deck[0].ability, 'lead'); // ersetzt
});

test('Alte Spielstände im Shop bekommen vier Karten', () => {
  const run = toShop(createRun({ seed: 9 }));
  const old = upgrade({ ...run, version: 3, shop: { rerolls: 0, modules: [], stones: [], service: {} } });
  assert.deepEqual(old, run);
  assert.equal(upgrade({ ...createRun({ seed: 1 }), version: 4 }).shop, null);
});

test('Stammkunde: 1 Münze Rabatt, Weiterverkaufen bringt nie Gewinn', () => {
  const offers = [{ kind: 'stone', shape: 'bar', color: 'pink', ability: null, price: 2 }, { kind: 'module', id: 'seal', price: 3 }];
  const run = { ...shopWith(...offers), modules: ['regular'] };
  assert.equal(buyOffer(run, 0).coins, 99);
  assert.equal(buyOffer({ ...run, coins: 1 }, 0).coins, 0);
  assert.equal(buyOffer(run, 1).coins, 97);
  for (const price of Object.values(PRICES.modules)) assert.ok(priceOf(run, { kind: 'module', price }) >= PRICES.sell);
  assert.equal(priceOf(run, { kind: 'color', price: 1 }), 1);
});

test('Schaufenster zeigt fünf Karten, jeder Lieferant bringt seine Art öfter', () => {
  const count = (owned, kind) => Array.from({ length: 1500 }, (_, i) => createOffers(i, owned)).flat().filter((o) => o.kind === kind).length;
  assert.ok(SEEDS.every((seed) => createOffers(seed, ['showcase']).length === 5));
  const suppliers = Object.keys(MODULES).filter((id) => MODULES[id].supplies);
  assert.deepEqual([...suppliers.map((id) => MODULES[id].supplies), 'copy'].sort(), Object.keys(OFFER_WEIGHTS).sort()); // Kopieren bleibt selten
  for (const id of suppliers) {
    const kind = MODULES[id].supplies;
    assert.ok(count([id], kind) > count(['seal'], kind) * (kind === 'stone' ? 1.15 : 1.4), id);
  }
});

const FULL = ['tower', 'seal', 'mono', 'piggy', 'jackpot'];

test('Helfer belegen keinen Platz und kommen nicht in die Runde', () => {
  const offers = [{ kind: 'module', id: 'regular', price: 5 }, { kind: 'module', id: 'series', price: 6 }];
  const run = { ...shopWith(...offers), modules: FULL };
  const bought = buyOffer(run, 0);
  assert.deepEqual(bought.modules, [...FULL, 'regular']);
  assert.equal(buyOffer(bought, 1), bought);
  const { current } = startRound(leaveShop(bought));
  assert.deepEqual([current.modules, current.config.slots], [FULL, 5]);
  // Was Punkte oder Münzen bringt, ist nie ein Helfer
  for (const id of Object.keys(MODULES)) {
    const scores = ['onClear', 'extraCombo', 'storesBlast', 'waivesCurse', 'interest', 'gains', 'comboRests', 'emptyUpTo', 'keepsWait', 'stonesPerCoin', 'extraShape', 'extraColors', 'sandNext', 'extraDigs', 'copiesLeft'].some((key) => key in MODULES[id]);
    assert.equal(isHelper(id), !scores, id);
  }
});

test('Anbau und Dachboden geben je einen Platz und bleiben, solange er gebraucht wird', () => {
  const offers = [{ kind: 'module', id: 'extension', price: 8 }, { kind: 'module', id: 'series', price: 6 }];
  const more = buyOffer(buyOffer({ ...shopWith(...offers), modules: FULL }, 0), 1);
  assert.deepEqual(more.modules, [...FULL, 'extension', 'series']);
  assert.equal(sellModule(more, 5), more);
  assert.ok(!sellModule(sellModule(more, 0), 4).modules.includes('extension'));
  assert.equal(startRound(leaveShop(more)).current.config.slots, 6);
  assert.equal(slotsOf(['extension', 'attic']), 7);
  // Sortieren überspringt Helfer
  assert.deepEqual(moveModule(more, 6, -1).modules, ['tower', 'seal', 'mono', 'piggy', 'series', 'extension', 'jackpot']);
  assert.equal(moveModule(more, 5, -1), more);
});

test('Mehr Plätze sind deutlich seltener als andere Module', () => {
  const ids = Array.from({ length: 8000 }, (_, i) => createOffers(i, [])).flat().filter((o) => o.kind === 'module').map((o) => o.id);
  const count = (id) => ids.filter((x) => x === id).length;
  assert.ok(count('extension') > 0 && count('extension') * 2.5 < count('tower'));
});

test('Spielstände mit dem alten Lieferanten laufen weiter', () => {
  const pool = { ...poolFor([]), modules: ['tower', 'supplier'] };
  const old = { ...startRound(createRun({ seed: 2, pool })), version: 5, modules: ['tower', 'supplier', 'regular'] };
  const { slots, ...config } = old.current.config;
  const next = upgrade({ ...old, current: { ...old.current, config, modules: old.modules } });
  assert.deepEqual(next.modules, ['tower', 'moduleSupplier', 'regular']);
  assert.deepEqual([next.current.modules, next.current.config.slots], [['tower'], slots]);
  assert.ok(next.pool.modules.every((id) => id in MODULES) && next.pool.modules.includes('colorSupplier'));
});

test('Freiwurf: Nur das erste Würfeln je Shop ist gratis', () => {
  const run = { ...shopWith(), modules: ['freeRoll'] };
  assert.deepEqual([rerollPrice(run), rerollPrice(reroll(run)), reroll(run).coins], [0, 2, 100]);
  assert.equal(reroll({ ...run, coins: 0 }).shop.rerolls, 1);
});

test('Der Shop zählt gekaufte Karten auch über das Würfeln hinweg', () => {
  const stone = { kind: 'stone', shape: 'bar', color: 'pink', ability: null, price: 2 };
  const run = buyOffer(shopWith(stone), 0);
  assert.equal(reroll(run).shop.bought, 1);
  assert.equal(toShop(leaveShop(run)).shop.bought, 0);
});

test('Jede Fähigkeit, jedes Modul und jede Form hat einen Preis', () => {
  assert.deepEqual(Object.keys(PRICES.abilities).sort(), Object.keys(ABILITIES).sort());
  assert.deepEqual(Object.keys(PRICES.modules).sort(), Object.keys(MODULES).sort());
  // Kaufen und verkaufen darf nie Gewinn bringen
  assert.ok(Object.values(PRICES.modules).every((p) => p >= PRICES.sell));
});

test('Ohne Shop bewirken Shop-Befehle nichts, der Run bleibt JSON', () => {
  const run = createRun({ seed: 1 });
  for (const act of [(r) => buyOffer(r, 0, 0), (r) => sellModule(r, 0), leaveShop, openShop, reroll]) {
    assert.equal(act(run), run);
  }
  const shop = toShop(run);
  assert.deepEqual(JSON.parse(JSON.stringify(shop)), shop);
});

test('Alle Formen, Bosse und Dienste haben Texte', () => {
  for (const id of Object.keys(BOSSES)) assert.ok(de[`boss.${id}`] && [1, 2, 3].every((n) => de[`boss.${id}.text.${n}`]) && de[`boss.${id}.more`] && de[`boss.${id}.levels`].split('|').length === 3 && en[`boss.${id}.levels`].split('|').length === 3, id);
  for (const id of Object.keys(OFFER_WEIGHTS)) assert.ok(de[`shop.${id}`], id);
  for (const id of SPECIAL_SHAPES) assert.ok(de[`shape.${id}`] && PRICES.shapes[id] !== undefined || SHAPES[id].alwaysAbility, id);
  for (const id of ['common', ...Object.keys(RARITY)]) assert.ok(de[`rarity.${id}`], id);
});

test('Voller Run: 8 Etappen, jeder der acht Bosse einmal, Kurzschluss ab Etappe 3', () => {
  for (const seed of SEEDS) {
    const { bosses } = createRun({ seed, mode: 'full' });
    assert.deepEqual([...bosses].sort(), Object.keys(BOSSES).sort());
    assert.ok(!bosses.slice(0, 2).includes('fuse'));
  }
  let run = createRun({ seed: 3, mode: 'full' });
  let rounds = 0;
  while (run.phase !== 'won') {
    run = winRound(startRound(run));
    rounds += 1;
    if (run.phase === 'reward') run = leaveShop(run.loot ? takeLoot(run, 'stone') : openShop(run));
  }
  assert.equal(rounds, 32); // drei Runden und ein Boss je Etappe
});

test('Voller Run von vor Version 13: Wer beim Boss war, bleibt bei ihm', () => {
  const at = (mode, round) => upgrade({ ...createRun({ seed: 1, mode }), version: 12, stage: 1, round });
  assert.deepEqual([0, 1, 2].map((round) => at('full', round).round), [0, 1, 3]);
  assert.deepEqual([0, 1, 2].map((round) => at('short', round).round), [0, 1, 2]);
  assert.ok(roundInfo(at('full', 2)).boss && roundInfo(at('short', 2)).boss);
});

test('Ziele steigen immer, Nachtschicht verlangt 25 % mehr', () => {
  for (const mode of ['short', 'full']) {
    const day = stagesOf({ mode, night: false }).flat();
    assert.ok(day.every((n, i) => i === 0 || n > day[i - 1]));
    assert.deepEqual(stagesOf({ mode, night: true }).flat(), day.map((n) => n * 1.25));
  }
  assert.equal(startRound(createRun({ seed: 1, night: true })).current.config.target, 625);
});

test('Der Shop bietet nur an, was im Pool ist', () => {
  const pool = poolFor([]);
  for (const seed of SEEDS) {
    const offers = createOffers(seed, [], pool);
    const modules = offers.filter((o) => o.kind === 'module');
    const stones = offers.filter((o) => o.kind === 'stone');
    assert.ok(offers.every((o) => o.kind !== 'ability' || pool.abilities.includes(o.ability)));
    assert.ok(modules.every((m) => pool.modules.includes(m.id)));
    assert.ok(stones.every((s) => (s.ability === null || pool.abilities.includes(s.ability)) && s.shape !== 'longBar'));
  }
  assert.ok(SEEDS.every((seed) => createOffers(seed, pool.modules, pool).every((o) => o.kind !== 'module')));
});

test('Glückspfennig zahlt nach der Runde aus', () => {
  const start = startRound(createRun({ seed: 1 }));
  const run = winRound({ ...start, current: { ...start.current, bonusCoins: 2 } }, { placed: 23 });
  assert.equal(run.reward.pennies, 2);
  assert.equal(run.coins, 6);
});

/** Run auf der Abrechnung nach dem ersten Boss */
const afterBoss = (seed = 1, extra = {}) => winRound(startRound({ ...createRun({ seed }), round: 2, ...extra }));

test('Beute: Nach dem Boss führt nur die Wahl einer Karte in den Shop', () => {
  const run = afterBoss();
  assert.equal(run.phase, 'reward');
  assert.equal(openShop(run), run);
  assert.equal(takeLoot(run, 'unsinn'), run);
  assert.deepEqual(afterBoss().loot, run.loot);

  const gold = takeLoot(run, 'coins');
  assert.equal(gold.phase, 'shop');
  assert.equal(gold.coins, run.coins + REWARDS.loot);
  assert.equal(gold.loot, null);
  assert.equal(takeLoot(gold, 'coins'), gold);

  const module = takeLoot(run, 'module');
  assert.deepEqual([module.modules, module.coins], [[run.loot.module], run.coins]);
  assert.ok(!module.shop.offers.some(({ id }) => id === run.loot.module));

  const stone = takeLoot(run, 'stone');
  assert.equal(stone.deck.length, run.deck.length + 1);
  assert.deepEqual(stone.deck.at(-1), { id: 's15', ...run.loot.stone });
  assert.equal(new Set(stone.deck.map((p) => p.id)).size, stone.deck.length);
  assert.equal(leaveShop(stone).stage, 1);
});

test('Beute: Modul ist bei vollen Plätzen gesperrt, die anderen Karten gehen', () => {
  const won = afterBoss(1, { modules: FULL });
  const run = { ...won, loot: { ...won.loot, module: 'series' } };
  assert.equal(takeLoot({ ...won, loot: { ...won.loot, module: 'freeRoll' } }, 'module').phase, 'shop'); // Helfer geht immer
  assert.equal(takeLoot(run, 'module'), run);
  assert.equal(takeLoot(run, 'coins').phase, 'shop');
  assert.equal(takeLoot(run, 'stone').phase, 'shop');
  const all = { ...run, modules: [], loot: { ...run.loot, module: null } };
  assert.equal(takeLoot(all, 'module'), all);
});

test('Beute: Spezialform mit Fähigkeit und fehlendes Modul, nur aus dem Freigeschalteten', () => {
  const pool = poolFor([]);
  const shapes = new Set();
  for (const seed of SEEDS) {
    const { module, stone } = createLoot(seed, [pool.modules[0]], pool);
    assert.ok(pool.modules.slice(1).includes(module));
    assert.ok(pool.shapes.includes(stone.shape) && pool.abilities.includes(stone.ability));
    shapes.add(stone.shape);
  }
  assert.deepEqual([...shapes].sort(), [...pool.shapes].sort());
  assert.equal(createLoot(1, Object.keys(MODULES)).module, null);
});

test('Nach normalen Runden gibt es keine Beute', () => {
  assert.equal(winRound(startRound(createRun({ seed: 1 }))).loot, null);
});
