import assert from 'node:assert/strict';
import test from 'node:test';
import { ABILITIES, isHelper, leadingStyles, MODULES, PLAYSTYLES, tierOf, weightOf } from '../src/core/effects.js';
import { createRun, interestOf, startRound } from '../src/core/run.js';
import { createOffers, PRICES } from '../src/core/shop.js';
import de from '../src/lang/de.js';
import en from '../src/lang/en.js';
import { SCENES, setUp } from '../src/ui/demos.js';
import { upgrade } from '../src/ui/save.js';
import { play, times } from './helpers.js';

const modulesOf = (style) => Object.keys(MODULES).filter((id) => MODULES[id].style === style);
/** Rechenschritte einer Szene mit diesen Modulen. */
const steps = (scene, modules, extra = {}) => {
  let state = setUp({ ...scene, modules, ...extra });
  const out = [];
  for (const command of scene.script) {
    if (command === 'sink') {
      for (let events = []; events[0]?.type !== 'rejected';) ({ state, events } = play(state, 'lower'));
      continue;
    }
    const next = play(state, command);
    state = next.state;
    out.push(...next.events.filter((e) => e.type === 'cleared').flatMap((e) => e.steps));
  }
  return { state, steps: out.filter((s) => s.source === 'module').map((s) => [s.id, s.value]) };
};

test('jede Spielweise hat gleich viel: fünf Module von normal bis Rarität, einen Händler und einen Stein', () => {
  for (const style of PLAYSTYLES.filter((s) => s !== 'generic')) {
    assert.deepEqual(modulesOf(style).map(tierOf).sort(), ['common', 'common', 'rare', 'uncommon', 'veryRare'], style);
    assert.equal(Object.values(MODULES).filter((m) => m.trades === style).length, 1, style);
    assert.equal(Object.values(ABILITIES).filter((a) => a.style === style).length, 1, style);
  }
  assert.equal(modulesOf('generic').length, 10);
  assert.equal(Object.values(ABILITIES).filter((a) => a.style === 'generic').length, 6);
  for (const style of PLAYSTYLES.slice(1)) assert.ok(de[`style.${style}`] && en[`style.${style}`]);
  for (const [id, m] of Object.entries(MODULES)) assert.ok(isHelper(id) ? !m.style : PLAYSTYLES.includes(m.style), id);
  for (const [id, a] of Object.entries(ABILITIES)) assert.ok(PLAYSTYLES.includes(a.style), id);
  assert.deepEqual(Object.keys(PRICES.modules).sort(), Object.keys(MODULES).sort());
  assert.deepEqual(Object.keys(PRICES.abilities).sort(), Object.keys(ABILITIES).sort());
});

test('nur seltene Module geben Multi, sie sind etwa jedes zehnte wertende Angebot', () => {
  for (const [id, m] of Object.entries(MODULES)) {
    if (!isHelper(id)) assert.equal(/Multi|\+\d+ Combo/.test(de[`module.${id}.text`]), tierOf(id) === 'rare', id);
  }
  const sum = (ids) => ids.reduce((n, id) => n + weightOf(id), 0);
  const scoring = Object.keys(MODULES).filter((id) => !isHelper(id));
  const share = sum(scoring.filter((id) => tierOf(id) === 'rare')) / sum(scoring);
  assert.ok(share > 0.07 && share < 0.13, share);
});

test('Wegweiser: Module der häufigsten Spielweise kommen öfter', () => {
  const { deck } = createRun({ seed: 1 });
  const sandy = deck.map((p, i) => (i < 2 ? { ...p, ability: 'sand' } : p));
  assert.deepEqual(leadingStyles([], deck), []);
  assert.deepEqual(leadingStyles(['cornerstone', 'bulk'], sandy), ['sand']);
  assert.deepEqual(leadingStyles(['bulk', 'echo'], deck), ['big', 'combo']);
  const count = (owned) => Array.from({ length: 1500 }, (_, seed) => createOffers(seed, owned, null, sandy)).flat()
    .filter((o) => o.kind === 'module' && MODULES[o.id].style === 'sand').length;
  assert.ok(count(['guidepost']) > 3 * count(['freeRoll']));
});

test('Leergeräumt: Besenrein nur bei leerem Feld, Fast leer bis 6 Blöcke', () => {
  const at = (rest) => steps({ ...SCENES.nearly[0], rows: [...rest, '####....'] }, ['broom', 'nearly', 'spotless']).steps;
  assert.deepEqual(at([]), [['broom', 100], ['nearly', 60], ['spotless', 5]]);
  assert.deepEqual(at(['###.....', '###.....']), [['nearly', 60]]);
  assert.deepEqual(at(['###.....', '####....']), []);
});

test('Geduld: Steine ohne Räumung zählen für die nächste, danach beginnt es bei null', () => {
  const modules = ['boiler', 'longBreath', 'floodgate'];
  const { state, steps: found } = steps(SCENES.boiler[0], modules);
  assert.deepEqual(found, [['boiler', 60], ['longBreath', 80], ['floodgate', 2]]);
  assert.equal(state.waited, 0);
  assert.deepEqual(steps(SCENES.nearly[0], modules).steps, []);
  const after = (waited) => {
    const base = setUp({ ...SCENES.nearly[0], pieces: [{ shape: 'bar', ability: 'spring' }], modules });
    return play({ ...base, waited }, 'right', 'right', 'drop').events.find((e) => e.type === 'cleared').steps.filter((s) => s.id).map((s) => s.value);
  };
  assert.deepEqual([after(1), after(3), after(20)], [[20, 15], [60, 45, 1], [100, 120, 80, 5]]);
  assert.equal(play(setUp(SCENES.boiler[0]), 'left', 'left', 'left', 'drop').state.waited, 1);
});

