import assert from 'node:assert/strict';
import test from 'node:test';
import { createRun, MODES } from '../src/core/run.js';
import de from '../src/lang/de.js';
import { choose, EXTRAS, resetProgress, runOptions } from '../src/ui/progress.js';
import { SIGNS } from '../src/ui/symbols.js';

test('Jede Spielart und jeder Zusatz hat Zeichen, Namen und Beschreibung', () => {
  for (const id of [...Object.keys(MODES), ...EXTRAS]) {
    assert.ok(SIGNS[id], id);
    for (const key of [`mode.${id}`, `mode.${id}.text`]) assert.ok(de[key], key);
  }
});

test('Jeder Zusatz ist eine Option von createRun()', () => {
  for (const id of EXTRAS) assert.equal(createRun({ seed: 1, [id]: true })[id], true, id);
});

test('Gesperrtes gilt nicht, auch wenn es gewählt war', () => {
  choose({ mode: 'full', night: true });
  const { mode, night } = runOptions();
  assert.deepEqual({ mode, night }, { mode: 'short', night: false });
  resetProgress();
});
