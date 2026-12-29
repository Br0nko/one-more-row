import assert from 'node:assert/strict';
import test from 'node:test';
import { assignKey, commandFor, DEFAULT_KEYS, isUsable, readKeys } from '../src/ui/keys.js';

test('Vorgabe: jede Taste gehört zu genau einem Befehl', () => {
  assert.equal(commandFor(DEFAULT_KEYS, 'arrowleft'), 'left');
  assert.equal(commandFor(DEFAULT_KEYS, 'x'), 'rotateCw');
  assert.equal(commandFor(DEFAULT_KEYS, 'z'), 'rotateCcw');
  assert.equal(commandFor(DEFAULT_KEYS, ' '), 'drop');
  assert.equal(commandFor(DEFAULT_KEYS, 'q'), null);
  assert.deepEqual(readKeys(DEFAULT_KEYS), DEFAULT_KEYS);
});

test('Neue Taste ersetzt nur ihren Platz, die Vorlage bleibt unverändert', () => {
  const before = structuredClone(DEFAULT_KEYS);
  const keys = assignKey(DEFAULT_KEYS, 'left', 0, 'a');
  assert.deepEqual(keys, { ...before, left: ['a', null] });
  assert.equal(commandFor(keys, 'arrowleft'), null);
  assert.deepEqual(DEFAULT_KEYS, before);
});

test('Vergebene Taste: beide Plätze tauschen', () => {
  const keys = assignKey(DEFAULT_KEYS, 'hold', 0, ' ');
  assert.deepEqual([keys.hold, keys.drop], [[' ', null], ['c', null]]);
  assert.deepEqual(assignKey(DEFAULT_KEYS, 'rotateCw', 0, 'x').rotateCw, ['x', 'arrowup']);
  assert.deepEqual(assignKey(DEFAULT_KEYS, 'hold', 0, 'c'), DEFAULT_KEYS);
});

test('Kein Befehl verliert seine letzte Taste', () => {
  assert.equal(assignKey(DEFAULT_KEYS, 'left', 1, 'c'), null);
  const keys = assignKey(DEFAULT_KEYS, 'left', 1, 'x'); // Drehen behält den Pfeil
  assert.deepEqual([keys.left, keys.rotateCw], [['arrowleft', 'x'], ['arrowup', null]]);
});

test('Esc, Tab, Strg und F-Tasten sind gesperrt', () => {
  for (const key of ['escape', 'tab', 'control', 'f5', 'dead', '']) assert.equal(isUsable(key), false, key);
  for (const key of ['f', 'ö', 'shift', 'enter', '5']) assert.equal(isUsable(key), true, key);
  assert.equal(assignKey(DEFAULT_KEYS, 'left', 0, 'escape'), null);
});

test('Kaputte gespeicherte Belegungen fallen auf die Vorgabe zurück', () => {
  const bad = [undefined, null, {}, { ...DEFAULT_KEYS, left: [null, null] }, { ...DEFAULT_KEYS, left: ['c', null] },
    { ...DEFAULT_KEYS, left: ['tab', null] }, { ...DEFAULT_KEYS, left: [5, null] }];
  for (const stored of bad) assert.deepEqual(readKeys(stored), DEFAULT_KEYS);
  const own = assignKey(DEFAULT_KEYS, 'left', 0, 'a');
  assert.deepEqual(readKeys(JSON.parse(JSON.stringify(own))), own);
});
