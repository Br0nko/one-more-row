// Messbot für die Balance. Aufruf:
//   node tools/bot.mjs runs [Anzahl] [erster Startwert]    ganze Runs je Spielstil
//   node tools/bot.mjs start  …   dasselbe mit dem Angebot eines neuen Spielers, ohne Freischaltungen
//   node tools/bot.mjs full   …   Voller Run mit acht Etappen, 20 brauchen etwa eine Minute
//   node tools/bot.mjs endless …   kurze Runs, nach einem Sieg endlos weiter, bis er verliert
//   node tools/bot.mjs loot   …   kurze Runs, in denen der Bot immer dieselbe Beute nimmt; 10 brauchen etwa eine Minute
//   node tools/bot.mjs gift   …   kurze Runs mit einem Modul als Startgeschenk, zeigt den Wert der Shop-Module; 20 brauchen etwa eine Minute
//   node tools/bot.mjs values [Anzahl] [erster Startwert]  Punkte je Fähigkeit, Modul, Form und Boss
//   node tools/bot.mjs shapes …                            nur die Punkte je Spezialform, 200 brauchen etwa eine halbe Minute
//   node tools/bot.mjs bosses …                            nur die Punkte gegen jeden Boss in jeder Stufe, 100 brauchen etwa eine halbe Minute
// runs und start brauchen mit 20 etwa eine Minute, values ebenso. Nach dem Anpassen mit frischen Startwerten prüfen.
// Die Zahlen taugen zum Vergleichen, nicht als Siegquote eines Menschen.
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { BOSSES } from '../src/core/bosses.js';
import { createStarterDeck } from '../src/core/deck.js';
import { ABILITIES, MODULES, slotted } from '../src/core/effects.js';
import { createRound } from '../src/core/game.js';
import { createPiece, SPECIAL_SHAPES } from '../src/core/pieces.js';
import { PRESETS, presetSetup } from '../src/core/presets.js';
import { stagesOf } from '../src/core/run.js';
import { poolFor } from '../src/core/unlocks.js';
import { playRound, playRun, STYLES } from './bot-player.mjs';

const RUNS = {
  runs: { mode: 'short' }, start: { mode: 'short', pool: poolFor([]) }, full: { mode: 'full' }, endless: { mode: 'short', endless: 20 },
};
const ENDLESS = 1e9; // Runde läuft über alle Steine, damit die Punkte vergleichbar sind

function deckWith(abilities, extra = []) {
  const deck = createStarterDeck().map((p, i) => ({ ...p, ability: abilities[i] ?? null }));
  return [...deck, ...extra.map(([shape, ability], i) => createPiece(`x${i}`, shape, { ability }))];
}
const four = (id) => Array(4).fill(id);

