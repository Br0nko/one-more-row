import assert from 'node:assert/strict';
import test from 'node:test';
import { BOSSES } from '../src/core/bosses.js';
import { createRun, goEndless, leaveShop, MODES, openShop, playRun, roundInfo, startRound, takeLoot } from '../src/core/run.js';
import { appendLine, roundLine } from '../src/ui/log.js';
import { upgrade } from '../src/ui/save.js';
import { countStep, emptyStats } from '../src/ui/stats.js';
import { boardFrom } from './helpers.js';

const near = (run) => ({ ...run, current: { ...run.current, score: 1e9, board: boardFrom(['#.......']) } });
/** Spielt eine Runde bis zum Sieg; das eigene Feld umgeht Mauer und Schrott. */
function win(run) {
  const started = near(startRound({ ...run }));
  const plain = { ...started.current, config: { ...started.current.config, cols: 8 } };
  return playRun({ ...started, current: plain }, 'drop').run;
}
const onward = (run) => leaveShop(run.loot ? takeLoot(run, 'coins') : openShop(run));
function wonRun(options) {
  let run = createRun(options);
  while (run.phase !== 'won') run = run.phase === 'map' ? win(run) : onward(run);
  return run;
}

test('Endlos: nach dem letzten Boss folgen Beute, Shop und die nächste Etappe', () => {
  const won = wonRun({ seed: 3 });
  assert.equal(won.loot, null);
  const run = goEndless(won);
  assert.deepEqual([run.phase, run.endless, run.coins], ['reward', true, won.coins]);
  assert.ok(run.loot);
  const next = onward(run);
  assert.deepEqual([next.phase, next.stage, next.round], ['map', 3, 0]);
  assert.equal(goEndless(next), next);
});

test('Endlos: Bosse immer in Stufe 3, nie zweimal derselbe hintereinander, Ziele steigen', () => {
  for (const mode of Object.keys(MODES)) {
    const met = new Set();
    for (const seed of [1, 2, 3]) {
      let run = onward(goEndless(wonRun({ seed, mode })));
      let last = MODES[mode].at(-1);
      let previous = run.bosses[run.stage - 1];
      for (let i = 0; i < 15; i++) {
        const targets = last.map((_, round) => roundInfo(run, round).target);
        targets.forEach((target, round) => assert.ok(target > last[round]));
        last = targets;
        const { boss, level } = roundInfo(run, last.length - 1);
        assert.equal(level, 3);
        assert.ok(boss in BOSSES && boss !== previous);
        met.add(boss);
        previous = boss;
        for (let round = 0; round < last.length; round++) {
          run = win(run);
          assert.equal(run.phase, 'reward');
          run = onward(run);
        }
      }
    }
    assert.equal(met.size, Object.keys(BOSSES).length);
  }
});

test('Endlos: derselbe Startwert bringt dieselben Bosse', () => {
  const list = () => {
    let run = onward(goEndless(wonRun({ seed: 9 })));
    for (let i = 0; i < 9; i++) run = onward(win(run));
    return run.bosses;
  };
  assert.deepEqual(list(), list());
});

test('Endlos zählt als ein gewonnener Run, auch wenn man später verliert', () => {
  const run = near(startRound(onward(goEndless(wonRun({ seed: 3 })))));
  const lost = { ...run, phase: 'lost', current: { ...run.current, status: 'lost', reason: 'stones' } };
  const stats = countStep({ ...emptyStats(), runs: 1, wins: 1 }, run, lost);
  assert.deepEqual([stats.runs, stats.wins, stats.furthest], [1, 1, 4]);
  const log = appendLine(appendLine([], 3, 'a', 'won'), 3, roundLine(lost), 'won');
  assert.equal(log.length, 1);
  assert.equal(log[0].end, 'won');
  assert.match(log[0].lines[1], /^4-1: lost\(stones\) endless /);
  assert.equal(appendLine(log, 3, 'neu').length, 2);
});

test('Runs von vor Version 12 sind nicht endlos', () => {
  const { endless, ...old } = createRun({ seed: 1 });
  assert.equal(endless, false);
  assert.deepEqual(upgrade({ ...old, version: 11 }), createRun({ seed: 1 }));
  assert.equal(upgrade({ ...old, version: 10 }).endless, false);
});
