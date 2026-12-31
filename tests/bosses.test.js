import assert from 'node:assert/strict';
import test from 'node:test';
import { bossLevel, BOSSES } from '../src/core/bosses.js';
import { createRound, darkInfo, holdsLeft, landing, pressInfo } from '../src/core/game.js';
import { isDark } from '../src/ui/renderer.js';
import { SHAPES, shapeCells, SPECIAL_SHAPES } from '../src/core/pieces.js';
import { createRun, startRound } from '../src/core/run.js';
import { activeCells } from '../src/core/rotation.js';
import { upgrade } from '../src/ui/save.js';
import { clearTimeline } from '../src/ui/timeline.js';
import { boardFrom, play, roundWith, times } from './helpers.js';

const left = times(9, 'left');

test('Spezialformen: 1 bis 6 Blöcke, keine zweimal', () => {
  assert.deepEqual(SPECIAL_SHAPES.map((s) => SHAPES[s].cells.length).sort(), [1, 2, 3, 3, 5, 5, 5, 5, 6]);
  const key = (shape, rot) => {
    const cells = shapeCells(shape, rot);
    const min = [0, 1].map((i) => Math.min(...cells.map((c) => c[i])));
    return cells.map(([x, y]) => `${x - min[0]},${y - min[1]}`).sort().join(' ');
  };
  const all = Object.keys(SHAPES).map((shape) => [0, 1, 2, 3].map((rot) => key(shape, rot)).sort()[0]);
  assert.equal(new Set(all).size, all.length);
});

test('Spezialformen starten im Feld, lassen sich sofort drehen und an beide Wände schieben', () => {
  for (const shape of SPECIAL_SHAPES) {
    const s = roundWith([shape]);
    assert.ok(activeCells(s.active).every(([, y]) => y >= 0 && y <= 2), shape);
    assert.equal(play(s, 'rotateCw').events[0].type, 'rotated', shape);
    for (const [dir, edge] of [['left', 0], ['right', 7]]) {
      const xs = activeCells(play(s, ...times(9, dir)).state.active).map(([x]) => x);
      assert.ok(xs.includes(edge), `${shape} ${dir}`);
    }
    assert.equal(play(s, 'drop').state.board.flat().filter(Boolean).length, shapeCells(shape).length);
  }
});

test('Langer Balken räumt 5 Reihen für 1.000 Punkte', () => {
  const s = { ...roundWith(['longBar', 'square'], { target: 9999 }), board: boardFrom(Array(5).fill('#######.')) };
  const { state } = play(s, 'rotateCw', ...times(9, 'right'), 'drop');
  assert.equal(state.score, 1000);
});

test('Mauer: Reihen sind 7 breit und geben 35 Punkte, die Seite hängt am Startwert', () => {
  const { state } = createRound({ seed: 2, boss: 'wall' });
  assert.equal(state.config.cols, 7);
  assert.ok(state.board.every((row) => row.length === 7));
  assert.equal(state.config.wall, 'right');
  assert.equal(createRound({ seed: 3, boss: 'wall' }).state.config.wall, 'left');
  const s = { ...roundWith(['bar', 'square'], { boss: 'wall' }), board: boardFrom(['....###'], 7) };
  assert.equal(play(s, ...left, 'drop').state.score, 35);
});

test('Mauer: ab der Mitte 6 Spalten, am Ende auch 2 Reihen niedriger', () => {
  const size = (level) => { const { board, config } = createRound({ seed: 2, boss: 'wall', level }).state; return [board[0].length, board.length, config.wallCols]; };
  assert.deepEqual([1, 2, 3].map(size), [[7, 16, 1], [6, 16, 2], [6, 14, 2]]);
});

test('Stromausfall: 2, 1 oder kein Stein ist zu sehen', () => {
  for (const [level, count] of [[1, 2], [2, 1], [3, 0]]) {
    let { state } = createRound({ seed: 4, boss: 'blackout', level });
    for (let i = 0; i < 3; i++) {
      assert.equal(state.queue.length, count);
      state = play(state, i ? 'drop' : 'hold').state;
      assert.ok(state.active);
    }
  }
});

