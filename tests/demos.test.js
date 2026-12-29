import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ABILITIES, isHelper, MODULES, slotsOf, slotted } from '../src/core/effects.js';
import { BOSSES } from '../src/core/bosses.js';
import { holdsLeft, pressInfo } from '../src/core/game.js';
import { priceOf } from '../src/core/shop.js';
import de from '../src/lang/de.js';
import { SCENES, sceneFrames } from '../src/ui/demos.js';
import { helperFrames, SUPPLY } from '../src/ui/helper-demo.js';
import { runFrames, shopFrames, STATIONS } from '../src/ui/run-demo.js';

const results = (page) => SCENES[page].flatMap((scene) =>
  sceneFrames(scene).slice(0, -1).filter((f) => f.tally?.result).map((f) => f.tally.result));

test('Beispiele laufen mit den echten Regeln und zeigen die erklärten Werte', () => {
  assert.deepEqual(results('goal'), [160]);
  assert.deepEqual(results('controls'), [160]);
  assert.deepEqual(results('hold'), [40]);
  assert.deepEqual(results('score'), [40, 640]);
  assert.deepEqual(results('combo'), [40, 80, 120]);
  assert.deepEqual(results('spin'), [400]);
  assert.deepEqual(results('fullClear'), [560]);
  assert.deepEqual(results('abilities'), [160, 40, 40]);
  assert.deepEqual(results('modules'), [1920, 1600]); // die Reihenfolge zählt
});

test('jeder Boss hat ein Beispiel, das seine Störung zeigt', () => {
  for (const id of Object.keys(BOSSES)) assert.ok(SCENES[id].every((scene) => scene.boss === id), id);
  assert.deepEqual(results('wall'), [35, 70]); // 7 breite Reihen, die zweite mit Combo
  assert.deepEqual(results('toll'), [320]); // statt 640
  assert.deepEqual(results('fuse'), [240, 80]); // danach fehlt der Verstärker
  assert.deepEqual(results('scrap'), [10, 10]); // nur die eigenen Blöcke zahlen, die zweite Räumung mit Combo
  assert.deepEqual(sceneFrames(SCENES.warden[0]).slice(0, 2).map((f) => holdsLeft(f.state)), [1, 0]);
  assert.ok(sceneFrames(SCENES.rust[0]).some((f) => f.stuck));
  assert.deepEqual([...new Set(sceneFrames(SCENES.press[0]).map((f) => pressInfo(f.state).rows))], [0, 1]);
  assert.equal(sceneFrames(SCENES.blackout[0])[0].state.config.preview, 1);
});

test('jede Fähigkeit hat ein Beispiel, das ihre Wirkung zeigt', () => {
  const step = (id, source = id) => SCENES[id].flatMap(sceneFrames).map((f) => f.tally?.step).find((s) => s?.id === source)?.value;
  const values = { crystal: 120, ember: 4, resonance: 80, curse: 1.5, battery: 20, twin: 80, contrast: 60, lead: 60, impact: 100, spark: 50, wax: 100, spring: 40 };
  for (const [id, value] of Object.entries(values)) assert.equal(step(id), value, id);
  assert.equal(step('mirror', 'crystal'), 120);
  assert.deepEqual([...results('bomb'), ...results('sand')], [40, 40]);
  assert.ok(sceneFrames(SCENES.penny[0]).some((f) => f.tally?.coins === 1));
  assert.ok(sceneFrames(SCENES.refill[0]).some((f) => f.tally?.stones === 1));
  for (const id of Object.keys(ABILITIES)) assert.ok(SCENES[id], id);
});

