import assert from 'node:assert/strict';
import test from 'node:test';
import { createBoard } from '../src/core/board.js';
import { createStarterDeck } from '../src/core/deck.js';
import { ABILITIES, MODULES } from '../src/core/effects.js';
import {
  createRound, curseDebt, dispatch, fuseInfo, landingPreview, stonesLeft,
} from '../src/core/game.js';
import { BASE_SHAPES } from '../src/core/pieces.js';
import { PRESETS, presetSetup } from '../src/core/presets.js';
import de from '../src/lang/de.js';
import { boardText, play, roundWith, times } from './helpers.js';

const left = times(9, 'left');
const right = times(9, 'right');
const find = (events, type) => events.find((e) => e.type === type);

/**
 * Feld aus Text. '.' leer, '#' einzelne Steine ohne Fähigkeit, Buchstaben laut legend.
 * Gleiche Buchstaben gehören zu einem Stein.
 */
function board(lines, legend = {}) {
  const out = createBoard(8, 16);
  let single = 100;
  lines.forEach((line, i) => [...line].forEach((c, x) => {
    if (c === '.') return;
    const stone = c === '#' ? single++ : 200 + c.charCodeAt(0);
    out[16 - lines.length + i][x] = {
      stone, pieceId: 'x', shape: 'square', color: 'steel', ability: null, ...legend[c],
    };
  }));
  return out;
}

/** Runde mit einem Stein bestimmter Form und Fähigkeit, danach folgen Quadrate. */
function setup(shape, ability, lines, { legend, modules = [], ...state } = {}) {
  const s = roundWith([shape, 'square'], { target: 99999, modules });
  return {
    ...s, board: board(lines, legend), ...state,
    active: { ...s.active, piece: { ...s.active.piece, ability } },
  };
}
const score = (s, ...commands) => play(s, ...commands, 'drop').state.score;

test('Alle Fähigkeiten und Module haben Namen und Text in beiden Sprachen', () => {
  assert.equal(Object.keys(ABILITIES).length, 17);
  assert.equal(Object.keys(MODULES).length, 49);
  for (const id of Object.keys(ABILITIES)) assert.ok(de[`ability.${id}`] && de[`ability.${id}.text`], id);
  for (const id of Object.keys(MODULES)) assert.ok(de[`module.${id}`] && de[`module.${id}.text`], id);
});

test('Kristall: +30 Punkte je geräumtem Block', () => {
  assert.equal(score(setup('bar', 'crystal', ['....####']), ...left), 40 + 120);
  // aufrecht wird nur ein Block geräumt
  assert.equal(score(setup('bar', 'crystal', ['#######.']), 'rotateCw', ...right), 40 + 30);
});

test('Glut: +1 Multi je geräumtem Block', () => {
  assert.equal(score(setup('bar', 'ember', ['....####']), ...left), 40 * 5);
});

test('Resonanz: +20 je angrenzendem gleichfarbigen Block anderer Steine', () => {
  const pink = { color: 'pink' };
  // rechts daneben 1, darunter 2 gleichfarbige; der andersfarbige und der diagonale zählen nicht
  const s = setup('bar', 'resonance', ['....a###', 'bb#..b..'], { legend: { a: pink, b: pink } });
  assert.equal(score(s, ...left), 40 + 60);
  // die eigenen Blöcke zählen nie
  assert.equal(score(setup('bar', 'resonance', ['....####']), ...left), 40);
});

test('Blei: +60 Punkte einmal je Stein, nicht drehbar, aber haltbar', () => {
  const s = setup('bar', 'lead', ['....####']);
  assert.equal(score(s, ...left), 100);
  assert.equal(play(s, 'rotateCw').events[0].type, 'rejected');
  assert.equal(play(s, 'rotateCcw').events[0].type, 'rejected');
  assert.equal(play(s, 'hold').state.held.ability, 'lead');
});

