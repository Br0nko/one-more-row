import assert from 'node:assert/strict';
import test from 'node:test';
import { boardFrom, play, roundWith, times } from './helpers.js';

const POCKET = ['..##....', '...#....', '###...##', '####.###'];
const TWIST = [...times(10, 'lower'), 'rotateCw', ...times(3, 'lower'), 'rotateCw'];
const cleared = (lines, shape, commands, options = {}) => {
  const s = { ...roundWith([shape, 'square'], { target: 99999, ...options }), board: boardFrom(lines) };
  return play(s, ...commands, 'drop').events.find((e) => e.type === 'cleared');
};

test('Eingedrehter Stein: +3 Multi als eigener Schritt', () => {
  const event = cleared(POCKET, 'fork', TWIST);
  assert.equal(event.rows.length, 2);
  assert.deepEqual(event.steps.at(-1), { source: 'spin', id: null, op: 'multi', value: 3, points: 80, multi: 5 });
  assert.equal(event.result, 400);
});

test('Spiegelbildlich genauso', () => {
  const lines = POCKET.map((line) => [...line].reverse().join(''));
  const event = cleared(lines, 'fork', TWIST.map((c) => (c === 'rotateCw' ? 'rotateCcw' : c)));
  assert.equal(event.result, 400);
});

test('Kein Bonus, wenn der Stein von oben hineinpasst', () => {
  // dieselbe Lücke ohne Überhang: jede Stellung, die beide Reihen räumt
  const hits = ['left', 'right'].flatMap((dir) => [0, 1, 2].map((n) =>
    cleared(POCKET.slice(2), 'fork', ['rotateCw', 'rotateCw', ...times(n, dir)])))
    .filter((e) => e?.rows.length === 2);
  assert.ok(hits.length > 0);
  for (const event of hits) assert.equal(event.result, 160);
  // Schacht am Rand
  assert.equal(cleared(Array(4).fill('#######.'), 'bar', ['rotateCw', ...times(9, 'right')]).result, 640);
});

test('Jede eingedrehte Lage ist nur durch Drehen erreichbar', () => {
  // alle erreichbaren Lagen durchsuchen: Führt ein Schieben oder Senken hin, gibt es keinen Bonus
  const start = { ...roundWith(['fork', 'square'], { target: 99999 }), board: boardFrom(POCKET) };
  const seen = new Map([[JSON.stringify(start.active), start]]);
  let spins = 0;
  for (const state of seen.values()) {
    for (const command of ['left', 'right', 'lower', 'rotateCw', 'rotateCcw']) {
      const { state: next } = play(state, command);
      const bonus = play(next, 'drop').events.find((e) => e.type === 'cleared')?.steps.some((x) => x.source === 'spin');
      if (bonus && next !== state) {
        assert.match(command, /^rotate/);
        spins += 1;
      }
      const key = JSON.stringify(next.active);
      if (!seen.has(key)) seen.set(key, next);
    }
  }
  assert.ok(spins > 0);
});

test('Ohne Räumung gibt es keinen Bonus', () => {
  const s = { ...roundWith(['fork', 'square'], { target: 99999 }), board: boardFrom(['..##....', '...#....', '.##...##', '.###.###']) };
  assert.equal(play(s, ...TWIST, 'drop').state.score, 0);
});

test('Reihenfolge: nach den Steinen, vor der Combo', () => {
  const s = { ...roundWith(['fork', 'square'], { target: 99999, modules: ['greenWave'] }), board: boardFrom(POCKET), combo: 1 };
  const { steps } = play(s, ...TWIST, 'drop').events.find((e) => e.type === 'cleared');
  assert.deepEqual(steps.slice(-3).map((x) => x.source), ['spin', 'combo', 'module']);
  assert.equal(steps.at(-1).multi, (2 + 3 + 1) * 2);
});