/** Aufbauten für `values`: name → Rundenwerte. Verglichen wird mit der ersten Zeile der Gruppe. */
function setups() {
  const groups = { 'Fähigkeit auf 4 von 14 Steinen': { keine: { deck: deckWith([]) } } };
  const abilities = Object.values(groups)[0];
  for (const id of Object.keys(ABILITIES)) abilities[id] = { deck: deckWith(four(id)) };

  const plain = groups['Modul im Startdeck'] = { keins: { deck: deckWith([]) } };
  for (const id of slotted(Object.keys(MODULES))) plain[id] = { deck: deckWith([]), modules: [id], coins: 10 };

  // jede Spielweise mit ihren drei Modulen in einem Deck, das dazu passt
  const painted = createStarterDeck().map((p, i) => (i < 7 ? { ...p, color: 'pink' } : p)); // 8 von 14 pink
  const bars = deckWith([], [['bar', null], ['bar', null], ['bar', null]]);
  const fitting = {
    big: deckWith(four('impact')), combo: deckWith(four('spark')), clean: deckWith(four('wax')), patience: deckWith(four('spring')),
    gold: deckWith(four('penny')), shape: bars, color: painted, sand: deckWith(four('sand')), bomb: deckWith(four('bomb')), curse: deckWith(four('curse')),
  };
  for (const [style, deck] of Object.entries(fitting)) {
    const rows = groups[`Spielweise im passenden Deck: ${style}`] = { ohne: { deck, coins: 10 } };
    for (const id of Object.keys(MODULES).filter((m) => MODULES[m].style === style)) rows[id] = { deck, modules: [id], coins: 10 };
  }
  groups['Schlankes Deck mit 10 Steinen'] = {
    ohne: { deck: deckWith(four('ember')).slice(0, 10) }, mit: { deck: deckWith(four('ember')).slice(0, 10), modules: ['slimDeck'] },
  };

  // Spiegel und Resonanz wirken nur mit passenden Nachbarn
  const red = (abilities) => deckWith(abilities).map((p) => ({ ...p, color: 'red' }));
  groups['Spiegel zu 4 Kristallen'] = { ohne: { deck: deckWith(four('crystal')) }, mit: { deck: deckWith([...four('crystal'), ...four('mirror')]) } };
  groups['Resonanz im einfarbigen Deck'] = { ohne: { deck: red([]) }, mit: { deck: red(four('resonance')) } };
  const decks = groups['Fertige Decks'] = {};
  for (const name of Object.keys(PRESETS)) decks[name] = presetSetup(name);

  const shapes = groups[SHAPE_GROUP] = { keine: { deck: deckWith([]) } };
  for (const s of SPECIAL_SHAPES) {
    shapes[s] = { deck: deckWith([], [[s, null], [s, null]]) }; // auch das Kreuz ohne Fähigkeit, damit nur die Form zählt
  }
  const bosses = groups[BOSS_GROUP] = {};
  const middle = { deck: deckWith([...four('ember'), 'crystal', 'crystal']), modules: ['greenWave'] };
  bosses.keiner = middle;
  middle.modules.push('finalSprint', 'jackpot');
  for (const boss of Object.keys(BOSSES)) for (const level of [1, 2, 3]) bosses[`${boss} ${level}`] = { ...middle, boss, level };
  return groups;
}

const BOSS_GROUP = 'Boss gegen ein mittleres Deck';
const SHAPE_GROUP = 'Zwei Spezialformen dazu';
const ONLY = { bosses: BOSS_GROUP, shapes: SHAPE_GROUP };
const LOOT_PLANS = { keine: 'none', Gold: 'coins', Modul: 'module', Stein: 'stone', passend: null };

const GIFTS = ['ohne', 'greenWave', 'regular', 'showcase', 'freeRoll', 'moduleSupplier', 'guidepost', 'extension'];
const GIFT_STYLES = ['Sand', 'Fluch', 'Große Räumung', 'Allgemein'];

function work({ kind, seed, style, group, name }) {
  if (kind === 'gift') return playRun(seed, style, { gift: name === 'ohne' ? null : name }).alive;
  if (kind === 'loot') return playRun(seed, style, { loot: LOOT_PLANS[name] }).alive;
  if (kind in RUNS) return playRun(seed, style, RUNS[kind]);
  return playRound(createRound({ seed, target: ENDLESS, ...setups()[group][name] }).state).score;
}

/** Verteilt Aufgaben auf mehrere Kerne und behält die Reihenfolge. */
function parallel(jobs) {
  const workers = Math.max(1, Math.min(8, os.availableParallelism() - 2, jobs.length));
  const results = Array(jobs.length);
  let next = 0;
  return Promise.all(Array.from({ length: workers }, () => new Promise((resolve, reject) => {
    const worker = new Worker(fileURLToPath(import.meta.url), { workerData: { jobs } });
    const feed = () => (next < jobs.length ? worker.postMessage(next++) : (worker.terminate(), resolve()));
    worker.on('message', ([index, result]) => {
      results[index] = result;
      feed();
    });
    worker.on('error', reject);
    feed();
  }))).then(() => results);
}

const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;
const percent = (list) => `${Math.round(mean(list.map(Number)) * 100)} %`;