test('Fluch: ×1,5 einmal je Stein, aufgerundet, immer nach dem Addieren', () => {
  assert.equal(score(setup('bar', 'curse', ['....####']), ...left), 80);
  // Fluch liegt links von Glut, wird aber danach gerechnet: (1 + 2) × 1,5 → 5, × 1,5 → 8
  const legend = { a: { ability: 'curse' }, b: { ability: 'ember' } };
  const { events } = play(setup('bar', 'curse', ['aabb....'], { legend }), ...right, 'drop');
  const cleared = find(events, 'cleared');
  assert.equal(cleared.multi, 8);
  assert.deepEqual(cleared.steps.map((x) => x.id), [null, null, 'ember', 'curse', 'curse']);
});

test('Fluch: liegen gebliebene Steine kosten 3 Münzen, mit Bannsiegel nichts', () => {
  const legend = { a: { ability: 'curse' }, b: { ability: 'curse' } };
  assert.deepEqual(curseDebt(setup('bar', null, ['aa.bbb..'], { legend })), { stones: 2, coins: 6 });
  assert.deepEqual(curseDebt(setup('bar', null, ['aa......'], { legend, modules: ['seal'] })), { stones: 1, coins: 0 });
});

test('Spiegel: übernimmt vom Stein mit dem größten Kontakt, bei Gleichstand vom linken', () => {
  const legend = { a: { ability: 'crystal' }, b: { ability: 'ember' } };
  const copied = (lines) => find(play(setup('bar', 'mirror', lines, { legend }), ...left, 'drop').events, 'copied')?.ability;
  assert.equal(copied(['abbb....']), 'ember');
  assert.equal(copied(['aabb....']), 'crystal');
  assert.equal(copied(['bbaa....']), 'ember');
  assert.equal(copied(['####....']), undefined);
  assert.equal(copied(['........']), undefined);
});

test('Spiegel: die Kopie wirkt, der Deckstein bleibt ein Spiegel, Kopien sind kopierbar', () => {
  const legend = { a: { ability: 'crystal' } };
  const { state, events } = play(setup('bar', 'mirror', ['....####', 'aaaa....'], { legend }), ...left, 'drop');
  assert.equal(find(events, 'cleared').result, 40 + 120);
  assert.equal(find(events, 'landed').piece.ability, 'mirror');
  assert.equal(state.score, 160);
  const chain = { c: { ability: 'lead', mirrored: true } };
  assert.equal(find(play(setup('bar', 'mirror', ['cccc....'], { legend: chain }), ...left, 'drop').events, 'copied').ability, 'lead');
});

test('Bombe: sprengt nur, worauf sie aufliegt, und sinkt nach; daneben passiert nichts', () => {
  const s = setup('square', 'bomb', ['#..#....', '####....', '####....']);
  const { state, events } = play(s, 'left', 'left', 'drop');
  assert.deepEqual(find(events, 'blasted').blocks.map(({ x, y }) => [x, y]), [[1, 14], [2, 14]]);
  assert.deepEqual(boardText(state.board, 4), ['........', '####....', '####....', '####....']);
  assert.equal(state.score, 0);
  assert.equal(state.placed, 1);
});

test('Bombe: auf einer Kante sprengt sie nur dort und sinkt so tief wie möglich', () => {
  // Der Balken liegt nur links auf; nach dem Sprengen fällt er bis auf den nächsten Block
  const edge = play(setup('bar', 'bomb', ['#.......', '........', '..#.....']), ...left, 'drop').state;
  assert.deepEqual(boardText(edge.board, 3), ['........', '####....', '..#.....']);
  // Am Boden gibt es nichts zu sprengen
  const floor = play(setup('bar', 'bomb', ['........']), ...left, 'drop');
  assert.equal(find(floor.events, 'blasted'), undefined);
  assert.deepEqual(boardText(floor.state.board, 1), ['####....']);
});

test('Bombe: öffnet verdeckte Lücken und kann nach dem Sinken Reihen schließen', () => {
  const { state, events } = play(setup('bar', 'bomb', ['####....', '....####']), ...left, 'drop');
  assert.deepEqual(events.map((e) => e.type).slice(-5), ['landed', 'blasted', 'fell', 'cleared', 'spawned']);
  assert.equal(state.score, 40);
  assert.ok(state.board.flat().every((b) => !b));
});