test('jedes wertende Modul hat ein Beispiel, das seine Wirkung zeigt', () => {
  const values = {
    cornerstone: 30, polish: 16, talent: 60, rainbow: 40, tower: 60, finalSprint: 80, slimDeck: 45, amplifier: 2,
    bulk: 120, heavyLoad: 120, jackpot: 2, metronome: 40, echo: 20, greenWave: 2, broom: 100, nearly: 60, spotless: 5,
    boiler: 60, longBreath: 80, floodgate: 2, savings: 75, piggy: 3, homeShape: 40, series: 50, sorted: 3,
    homeColor: 40, mono: 60, dyed: 3, sandcastle: 30, dune: 60, recycler: 30, blaster: 60, chain: 2, ritual: 40, coven: 3,
  };
  for (const [id, value] of Object.entries(values)) {
    const steps = SCENES[id].flatMap(sceneFrames).map((f) => f.tally?.step).filter((s) => s?.source === 'module');
    assert.deepEqual(steps.map((s) => [s.id, s.value]), [[id, value]], id);
  }
  assert.deepEqual(results('aftershock'), [120]); // eine Reihe, drei Combo-Schritte
  assert.deepEqual(SCENES.seal.flatMap(sceneFrames).map((f) => f.debt).filter((d) => d !== undefined), [3, 0]);
  assert.deepEqual(SCENES.interest.flatMap(sceneFrames).map((f) => f.interest).filter(Boolean), [3]);
  for (const id of Object.keys(MODULES)) assert.ok(isHelper(id) ? helperFrames(id).length : SCENES[id], id);
});

test('die Helfer-Beispiele zeigen den Shop ohne und mit Helfer', () => {
  const [without, withIt] = helperFrames('regular').map(({ run }) => run.shop.offers.map((o) => priceOf(run, o)));
  assert.deepEqual([without, withIt], [[2, 3, 8, 3], [1, 2, 7, 3]]);
  assert.deepEqual(helperFrames('showcase').map(({ run }) => run.shop.offers.length), [4, 5]);
  assert.deepEqual(helperFrames('guidepost').map((f) => f.marks.length), [0, 1]);
  assert.deepEqual(helperFrames('freeRoll').map(({ run }) => run.coins), [20, 20, 19, 20, 20, 20]);
  for (const [id, { supplies }] of Object.entries(MODULES).filter(([, m]) => m.supplies)) {
    assert.deepEqual([3, 7].map((i) => helperFrames(id)[i].note.vars.n), SUPPLY[supplies], id);
  }
  for (const [id, slots] of [['extension', 6], ['attic', 7]]) {
    const { modules } = helperFrames(id).at(-1).run;
    assert.deepEqual([slotted(modules).length, slotsOf(modules)], [slots, slots]);
  }
});

test('nur Beispiele zu Leergeräumt zeigen den Bonus fürs leere Feld', () => {
  const ids = Object.keys(SCENES).filter((id) => SCENES[id].flatMap(sceneFrames).some((f) => f.tally?.step?.source === 'fullClear'));
  assert.deepEqual(ids.sort(), ['broom', 'fullClear', 'spotless', 'wax']);
});

test('das Eindrehen-Beispiel zeigt den Bonus als eigenen Schritt', () => {
  const steps = sceneFrames(SCENES.spin[0]).map((f) => f.tally?.step?.source).filter(Boolean);
  assert.deepEqual(steps, ['spin']);
});

test('jedes Bild hat eine Dauer', () => {
  for (const scene of Object.values(SCENES).flat()) for (const f of sceneFrames(scene)) assert.ok(f.ms > 0);
});

test('der Ablauf eines Runs geht durch alle Stationen bis in Etappe 2', () => {
  const frames = runFrames();
  assert.deepEqual([...new Set(frames.map((f) => f.station).filter((s) => s !== undefined))], STATIONS.map((_, i) => i));
  assert.deepEqual(frames.filter((f) => f.view === 'coins').map((f) => f.run.phase), ['reward', 'reward', 'reward']);
  const last = frames.at(-1).run;
  assert.equal(last.stage, 1);
  assert.equal(last.modules.length, 2);
  assert.equal(last.deck.length, 15);
});

test('der Einkauf zeigt jede Kartenart und Neuwürfeln', () => {
  const frames = shopFrames();
  for (const kind of ['stone', 'module', 'color', 'ability', 'remove', 'reroll']) assert.ok(frames.some((f) => f.text === `howto.shop.${kind}`), kind);
  const { run } = frames.at(-1);
  assert.equal(run.deck.length, 14); // einer dazu, einer weg
  assert.equal(run.deck[0].ability, 'crystal');
  assert.equal(run.deck[3].color, 'green');
  assert.equal(run.coins, 2);
});

test('alle Bilder der Abläufe haben Dauer und Text', () => {
  for (const f of [...runFrames(), ...shopFrames()]) {
    assert.ok(f.ms > 0);
    assert.ok(f.text in de, f.text);
  }
});