async function measureRuns(count, first, kind) {
  const styles = Object.keys(STYLES);
  const jobs = styles.flatMap((style) => Array.from({ length: count }, (_, i) => ({ kind, style, seed: first + i })));
  const results = await parallel(jobs);
  const targets = stagesOf(RUNS[kind]).flat();
  const table = {};
  const bosses = {};
  styles.forEach((style, s) => {
    const runs = results.slice(s * count, (s + 1) * count);
    const row = { 'Run gewonnen': percent(runs.map((r) => r.alive)) };
    targets.forEach((target, i) => { row[`${i + 1}: ${target}`] = percent(runs.map((r) => r.rounds[i].won)); });
    row['Münzen vor Shop'] = mean(runs.flatMap((r) => r.rounds.slice(0, -1).map((x) => x.purse))).toFixed(1);
    table[style] = row;
    if (!STYLES[style]) return;
    for (const { rounds } of runs) {
      rounds.forEach((r, i) => {
        if (!r.boss) return;
        ((bosses[r.boss] ??= {})[`Etappe ${Math.floor(i / 3) + 1}`] ??= []).push(r.won);
      });
    }
  });
  console.log(`${count} Runs je Stil; die Spalten zeigen den Anteil gewonnener Runden`);
  if (RUNS[kind].endless) {
    const past = results.filter((r) => r.rounds.length > targets.length || r.alive).map((r) => Math.floor((r.rounds.filter((x) => x.won).length - targets.length) / 3)).sort((a, b) => a - b);
    console.log(`Endlos nach ${past.length} Siegen, geschaffte Etappen: ${past.join(' ')}`);
    return;
  }
  if (targets.length > 9) {
    for (const [style, row] of Object.entries(table)) console.log(style.padEnd(15), Object.values(row).map((v) => v.replace(' %', '')).join(' '));
  } else console.table(table);
  console.table(Object.fromEntries(Object.entries(bosses).sort().map(([b, stages]) => [
    b, Object.fromEntries(Object.entries(stages).sort().map(([k, v]) => [k, percent(v)])),
  ])));
}

async function measureLoot(count, first, kind) {
  const styles = kind === 'gift' ? GIFT_STYLES : Object.keys(STYLES).filter((style) => STYLES[style]);
  const jobs = (kind === 'gift' ? GIFTS : Object.keys(LOOT_PLANS)).flatMap((name) => styles.flatMap((style) =>
    Array.from({ length: count }, (_, i) => ({ kind, name, style, seed: first + i }))));
  const results = await parallel(jobs);
  const table = {};
  jobs.forEach(({ name, style }, i) => ((table[name] ??= {})[style] ??= []).push(results[i]));
  console.log(`Gewonnene kurze Runs, ${count} je Stil`);
  console.table(Object.fromEntries(Object.entries(table).map(([name, row]) => [
    name, { ...Object.fromEntries(Object.entries(row).map(([s, v]) => [s, percent(v)])), alle: percent(Object.values(row).flat()) },
  ])));
}

async function measureValues(count, first, mode) {
  const jobs = Object.entries(setups()).filter(([group]) => !(mode in ONLY) || group === ONLY[mode]).flatMap(([group, rows]) => Object.keys(rows).flatMap((name) =>
    Array.from({ length: count }, (_, i) => ({ kind: 'values', group, name, seed: first + i }))));
  const results = await parallel(jobs);
  const scores = {};
  jobs.forEach(({ group, name }, i) => ((scores[group] ??= {})[name] ??= []).push(results[i]));
  for (const [group, rows] of Object.entries(scores)) {
    const base = mean(Object.values(rows)[0]);
    console.log(`\n${group}`);
    for (const [name, list] of Object.entries(rows)) {
      const error = Math.sqrt(mean(list.map((x) => (x - mean(list)) ** 2)) / list.length);
      console.log(`  ${name.padEnd(16)} ${String(Math.round(mean(list))).padStart(6)} ± ${String(Math.round(error)).padEnd(4)} ×${(mean(list) / base).toFixed(2)}`);
    }
  }
}

if (isMainThread) {
  const [mode = 'runs', count = '50', first = '1'] = process.argv.slice(2);
  if (![...Object.keys(RUNS), 'loot', 'gift', 'values', 'shapes', 'bosses'].includes(mode) || !(Number(count) > 0) || !(Number(first) >= 0)) {
    console.error('Aufruf: node tools/bot.mjs runs|start|full|endless|loot|gift|values|shapes|bosses [Anzahl] [erster Startwert]');
    process.exit(1);
  }
  await (mode in RUNS ? measureRuns : ['loot', 'gift'].includes(mode) ? measureLoot : measureValues)(Number(count), Number(first), mode);
} else {
  parentPort.on('message', (index) => parentPort.postMessage([index, work(workerData.jobs[index])]));
}