test('Sand: jeder Block fällt einzeln senkrecht in Lücken und kann so Reihen schließen', () => {
  const s = setup('bar', 'sand', ['#...####', '#.######']);
  const { state, events } = play(s, ...left, 'drop');
  assert.deepEqual(find(events, 'fell').moves.length, 3);
  // Spalte 1 fällt zwei tief und schließt die unterste Reihe
  assert.deepEqual(find(events, 'cleared').rows, [15]);
  assert.deepEqual(boardText(state.board, 2), ['#.......', '#.######']);
});

test('Spiegel über Sand und Bombe löst sofort aus', () => {
  const sand = play(setup('bar', 'mirror', ['aa......', '........'], { legend: { a: { ability: 'sand' } } }), ...left, 'drop');
  assert.deepEqual(boardText(sand.state.board, 3), ['##......', '##......', '..##....']);
  const bomb = play(setup('bar', 'mirror', ['aa......'], { legend: { a: { ability: 'bomb' } } }), ...left, 'drop');
  assert.equal(find(bomb.events, 'blasted').blocks.length, 2);
});

test('Schattenstein zeigt Sand und Spiegel richtig an', () => {
  for (const ability of ['sand', 'mirror', 'bomb']) {
    const s = play(setup('bar', ability, ['aa......', '........'], { legend: { a: { ability: 'sand' } } }), ...left).state;
    const preview = landingPreview(s);
    const after = play(s, 'drop').state;
    assert.equal(preview.piece.ability, ability === 'bomb' ? 'bomb' : 'sand');
    assert.equal(preview.blasted.length, ability === 'bomb' ? 2 : 0);
    for (const [x, y] of preview.cells) assert.equal(after.board[y][x].stone, 1);
  }
});

test('Grüne Welle: ×2 ab der zweiten Räumung in Folge', () => {
  const at = (combo) => score(setup('bar', null, ['....####'], { modules: ['greenWave'], combo }), ...left);
  assert.equal(at(0), 40);
  assert.equal(at(1), 40 * 2 * 2);
});

test('Türmer: +60 Punkte ab 10 Reihen, gemessen vor dem Räumen', () => {
  const stack = (n) => ['....####', ...Array(n - 1).fill('#.######')];
  const at = (n) => score(setup('bar', null, stack(n), { modules: ['tower'] }), ...left);
  assert.equal(at(9), 40);
  assert.equal(at(10), 100);
});

test('Schlankes Deck: +15 Punkte je Stein unter 14', () => {
  const at = (n) => score(setup('bar', null, ['....####'], {
    modules: ['slimDeck'], deck: createStarterDeck().slice(0, n),
  }), ...left);
  assert.equal(at(14), 40);
  assert.equal(at(10), 100);
  assert.equal(at(16), 40);
});

test('Recycler: gesprengte Punkte gehen einmal in die nächste Räumung, Kristall zählt 35', () => {
  const legend = { a: { ability: 'crystal' } };
  const s = setup('bar', 'bomb', ['a###....', '#.......'], { legend, modules: ['recycler'] });
  let { state } = play(s, ...left, 'drop');
  assert.equal(state.charge, 3 * (35 + 3 * 5));
  state = { ...state, board: board(['##..####', '##..####']) };
  state = play(state, 'left', 'drop').state;
  assert.equal(state.score, (80 + 150) * 2);
  assert.equal(state.charge, 0);
  // Räumt die Bombe nach dem Sinken selbst, zählt es sofort
  const same = play(setup('bar', 'bomb', ['####....', '....####'], { modules: ['recycler'] }), ...left, 'drop').state;
  assert.deepEqual([same.score, same.charge], [40 + 60, 0]);
});

test('Nachbeben: Räumung durch Sand zählt als drei Combo-Schritte', () => {
  const at = (ability) => play(setup('bar', ability, ['....####'], { modules: ['aftershock'] }), ...left, 'drop').state;
  assert.deepEqual([at('sand').combo, at('sand').score], [3, 120]);
  assert.deepEqual([at(null).combo, at(null).score], [1, 40]);
});