test('Stromausfall: Bei jedem 6., 5. oder 4. Stein ist das Feld dunkel, bis er liegt', () => {
  for (const [level, every] of [[1, 6], [2, 5], [3, 4]]) {
    let { state } = createRound({ seed: 4, boss: 'blackout', level });
    const dark = [];
    for (let n = 1; n <= 2 * every && state.active; n++) {
      if (isDark(state)) dark.push(n);
      assert.equal(darkInfo(state).left === 1, isDark(state));
      assert.equal(isDark(play(state, 'hold').state), isDark(state)); // Halten hilft nicht
      assert.equal(isDark({ ...state, active: null }), false);
      state = { ...play(state, 'drop').state, board: createRound({ seed: 4 }).state.board };
    }
    assert.deepEqual(dark, [every, 2 * every]);
  }
  assert.equal(isDark(createRound({ seed: 4 }).state), false);
});

test('Schrottplatz: Reihen mit zufälligen Lücken, nie direkt neben- oder übereinander, ohne Punkte, für den Multi zählen sie', () => {
  for (const [level, rows] of [[1, 2], [2, 3], [3, 5]]) {
    const counts = new Set();
    for (let seed = 1; seed <= 60; seed++) {
      const { board } = createRound({ seed, boss: 'scrap', level }).state;
      assert.deepEqual(board, createRound({ seed, boss: 'scrap', level }).state.board);
      const filled = board.filter((row) => row.some(Boolean));
      assert.equal(filled.length, rows);
      assert.ok(filled.flat().every((block) => !block || block.scrap));
      const gaps = filled.map((row) => row.flatMap((block, x) => (block ? [] : [x])));
      gaps.forEach((xs, i) => {
        counts.add(xs.length);
        assert.ok(!xs.some((x) => xs.includes(x + 1) || gaps[i - 1]?.includes(x)));
      });
    }
    assert.deepEqual([...counts].sort(), [1, 2, 3]);
  }
  const s = roundWith(['bar', 'square'], { target: 9999, modules: ['polish'] });
  const board = boardFrom(['#######.', '#######.']).map((row) => row.map((b) => b && { ...b, scrap: true }));
  const { events } = play({ ...s, board }, 'rotateCw', ...times(9, 'right'), 'drop');
  const cleared = events.find((e) => e.type === 'cleared');
  assert.equal(cleared.result, (2 * 5 + 2 * 2) * 2); // nur zwei eigene Blöcke, auch für das Modul
  assert.equal(clearTimeline(cleared).filter((e) => e.type === 'ignite').at(-1).points, 10);
});

test('Wärter: Halten ist begrenzt', () => {
  for (const [level, max] of [[1, 6], [2, 3], [3, 0]]) {
    let { state } = createRound({ seed: 3, boss: 'warden', level });
    let held = 0;
    for (let i = 0; i < 8; i++) {
      const out = play(state, 'hold');
      if (out.events[0].type === 'held') held += 1;
      state = play(out.state, i % 2 ? 'left' : 'right', 'drop').state;
      if (state.status !== 'playing') break;
    }
    assert.ok(held === max || state.status !== 'playing');
    assert.equal(holdsLeft(state), max - held);
  }
  assert.equal(holdsLeft(createRound({ seed: 3 }).state), null);
});

test('Rost: Jeder 5., 4. oder 3. Stein lässt sich weder drehen noch halten', () => {
  for (const [level, every] of [[1, 5], [2, 4], [3, 3]]) {
    const { state } = createRound({ seed: 3, boss: 'rust', level });
    assert.deepEqual([state.active.piece, ...state.queue].map((p) => !!p.rusty), [1, 2, 3, 4, 5, 6].map((n) => n % every === 0));
  }
  const { state } = createRound({ seed: 3, boss: 'rust', level: 3 });
  const rusty = { ...state, active: { ...state.active, piece: state.queue[1] } };
  for (const held of [null, state.queue[0]]) {
    for (const command of ['rotateCw', 'rotateCcw', 'hold']) assert.equal(play({ ...rusty, held }, command).events[0].type, 'rejected');
  }
  assert.equal(play(rusty, 'left').events[0].type, 'moved');
  // ein anderer Stein darf gegen einen rostigen aus der Vorschau getauscht werden
  assert.ok(play({ ...state, queue: [state.queue[1]] }, 'hold').state.active.piece.rusty);
});

