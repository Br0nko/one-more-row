import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { PALETTE } from '../src/ui/palette.js';

test('CSS und Skript haben dieselben Farben', () => {
  const css = readFileSync(new URL('../css/style.css', import.meta.url), 'utf8');
  const found = [...css.matchAll(/^ {2}--c-(\w+): (#[0-9a-f]{6});$/gm)].map(([, name, value]) => [name, value]);
  assert.deepEqual(Object.fromEntries(found), PALETTE);
});