test('Module wirken von links nach rechts', () => {
  const at = (modules) => score(setup('bar', null, ['....####'], {
    modules, combo: 1,
  }), ...left);
  assert.equal(at(['amplifier', 'greenWave']), 40 * (2 + 2) * 2);
  assert.equal(at(['greenWave', 'amplifier']), 40 * (2 * 2 + 2));
});

test('Ungültige Module werden abgelehnt', () => {
  assert.throws(() => createRound({ seed: 1, modules: ['gibtsnicht'] }));
  assert.throws(() => createRound({ seed: 1, modules: Array(6).fill('seal') }));
});

test('Fertige Decks und bunte Zufallsdecks laufen immer gültig durch', () => {
  const abilities = [null, ...Object.keys(ABILITIES)];
  const setups = Object.keys(PRESETS).map(presetSetup);
  setups.push({
    deck: createStarterDeck().map((p, i) => ({ ...p, ability: abilities[i % abilities.length] })),
    modules: ['greenWave', 'tower', 'recycler', 'aftershock', 'slimDeck'],
  });
  const commands = ['left', 'right', 'rotateCw', 'lower', 'hold', 'drop'];
  const seen = new Set();
  for (let seed = 0; seed < 150; seed++) {
    for (const [n, config] of setups.entries()) {
      let { state } = createRound({ seed, target: 1e9, ...config });
      let r = seed * 7 + n;
      for (let i = 0; state.status === 'playing'; i++) {
        assert.ok(i < 5000);
        r = (Math.imul(r, 1103515245) + 12345) >>> 0;
        const out = dispatch(state, commands[(r >>> 16) % commands.length]);
        state = out.state;
        for (const e of out.events) seen.add(e.type);
        assert.ok(state.board.every((row) => !row.every(Boolean)) && state.board.length === 16);
        assert.ok(Number.isInteger(state.score));
      }
      assert.deepEqual(JSON.parse(JSON.stringify(state)), state);
    }
  }
  for (const type of ['copied', 'fell', 'cleared', 'blasted']) assert.ok(seen.has(type), type);
  assert.equal(presetSetup('starter').deck.length, BASE_SHAPES.length * 2);
});

test('Glückspfennig: 1 Münze je Stein und Räumung', () => {
  const { state, events } = play(setup('bar', 'penny', ['....aabb'], {
    legend: { a: { ability: 'penny' }, b: { ability: 'penny' } },
  }), ...left, 'drop');
  assert.equal(state.bonusCoins, 3);
  assert.equal(find(events, 'cleared').coins, 3);
  assert.equal(state.score, 40);
});

test('Akku: +10 Punkte je Stein, der nach ihm abgelegt wurde', () => {
  const s = setup('bar', null, ['....a###'], { legend: { a: { ability: 'battery', stone: 2 } }, placed: 9 });
  assert.equal(score(s, ...left), 40 + 80); // Stein 2, geräumt mit Stein 10
  assert.equal(score(setup('bar', 'battery', ['....####']), ...left), 40);
});

test('Nachschub: +1 Stein, erst wenn alle Blöcke geräumt sind, höchstens 5 je Runde', () => {
  const legend = { a: { ability: 'refill' } };
  const after = (lines, extra = {}) => play(setup('bar', null, lines, { legend, ...extra }), ...left, 'drop').state;
  assert.equal(stonesLeft(after(['....aaaa'])), 24);
  assert.equal(stonesLeft(after(['....a...', '....aaaa'])), 23);
  assert.equal(after(['....aaaa'], { extra: 5 }).extra, 5);
  // rettet den letzten Stein
  assert.equal(after(['....aaaa'], { placed: 23 }).status, 'playing');
  assert.equal(after(['....####'], { placed: 23 }).status, 'lost');
});

test('Jackpot: ×2 ab 4 Reihen', () => {
  const at = (n) => score(setup('bar', null, Array(n).fill('#######.'), { modules: ['jackpot'] }), 'rotateCw', ...right);
  assert.deepEqual([at(3), at(4)], [360, 1280]);
});

test('Schlussspurt: +80 Punkte bei den letzten 6 Steinen', () => {
  const at = (placed) => score(setup('bar', null, ['....####'], { modules: ['finalSprint'], placed }), ...left);
  assert.deepEqual([at(17), at(18), at(23)], [40, 120, 120]); // Stein 18, 19 und 24
});

