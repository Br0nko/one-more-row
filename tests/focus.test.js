import assert from 'node:assert/strict';
import test from 'node:test';
import { nextFocus } from '../src/ui/focus.js';

const box = (id, left, top, width, height = 40, group = null) => ({ id, left, top, right: left + width, bottom: top + height, group });
const go = (all, from, ...dirs) => dirs.reduce((id, dir) => {
  const at = all.find((r) => r.id === id);
  return nextFocus(at, all.filter((r) => r !== at), dir)?.id ?? id;
}, from);

test('Liste untereinander: hoch und runter, am Rand läuft es um, seitlich passiert nichts', () => {
  const all = [box('a', 0, 0, 200), box('b', 0, 50, 200), box('c', 0, 100, 200)];
  assert.equal(go(all, 'a', 'down', 'down'), 'c');
  assert.equal(go(all, 'c', 'down'), 'a');
  assert.equal(go(all, 'a', 'up'), 'c');
  assert.equal(go(all, 'b', 'left', 'right'), 'b');
});

test('Die nächste Zeile zählt, auch wenn dort nichts genau darunter liegt', () => {
  const all = [box('tab', 0, 0, 100), box('tab2', 110, 0, 100), box('de', 250, 60, 60), box('en', 320, 60, 60), box('check', 350, 110, 28, 28), box('back', 0, 160, 380)];
  assert.equal(go(all, 'tab', 'down'), 'de');
  assert.equal(go(all, 'de', 'right', 'down', 'down'), 'back');
  assert.equal(go(all, 'back', 'up'), 'check');
});

test('Raster: seitlich in der Zeile, in der Liste geht es vor den Knöpfen darunter weiter', () => {
  const tiles = Array.from({ length: 8 }, (_, i) => box(`t${i}`, (i % 3) * 50, 60 + Math.floor(i / 3) * 50, 44, 44, 'list'));
  const all = [box('tabs', 0, 0, 144), ...tiles, box('back', 0, 170, 144)]; // die dritte Zeile liegt hinter dem Knopf
  assert.equal(go(all, 't0', 'right', 'right', 'right'), 't2');
  assert.equal(go(all, 't1', 'down', 'down'), 't7');
  assert.equal(go(all, 't0', 'up'), 'tabs');
  assert.equal(go(all, 't7', 'right'), 't7');
});

test('Knöpfe neben einer Liste sind auch ohne gleiche Höhe erreichbar', () => {
  const all = [box('t0', 0, 60, 44, 44, 'list'), box('t1', 50, 60, 44, 44, 'list'), box('back', 200, 250, 100)];
  assert.equal(go(all, 't0', 'right', 'right'), 'back');
  assert.equal(go(all, 'back', 'left'), 't1');
});
