import assert from 'node:assert/strict';
import test from 'node:test';
import { acting, isHelper, MODULES, tierOf, weightOf } from '../src/core/effects.js';
import { landingPreview } from '../src/core/game.js';
import { createRun, interestOf, leaveShop, lootBlocked, openShop, playRun, startRound, stoneCoins, takeLoot } from '../src/core/run.js';
import { createOffers, pieceTier, priceOf, PRICES } from '../src/core/shop.js';
import { scoreClear } from '../src/core/scoring.js';
import { SCENES, sceneFrames, setUp } from '../src/ui/demos.js';
import { helperFrames } from '../src/ui/helper-demo.js';
import { upgrade } from '../src/ui/save.js';
import { play, times } from './helpers.js';

const BAR = SCENES.opening[0];
/** Spielt ein Beispiel mit anderen Angaben: Schritte der Module, letztes Räumen und Zustand danach. */
function run(scene, extra = {}) {
  const all = { ...scene, ...extra };
  const { state, events } = play(setUp(all), ...all.script);
  const clears = events.filter((e) => e.type === 'cleared');
  return { state, clears, steps: clears.flatMap((e) => e.steps).filter((s) => s.source === 'module').map((s) => [s.id, s.value]) };
}
const place = ['right', 'right', 'drop'];

test('jedes neue Modul zeigt im Beispiel seine Wirkung', () => {
  const values = {
    opening: [60], doubleLayer: [80], runUp: [80], openLane: [105], reservoir: [60], lineup: [25], colorField: [80], quicksand: [40], crater: [80],
  };
  for (const [id, value] of Object.entries(values)) assert.deepEqual(run(SCENES[id][0]).steps, value.map((n) => [id, n]), id);
  const gain = (id) => sceneFrames(SCENES[id][0]).find((f) => f.tally?.gainers?.includes(id)).tally;
  assert.deepEqual([gain('foreman').stones, gain('revenant').stones, gain('mint').coins, gain('offering').coins], [1, 1, 1, 1]);
  assert.deepEqual(SCENES.dividend.map((scene) => sceneFrames(scene).at(-1).leftover), [4, 6]);
});

test('Grenzen: Auftakt, Doppelschicht, Anlauf, Stausee, Krater, Farbfläche', () => {
  assert.equal(run(BAR, { placed: 5 }).steps.length, 1);
  assert.equal(run(BAR, { placed: 6 }).steps.length, 0);
  assert.deepEqual(run(SCENES.foreman[0], { modules: ['doubleLayer'] }).steps, []);
  assert.deepEqual(run(BAR, { modules: ['runUp', 'reservoir', 'crater'] }).steps, []);
  const colors = (blocks) => run(BAR, { modules: ['colorField'], rows: ['aabb....'], blocks }).steps.length;
  assert.equal(colors({ a: { color: 'green' }, b: { color: 'green' } }), 1);
  assert.equal(colors({ a: { color: 'green' }, b: { color: 'violet' } }), 0);
  assert.equal(colors({ a: { color: 'green' }, b: { color: 'green', scrap: true } }), 0);
});

test('Spiegelkabinett wirkt wie das Modul links daneben, Helfer zählen nicht als Nachbarn', () => {
  assert.deepEqual(run(SCENES.mirrorHall[0]).steps, [['cornerstone', 30], ['mirrorHall', 30]]);
  assert.deepEqual(run(BAR, { modules: ['mirrorHall', 'cornerstone'] }).steps, [['cornerstone', 30]]);
  assert.deepEqual(acting(['interest', 'freeRoll', 'mirrorHall']).map(({ as }) => as), ['interest', 'interest']);
  assert.equal(interestOf({ modules: ['interest', 'freeRoll', 'mirrorHall'], coins: 10 }), 4);
});

test('Atempause: Die Combo übersteht genau einen Stein ohne Räumung', () => {
  const combos = (modules, gap) => run({
    rows: ['#.......', '####....', '####....'], modules, pieces: [{ shape: 'bar' }, ...Array(gap).fill({ shape: 'square' }), { shape: 'bar' }],
    script: [...place, ...times(gap, ['left', 'drop']).flat(), ...place],
  }).clears.map((e) => e.combo);
  assert.deepEqual(combos([], 1), [1, 1]);
  assert.deepEqual(combos(['breather'], 1), [1, 2]);
  assert.deepEqual(combos(['breather'], 2), [1, 1]);
});

