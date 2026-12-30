import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buyOffer, createRun, moveModule, openShop, playRun, reroll, sellModule, startRound, takeLoot,
} from '../src/core/run.js';
import { appendLine, logText, lootTaken, roundLine, shopChange } from '../src/ui/log.js';

const started = startRound(createRun({ seed: 1 }));
const won = playRun({ ...started, current: { ...started.current, score: 500, placed: 11 } }, 'drop').run;
const base = openShop(won);
const shop = {
  ...base,
  coins: 50,
  shop: {
    ...base.shop,
    offers: [
      { kind: 'module', id: 'tower', price: 7, sold: false },
      { kind: 'stone', shape: 'fork', color: 'green', ability: 'ember', price: 5, sold: false },
      { kind: 'remove', price: 3, sold: false },
      { kind: 'color', color: 'red', price: 2, sold: false },
      { kind: 'ability', ability: 'curse', price: 7, sold: false },
      { kind: 'copy', price: 6, sold: false },
    ],
  },
};

test('Protokoll: eine Zeile je Runde', () => {
  assert.equal(roundLine(won), '1-1: won 500/500, stones 12, combo 0, coins 8');
  const lost = playRun({ ...started, current: { ...started.current, placed: 23 } }, 'drop').run;
  assert.match(roundLine(lost), /^1-1: lost\(stones\) 0\/500/);
});

test('Protokoll: jeder Kauf wird erkannt, Auswahl und Umsortieren nicht', () => {
  const line = (act, from = shop) => shopChange(from, act(from));
  assert.equal(line((r) => buyOffer(r, 0)), 'module tower -7');
  assert.equal(line((r) => buyOffer(r, 1)), 'stone fork/ember/green -5');
  assert.equal(line((r) => buyOffer(r, 2, 0)), 'remove bar/pink -3');
  assert.equal(line((r) => buyOffer(r, 5, 0)), 'copy bar/pink -6');
  assert.equal(line(reroll), 'reroll -1');
  const owned = { ...shop, modules: ['seal', 'tower'] };
  assert.equal(line((r) => sellModule(r, 0), owned), 'sell seal +3');
  assert.equal(line((r) => moveModule(r, 0, 1), owned), null);
  assert.equal(line((r) => buyOffer(r, 3, 0)), 'color bar/pink > bar/red -2');
  assert.equal(line((r) => buyOffer(r, 4, 0)), 'ability bar/pink > bar/curse/pink -7');
});

test('Protokoll: Runs bleiben getrennt, höchstens 30', () => {
  let runs = appendLine([], 1, 'a');
  runs = appendLine(runs, 1, 'b', 'lost');
  runs = appendLine(runs, 1, 'c'); // gleicher Startwert, neuer Run
  assert.equal(logText(runs), 'run 1 lost\n  a\n  b\nrun 1 open\n  c');
  for (let i = 2; i < 50; i++) runs = appendLine(runs, i, 'x', 'won');
  assert.equal(runs.length, 30);
});

test('Protokoll: die gewählte Beute', () => {
  const loot = { module: 'tower', stone: { shape: 'longBar', color: 'pink', ability: 'crystal' } };
  const line = (choice) => lootTaken({ ...won, loot }, takeLoot({ ...won, loot }, choice));
  assert.deepEqual(['coins', 'module', 'stone'].map(line), ['coins +6', 'module tower', 'stone longBar/crystal/pink']);
});