test('Presse: Die Decke sinkt, der Stein startet tiefer und dreht sich nicht in sie hinein', () => {
  for (const [level, every] of [[1, 8], [2, 6], [3, 4]]) {
    const { state } = createRound({ seed: 3, boss: 'press', level });
    assert.deepEqual(pressInfo({ ...state, placed: every - 1 }), { rows: 0, left: 1 });
    assert.deepEqual(pressInfo({ ...state, placed: 2 * every }), { rows: 2, left: every });
    const low = play({ ...state, placed: 2 * every - 1 }, 'drop').state;
    assert.ok(activeCells(low.active).every(([, y]) => y >= 2));
    for (const turned of [play(low, 'rotateCw').state, play(low, 'rotateCcw').state]) assert.ok(activeCells(turned.active).every(([, y]) => y >= 2));
  }
});

test('Stufe: gleichmäßig über den Run verteilt', () => {
  assert.deepEqual([0, 1, 2].map((s) => bossLevel(s, 3)), [1, 2, 3]);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map((s) => bossLevel(s, 8)), [1, 1, 1, 2, 2, 2, 3, 3]);
});

test('Alte Runs: Eine laufende Bossrunde behält ihre Werte', () => {
  const run = startRound({ ...createRun({ seed: 1 }), round: 2, bosses: ['toll', 'wall', 'blackout'] });
  const { level, scrapRows, scrapGaps, holds, rustEvery, pressEvery, wallCols, ...config } = run.current.config;
  const { holds: _, drawn, ...current } = run.current;
  const next = upgrade({ ...run, version: 7, current: { ...current, config: { ...config, mild: true } } });
  assert.deepEqual(next.current.config, run.current.config);
  assert.equal(next.version, run.version);
  assert.ok(play(next.current, 'hold', 'drop').state.placed === 1);
});

test('Stromausfall: nur der nächste Stein ist zu sehen, die Folge bleibt gleich', () => {
  const normal = createRound({ seed: 4 }).state;
  let { state } = createRound({ seed: 4, boss: 'blackout', level: 2 });
  assert.equal(state.queue.length, 1);
  for (const piece of normal.queue.slice(0, 3)) {
    assert.equal(state.queue[0].id, piece.id);
    state = play(state, 'drop').state;
    assert.equal(state.queue.length, 1);
  }
});

test('Zöllner: Reihe 2 und 4 von unten geben keine Punkte, zählen aber für den Multi', () => {
  const at = (rows, ability = null) => {
    const s = roundWith(['bar', 'square'], { boss: 'toll', level: 2, target: 9999 });
    const start = { ...s, board: boardFrom(Array(rows).fill('#######.')) };
    start.active = { ...start.active, piece: { ...start.active.piece, ability } };
    return play(start, 'rotateCw', ...times(9, 'right'), 'drop').events.find((e) => e.type === 'cleared');
  };
  assert.deepEqual([1, 2, 3, 4].map((n) => at(n).result), [40, 80, 240, 320]);
  // Kristall zählt nur in den zwei freien Reihen, Glut in allen
  assert.equal(at(4, 'crystal').result, (80 + 60) * 4);
  assert.equal(at(4, 'ember').result, 80 * 8);
  // Das sichtbare Hochzählen endet beim selben Wert
  const lit = clearTimeline(at(4)).filter((e) => e.type === 'ignite');
  assert.equal(lit.at(-1).points, 80);
  assert.equal(lit[7].points, 40);
  assert.equal(lit[15].points, 40); // Reihe 2 bringt nichts dazu
});

test('Zöllner: erst Reihe 2, dann auch 4, am Ende auch 6', () => {
  const s = roundWith(['bar', 'square'], { boss: 'toll', level: 1, target: 9999 });
  const four = { ...s, board: boardFrom(Array(4).fill('#######.')) };
  assert.equal(play(four, 'rotateCw', ...times(9, 'right'), 'drop').state.score, 120 * 4);
  const rows = (stage) => startRound({ ...createRun({ seed: 1 }), stage, round: 2, bosses: ['toll', 'toll', 'toll'] }).current.config.tollRows;
  assert.deepEqual([0, 1, 2].map(rows), [[14], [14, 12], [14, 12, 10]]);
});

test('Der Schatten bleibt bei allen Bossen im Feld', () => {
  for (const boss of Object.keys(BOSSES)) for (const level of [1, 2, 3]) {
    const { state } = createRound({ seed: 11, boss, level });
    assert.ok(activeCells(landing(state)).every(([x, y]) => state.board[y][x] === null));
  }
});
