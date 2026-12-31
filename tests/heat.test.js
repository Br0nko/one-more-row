import assert from 'node:assert/strict';
import test from 'node:test';
import { heatAt, heatOf, heatScene, HEAT_TIME, MAX_HEAT } from '../src/ui/heat.js';
import { PALETTE } from '../src/ui/palette.js';

const view = { width: 128, height: 256, top: 32 };

test('Combo-Flamme: ab Combo 2, je Combo höher, ab 5 voll', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 9].map(heatOf), [0, 0, 1, 2, 3, 4, 4]);
  const top = (level) => Math.min(...heatScene(0, level, view).flames.map((m) => m.y));
  assert.deepEqual([1, 2, 3, 4].map(top), [200, 144, 88, 32]);
  assert.deepEqual(heatScene(0, 0, view), { flames: [], embers: [] });
});

test('Sie bleibt am Rand und im Feld, die Funken blass', () => {
  for (let time = 0; time < 9000; time += 80) {
    for (const level of [0.4, 1, 2.5, MAX_HEAT]) {
      const { flames, embers } = heatScene(time, level, view);
      for (const m of [...flames, ...embers]) assert.ok(m.color in PALETTE && m.x >= 0 && m.x + m.w <= 128 && m.y >= view.top && m.y + m.h <= 256);
      assert.ok(flames.every((m) => m.w <= 4 && (m.x === 0 || m.x + m.w === 128)));
      assert.ok(embers.every((m) => m.alpha <= 0.6));
    }
  }
});

test('Ohne Bewegung steht sie still, reißt die Combo, erlischt sie schnell', () => {
  assert.deepEqual(heatScene(null, 2, view), heatScene(null, 2, view));
  assert.equal(heatScene(null, 2, view).embers.length, 0);
  assert.deepEqual([0, HEAT_TIME / 2, HEAT_TIME].map((age) => heatAt({ from: 4, to: 0, start: 100 }, 100 + age)), [4, 2, 0]);
  assert.ok(HEAT_TIME <= 300);
});