test('Augenmaß: Bis 2 Blöcke gilt das Feld als leer, auch für andere Module', () => {
  const left = (rest) => {
    const { clears } = run(BAR, { modules: ['goodEye', 'broom'], rows: [rest, '####....'] });
    return clears[0].steps.filter((s) => ['fullClear', 'module'].includes(s.source)).length;
  };
  assert.equal(left('##......'), 2);
  assert.equal(left('###.....'), 0);
});

test('Rückstau: Die halbe Wartezeit bleibt', () => {
  assert.deepEqual(run(SCENES.backlog[0]).steps, [['boiler', 30], ['boiler', 15]]);
  assert.equal(run(SCENES.reservoir[0], { modules: ['backlog'] }).state.waited, 2);
});

test('Prägestempel gibt höchstens 3 Münzen je Runde', () => {
  const [scene] = SCENES.mint;
  const coins = (minted) => play({ ...setUp(scene), minted }, ...scene.script).state;
  assert.deepEqual([coins(2).bonusCoins, coins(2).minted], [1, 3]);
  assert.equal(coins(3).bonusCoins, 0);
});

test('Dividende: eine Münze je zwei übrige Steine', () => {
  assert.deepEqual([stoneCoins([], 11), stoneCoins(['dividend'], 11)], [3, 5]);
});

test('Gussform und Zweiklang ändern, was am häufigsten ist', () => {
  const last = (id) => SCENES[id].map((scene) => run(scene).steps[0][1]);
  assert.deepEqual(last('mould'), [3, 5]);
  assert.deepEqual(last('twoTone'), [40, 80]);
  assert.equal(run(SCENES.twoTone[1], { modules: ['dyed', 'twoTone'] }).steps[0][1], 5); // 4 + 3 Steine, höchstens +5
});

test('Wüstenwind: Der Stein nach Sand wird Sand, danach ist Ruhe; im Haltefeld bleibt er, was er war', () => {
  const [scene] = SCENES.desertWind;
  const pieces = [{ shape: 'bar', ability: 'sand' }, { shape: 'bar', ability: 'crystal' }, { shape: 'bar', ability: 'ember' }];
  const first = play(setUp({ ...scene, pieces }), 'drop').state;
  assert.equal(first.active.piece.ability, 'sand');
  assert.equal(play(first, 'drop').state.active.piece.ability, 'ember');
  const held = play(first, 'hold').state;
  assert.deepEqual([held.held.ability, 'was' in held.held, held.active.piece.ability], ['crystal', false, 'sand']);
  assert.equal(play(setUp({ ...scene, pieces, modules: [] }), 'drop').state.active.piece.ability, 'crystal');
});

test('Doppelladung: Bomben sprengen zweimal, der Schattenstein zeigt es', () => {
  const [without, withIt] = SCENES.doubleCharge.map(setUp);
  assert.deepEqual([without, withIt].map((s) => landingPreview(s).blasted.length), [4, 8]);
  const { state, events } = play(withIt, 'drop');
  assert.equal(events.find((e) => e.type === 'blasted').blocks.length, 8);
  assert.equal(events.filter((e) => e.type === 'cleared').length, 1);
  assert.equal(state.board.flat().filter(Boolean).length, 2);
});

test('Treibsand zählt gefallene Reihen bis zur nächsten Räumung', () => {
  const { state } = play(setUp({ rows: ['...##...'], modules: ['quicksand'], pieces: [{ shape: 'bar', ability: 'sand' }, { shape: 'bar' }], script: [] }), 'drop');
  assert.equal(state.drift, 2);
  assert.equal(run(SCENES.quicksand[0]).state.drift, 0);
});

test('Sammelkarte: Jede dritte Karte je Shop ist gratis', () => {
  const at = (bought) => priceOf({ modules: ['punchCard'], shop: { bought } }, { kind: 'stone', price: 4 });
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(at), [4, 4, 0, 4, 4, 0]);
  assert.equal(helperFrames('punchCard').at(-1).run.coins, helperFrames('punchCard')[3].run.coins);
});

test('Beutesack: zwei verschiedene Karten, dann der Shop', () => {
  const base = { ...createRun({ seed: 1 }), phase: 'reward', loot: { module: 'series', stone: { shape: 'bar', color: 'pink', ability: 'sand' } } };
  assert.equal(takeLoot(base, 'coins').phase, 'shop');
  const once = takeLoot({ ...base, modules: ['lootBag'] }, 'coins');
  assert.deepEqual([once.phase, lootBlocked(once, 'coins'), openShop(once) === once, takeLoot(once, 'coins') === once], ['reward', 'taken', true, true]);
  const twice = takeLoot(once, 'module');
  assert.deepEqual([twice.phase, twice.loot, twice.modules, twice.coins], ['shop', null, ['lootBag', 'series'], 6]);
  // aus der Beute selbst gilt er erst beim nächsten Boss
  assert.equal(takeLoot({ ...base, loot: { ...base.loot, module: 'lootBag' } }, 'module').phase, 'shop');
});

