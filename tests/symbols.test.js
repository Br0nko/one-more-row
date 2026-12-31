import assert from 'node:assert/strict';
import test from 'node:test';
import { ABILITIES, isHelper, MODULES, PLAYSTYLES } from '../src/core/effects.js';
import { PALETTE } from '../src/ui/palette.js';
import { ABILITY_MOTIFS } from '../src/ui/sprites.js';
import { AWARDS } from '../src/ui/awards.js';
import { ABILITY_SYMBOLS, AWARD_SYMBOLS, COLORS, GROUNDS, MODULE_SYMBOLS, SIGNS } from '../src/ui/symbols.js';

const drawn = Object.keys(MODULES).filter((id) => !MODULES[id].supplies && !MODULES[id].trades); // Lieferanten sind Lkw, Händler Marktstände

test('Jede Fähigkeit und jedes Modul hat genau ein Symbol', () => {
  assert.deepEqual(Object.keys(MODULE_SYMBOLS).sort(), drawn.sort());
  assert.deepEqual(Object.keys(AWARD_SYMBOLS).sort(), Object.keys(AWARDS).sort());
  for (const set of [ABILITY_SYMBOLS, ABILITY_MOTIFS]) assert.deepEqual(Object.keys(set).sort(), Object.keys(ABILITIES).sort());
});

test('Symbole sind 12 × 12, die groben Muster 6 × 6, mit bekannten Farben', () => {
  const known = new RegExp(`^[.#o${Object.keys(COLORS).join('')}]+$`);
  for (const [set, size] of [[ABILITY_SYMBOLS, 12], [MODULE_SYMBOLS, 12], [AWARD_SYMBOLS, 12], [SIGNS, 12], [ABILITY_MOTIFS, 6]]) {
    for (const [id, rows] of Object.entries(set)) {
      assert.equal(rows.length, size, id);
      for (const row of rows) assert.ok(row.length === size && known.test(row), `${id}: ${row}`);
    }
  }
});

test('Kein Symbol gleicht einem anderen', () => {
  for (const set of [ABILITY_SYMBOLS, MODULE_SYMBOLS, AWARD_SYMBOLS, SIGNS, ABILITY_MOTIFS]) {
    // Glanzpunkte zählen wie Tinte: Der Umriss muss reichen
    const outlines = Object.values(set).map((rows) => rows.join('').replace(/[^.]/g, '#'));
    outlines.forEach((a, i) => outlines.slice(i + 1).forEach((b, j) => {
      const differing = [...a].filter((c, k) => c !== b[k]).length;
      assert.ok(differing >= a.length / 9, `${Object.keys(set)[i]} und ${Object.keys(set)[i + j + 1]}: ${differing}`);
    }));
  }
});

test('Jede Spielweise hat ihre eigene Grundfarbe', () => {
  const styles = [...PLAYSTYLES, 'helper'];
  const colors = styles.map((style) => GROUNDS[style]?.ground);
  assert.ok(colors.every((color) => PALETTE[color]));
  assert.equal(new Set(colors).size, styles.length);
  assert.ok(Object.keys(MODULES).some(isHelper));
});