test('ein Run aus Version 8 bekommt Geduld statt Eindrehen, auch mitten in Runde und Shop', () => {
  const run = startRound(createRun({ seed: 3 }));
  const { waited, ...current } = run.current;
  const old = {
    ...run, version: 8, modules: ['vice', 'torque'], pool: { ...run.pool, modules: ['gearing', 'bulk'], abilities: ['thread'] },
    deck: run.deck.map((p, i) => (i ? p : { ...p, ability: 'thread' })), current: { ...current, modules: ['vice', 'torque'] },
    shop: { rerolls: 0, bought: 0, offers: [{ kind: 'module', id: 'gearing', price: 5, sold: false }] },
  };
  const next = upgrade(old);
  assert.equal(next.version, run.version);
  assert.deepEqual([next.modules, next.current.modules, next.pool.modules, next.pool.abilities], [['boiler', 'floodgate'], ['boiler', 'floodgate'], ['longBreath', 'bulk'], ['spring']]);
  assert.deepEqual([next.deck[0].ability, next.shop.offers[0].id, next.current.waited], ['spring', 'longBreath', 0]);
});

test('ein Run aus Version 9 bekommt Kristall statt Kontrast, im Angebot nicht doppelt', () => {
  const run = startRound(createRun({ seed: 3 }));
  const swap = (list) => list.map((p, i) => (i ? p : { ...p, ability: 'contrast' }));
  const old = {
    ...run, version: 9, deck: swap(run.deck), pool: { modules: ['bulk'], shapes: [], abilities: ['crystal', 'contrast', 'lead'] },
    current: { ...run.current, queue: swap(run.current.queue) }, loot: { module: null, stone: { shape: 'cross', color: 'red', ability: 'contrast' } },
    shop: { rerolls: 0, bought: 0, offers: [{ kind: 'ability', ability: 'contrast', price: 5, sold: false }] },
  };
  const next = upgrade(old);
  assert.equal(next.version, run.version);
  assert.deepEqual(next.pool.abilities, ['crystal', 'lead']);
  assert.deepEqual([next.deck[0], next.current.queue[0], next.loot.stone, next.shop.offers[0]].map((x) => x.ability), Array(4).fill('crystal'));
  assert.doesNotMatch(JSON.stringify(next), /contrast/);
});

test('Nachhall: halbe Punkte der vorigen Räumung, nur direkt danach', () => {
  const scene = SCENES.echo[0];
  assert.deepEqual(steps(scene, ['echo']).steps, [['echo', 20]]);
  // dazwischen ein Stein, der nichts räumt
  const pause = { ...scene, pieces: [{ shape: 'bar' }, { shape: 'square' }, { shape: 'bar' }], script: ['right', 'right', 'drop', ...times(3, 'left'), 'drop', 'right', 'right', 'drop'] };
  assert.deepEqual(steps(pause, ['echo']).steps, []);
});

test('Kettenreaktion: gesprengte Blöcke zählen einmal für die nächste Räumung, höchstens 8', () => {
  assert.deepEqual(steps(SCENES.chain[0], ['chain']).steps, [['chain', 2]]);
  const base = setUp({ ...SCENES.nearly[0], modules: ['chain'] });
  const { state, events } = play({ ...base, blasts: 11 }, 'right', 'right', 'drop');
  assert.equal(events.find((e) => e.type === 'cleared').steps.at(-1).value, 8);
  assert.equal(state.blasts, 0);
});

test('Gold: Sparbuch bis +100, Zinsen bis 3 Münzen', () => {
  const at = (coins) => steps(SCENES.nearly[0], ['savings'], { config: { coins } }).steps;
  assert.deepEqual([at(0), at(7), at(50)], [[], [['savings', 35]], [['savings', 100]]]);
  assert.deepEqual([4, 5, 14, 99].map((coins) => interestOf({ coins, modules: ['interest', 'regular'] })), [0, 1, 2, 3]);
  assert.equal(interestOf({ coins: 99, modules: ['savings'] }), 0);
});

test('Serie braucht drei gleiche Formen im Deck', () => {
  const at = (n) => steps(SCENES.nearly[0], ['series'], { deck: [...Array(n - 1).fill({ shape: 'bar' }), { shape: 'fork' }] }).steps.length;
  assert.deepEqual([2, 3].map(at), [0, 1]);
});

test('ein Run aus Version 6 bekommt Ersatz für entfernte Inhalte', () => {
  const run = createRun({ seed: 3 });
  const old = {
    ...run, version: 6, modules: ['beams', 'stairs', 'smallParts', 'tower'],
    deck: run.deck.map((p, i) => ({ ...p, ability: ['ink', 'prism', 'sand'][i] ?? null })),
  };
  const next = upgrade(old);
  assert.deepEqual(next.modules, ['series', 'homeShape', 'cornerstone', 'tower']);
  assert.deepEqual(next.deck.slice(0, 4).map((p) => p.ability), ['resonance', 'resonance', 'sand', null]);
  assert.ok(next.modules.every((id) => id in MODULES));
});
