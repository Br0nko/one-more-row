import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULTS } from '../src/core/config.js';
import { boardFrom, play, roundWith, times } from './helpers.js';

const cleared = (lines, options = {}, state = {}) => {
  const s = { ...roundWith(['bar', 'square'], { target: 99999, fullClearMulti: DEFAULTS.fullClearMulti, ...options }), board: boardFrom(lines), ...state };
  return play(s, ...times(2, 'right'), 'drop').events.find((e) => e.type === 'cleared');
};

test('Leeres Feld: +5 Multi als eigener Schritt', () => {
  const event = cleared(['####....']);
  assert.deepEqual(event.steps.at(-1), { source: 'fullClear', id: null, op: 'multi', value: 5, points: 40, multi: 6 });
  assert.equal(event.result, 240);
});

test('Ein einziger übriger Block genügt, und es gibt nichts', () => {
  assert.equal(cleared(['#.......', '####....']).result, 40);
});

test('Reihenfolge: vor Combo und Modulen', () => {
  const { steps, multi } = cleared(['####....'], { modules: ['greenWave'] }, { combo: 1 });
  assert.deepEqual(steps.slice(-3).map((x) => x.source), ['fullClear', 'combo', 'module']);
  assert.equal(multi, (1 + 5 + 1) * 2);
});
