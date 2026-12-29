import assert from 'node:assert/strict';
import test from 'node:test';
import { BOSSES } from '../src/core/bosses.js';
import { bossScene, DEFEAT_TIME, GHOST, SCENES, shard } from '../src/ui/backdrop.js';
import { PALETTE } from '../src/ui/palette.js';

const view = { width: 128, height: 256, top: 32, side: 'right', tollRows: [12, 14], left: 6, flash: true };
const times = Array.from({ length: 400 }, (_, i) => i * 80);

test('Jeder Boss hat eine Szene, die im Feld bleibt', () => {
  assert.deepEqual(Object.keys(SCENES).sort(), Object.keys(BOSSES).sort());
  for (const id of Object.keys(BOSSES)) {
    for (const [side, left] of [['left', 1], ['right', 6], ['right', null]]) {
      const width = id === 'wall' ? 112 : 128;
      for (const now of times) {
        const { ghost, marks } = bossScene(id, now, { ...view, width, side, left });
        assert.ok(ghost.x >= 0 && ghost.x + GHOST.width <= width, `${id} ${now} ${ghost.x}`);
        assert.ok(ghost.y >= view.top && ghost.body <= 0.35);
        for (const m of marks) {
          assert.ok(m.color in PALETTE && m.alpha >= 0 && m.alpha <= 0.7, `${id} ${now}`);
          assert.ok(m.x >= (id === 'wall' ? -16 : 0) && m.x + m.w <= width + (id === 'wall' ? 16 : 0), `${id} ${now} ${m.x}`);
        }
      }
    }
  }
});

test('Gleiche Zeit, gleiches Bild; mit der Zeit bewegt es sich', () => {
  for (const id of Object.keys(BOSSES)) {
    assert.deepEqual(bossScene(id, 5000, view), bossScene(id, 5000, view));
    assert.notDeepEqual(bossScene(id, 5000, view), bossScene(id, 6000, view));
  }
});

test('Der Zöllner holt Münzen nur aus seinen Reihen', () => {
  const coin = bossScene('toll', 800, { ...view, tollRows: [14] }).marks.at(-1);
  assert.equal(coin.y, 14 * 16 + 4);
});

test('Kurzschluss sprüht kurz vor dem Ausfall mehr Funken', () => {
  const calm = { ...view, flash: false };
  assert.ok(bossScene('fuse', 1000, { ...calm, left: 1 }).marks.length > bossScene('fuse', 1000, { ...calm, left: 6 }).marks.length);
});

test('Ohne Blitze wird es beim Stromausfall nur langsam hell und dunkel', () => {
  const body = times.map((now) => bossScene('blackout', now, { ...view, flash: false }).ghost.body);
  body.slice(1).forEach((value, i) => assert.ok(Math.abs(value - body[i]) < 0.03));
});

test('Ein besiegter Boss zerfällt vollständig und schnell', () => {
  assert.ok(DEFEAT_TIME <= 1000);
  for (const id of Object.keys(BOSSES)) {
    const at = (age) => Array.from({ length: 132 }, (_, n) => shard(id, n % 12, Math.floor(n / 12), age));
    assert.ok(at(100).every((s) => s.alpha === 0.9 && Math.abs(s.dx) === 3));
    assert.ok(at(DEFEAT_TIME - 150).some((s) => Math.abs(s.dx) + Math.abs(s.dy) > 15), id);
    assert.ok(at(DEFEAT_TIME).every((s) => s.alpha === 0));
    for (const s of [...at(300), ...at(600)]) {
      assert.ok(Number.isFinite(s.dx) && Number.isFinite(s.dy) && (s.color === null || s.color in PALETTE));
    }
  }
});