test('Einfarbig: +60 Punkte ab 6 Blöcken einer Farbe in einer Reihe', () => {
  const pink = { a: { color: 'pink' } };
  const at = (line) => score(setup('bar', null, [line], { legend: pink, modules: ['mono'] }), ...left);
  assert.deepEqual([at('....a###'), at('....aa##')], [40, 100]);
});

test('Sparschwein: +1 Multi je 5 Münzen, höchstens +5', () => {
  const at = (purse) => score(setup('bar', null, ['....####'], { modules: ['piggy'], purse }), ...left);
  assert.deepEqual([at(4), at(5), at(14), at(99)], [40, 80, 120, 240]);
});

test('Kurzschluss: nach je 6 Steinen fällt das nächste Modul aus', () => {
  const s = (placed, modules = ['finalSprint', 'piggy']) => {
    const state = setup('bar', null, ['....####'], { modules, placed, purse: 5 });
    return { ...state, config: { ...state.config, fuseEvery: 6, stones: 6 + placed } };
  };
  assert.deepEqual([0, 5, 6, 12, 18].map((n) => fuseInfo(s(n))), [
    { off: null, next: 0, left: 6 }, { off: null, next: 0, left: 1 },
    { off: 0, next: 1, left: 6 }, { off: 1, next: 0, left: 6 }, { off: 0, next: 1, left: 6 },
  ]);
  assert.deepEqual([0, 6, 12].map((n) => score(s(n), ...left)), [240, 80, 120]);
  assert.equal(fuseInfo(s(6, [])), null);
  assert.equal(fuseInfo(roundWith(['bar'])), null);
});

const colored = (...colors) => Object.fromEntries(colors.map((color, i) => ['abcdefg'[i], { color }]));
const deckOf = (...shapes) => shapes.map((shape) => ({ shape, color: 'steel' }));

test('Zwilling: +40 Punkte je anderem Stein gleicher Form in der Räumung', () => {
  const legend = { a: { shape: 'bar' }, b: { shape: 'bar' }, c: { shape: 'fork' } };
  assert.equal(score(setup('bar', 'twin', ['....aabb'], { legend }), ...left), 120);
  assert.equal(score(setup('bar', 'twin', ['....aacc'], { legend }), ...left), 80);
  assert.equal(score(setup('bar', 'twin', ['....cccc'], { legend }), ...left), 40);
});

test('Kontrast: +15 Punkte je verschiedener Farbe', () => {
  assert.equal(score(setup('bar', 'contrast', ['....aabb'], { legend: colored('red', 'green') }), ...left), 40 + 45);
  assert.equal(score(setup('bar', 'contrast', ['....aaaa'], { legend: colored('pink') }), ...left), 40 + 15);
});

test('Sortenrein: ab dem dritten Stein der häufigsten Form, höchstens +5', () => {
  const run = (n) => score(setup('bar', null, ['....####'], { modules: ['sorted'], deck: deckOf(...Array(n).fill('bar'), 'fork') }), ...left);
  assert.deepEqual([2, 3, 4, 7, 9].map(run), [40, 80, 120, 240, 240]);
});

test('Stammfarbe: Blöcke der häufigsten Deckfarbe, bei Gleichstand die bessere', () => {
  const run = (...colors) => score(setup('bar', null, ['....aaab'], {
    modules: ['homeColor'], legend: colored('green', 'red'), deck: colors.map((color) => ({ shape: 'bar', color })),
  }), ...left);
  assert.equal(run('green', 'green', 'red'), 40 + 30);
  assert.equal(run('green', 'red'), 40 + 30);
  assert.equal(run('red', 'red', 'green'), 40 + 10);
  assert.equal(run('violet'), 40);
});

test('Regenbogen: +40 Punkte ab 5 Farben', () => {
  const run = (...colors) => score(setup('bar', null, ['....abcd'], { modules: ['rainbow'], legend: colored(...colors) }), ...left);
  assert.equal(run('green', 'red', 'cyan', 'violet'), 80);
  assert.equal(run('green', 'red', 'cyan', 'cyan'), 40);
});