test('Händler und Glücksgriff ändern die Häufigkeit', () => {
  const { deck } = createRun({ seed: 1 });
  const count = (owned, check) => Array.from({ length: 2000 }, (_, seed) => createOffers(seed, owned, null, deck)).flat().filter(check).length;
  const sandy = (o) => o.ability === 'sand' || MODULES[o.id]?.style === 'sand';
  assert.ok(count(['sandTrader'], sandy) > 2 * count([], sandy));
  const rare = (o) => o.kind === 'copy' || (o.kind === 'module' && ['rare', 'veryRare'].includes(tierOf(o.id)));
  assert.ok(count(['luckyDip'], rare) > 1.4 * count([], rare));
});

test('Seltenheit: Was höher eingestuft ist, kommt seltener', () => {
  const tiers = ['common', 'uncommon', 'rare', 'veryRare'];
  const weights = tiers.map((tier) => Object.keys(MODULES).filter((id) => tierOf(id) === tier).map(weightOf));
  for (let i = 1; i < tiers.length; i++) assert.ok(Math.max(...weights[i]) < Math.min(...weights[i - 1]), tiers[i]);
  // Raritäten ändern eine Regel, statt nur Punkte zu geben
  for (const id of Object.keys(MODULES)) if (tierOf(id) === 'veryRare') assert.ok(!('onClear' in MODULES[id]) || id === 'doubleCharge', id); // ihre Punkte gleichen die gesprengten Blöcke aus
  for (const id of Object.keys(MODULES)) assert.ok(PRICES.modules[id] >= PRICES.sell && (isHelper(id) || PRICES.modules[id] <= 8), id);
});

test('Runs aus Version 10 laufen mit den neuen Zählern weiter', () => {
  const now = startRound(createRun({ seed: 3 }));
  const { rested, drift, wind, minted, ...current } = now.current;
  const next = upgrade({ ...now, version: 10, current });
  assert.deepEqual(next, now);
  assert.equal(playRun(next, 'drop').run.current.placed, 1);
  assert.equal(leaveShop(next), next);
});

test('Schrott zählt für kein Bombenmodul, das Spiegelkabinett verdoppelt den Recycler genau', () => {
  const s = setUp({ ...SCENES.doubleCharge[0], modules: ['chain', 'recycler'] });
  const scrap = { ...s, board: s.board.map((line) => line.map((b) => b && { ...b, scrap: true })) };
  const { state } = play(scrap, 'drop');
  assert.deepEqual([state.blasts, state.charge], [0, 0]);
  const gain = (modules) => run({ ...SCENES.recycler[0], modules }).steps.reduce((sum, [, value]) => sum + value, 0);
  assert.ok(gain(['recycler']) > 0);
  assert.equal(gain(['recycler', 'mirrorHall']), 2 * gain(['recycler']));
});

test('Zöllner: Gesperrte Reihen geben auch über Module keine Punkte', () => {
  const block = (x, extra) => ({ x, y: 13, block: { stone: 1 + (x >> 2), shape: 'bar', color: 'pink', ability: 'twin', ...extra } });
  const removed = Array.from({ length: 8 }, (_, x) => block(x));
  const score = (tollRows, blocks, modules) => scoreClear({ removed: blocks, rows: 1, combo: 1, pointsPerBlock: 5, modules, tollRows }).points;
  assert.equal(score([], removed, ['mono']), 40 + 80 + 60);
  assert.equal(score([13], removed, ['mono']), 0);
  const cursed = removed.map((b) => ({ ...b, block: { ...b.block, ability: 'curse' } }));
  assert.deepEqual([score([], cursed, ['ritual']), score([13], cursed, ['ritual'])], [40 + 80, 0]);
});

test('Seltenheit eines Steins: die höhere von Form und Fähigkeit', () => {
  const tier = (shape, ability) => pieceTier({ shape, ability });
  assert.deepEqual([tier('bar', null), tier('bar', 'ember'), tier('cross', 'crystal'), tier('cross', 'ember'), tier('splinter', 'ember')],
    ['common', 'rare', 'uncommon', 'rare', 'veryRare']);
});
