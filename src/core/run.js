import { bossLevel, BOSSES, LATE_BOSS } from './bosses.js';
import { createStarterDeck } from './deck.js';
import { createRound, curseDebt, dispatch, stonesLeft } from './game.js';
import { acting, hasRoom, isHelper, MODULES, slotsOf, slotted } from './effects.js';
import { createPiece } from './pieces.js';
import { deriveSeed, shuffle } from './rng.js';
import { blockedReason, createLoot, createOffers, needsPiece, priceOf, PRICES } from './shop.js';

// Ein Run ist wie eine Runde reines JSON und wird nie verändert, nur ersetzt.
// Alle Zufallswerte leiten sich aus seed, Etappe und Runde ab. Neu würfeln im Shop
// ändert deshalb nicht die Steinfolge der nächsten Runde.

export const RUN_VERSION = 13;

/** Punkteziele je Etappe; die letzte Runde jeder Etappe ist ein Boss. */
export const STAGES = [[500, 700, 800], [1000, 1200, 1500], [1800, 2200, 2700]];
export const MODES = {
  short: STAGES,
  // drei Runden vor jedem Boss
  full: [
    [500, 600, 700, 800], [1000, 1100, 1300, 1500], [1800, 2100, 2400, 2700], [2800, 2900, 3000, 3100],
    [3200, 3300, 3400, 3600], [3700, 3900, 4000, 4200], [4300, 4500, 4700, 4900], [5200, 5500, 5900, 6400],
  ],
};
export const NIGHT_FACTOR = 1.25; // höherer Schwierigkeitsgrad „Nachtschicht“

/** Etappen dieses Runs mit ihren Zielen. */
export const stagesOf = ({ mode, night }) => (night
  ? MODES[mode].map((targets) => targets.map((n) => Math.round(n * NIGHT_FACTOR)))
  : MODES[mode]);

/** Endlos: So viel höher sind die Ziele je Etappe nach der letzten. */
export const ENDLESS_GROWTH = 1.2;

/** Ziele der aktuellen Etappe, im Endlosmodus über die letzte hinaus. */
export function targetsOf(run) {
  const stages = stagesOf(run);
  const extra = run.stage - stages.length + 1;
  return extra > 0 ? stages.at(-1).map((n) => Math.round((n * ENDLESS_GROWTH ** extra) / 50) * 50) : stages[run.stage];
}

/** Endlos: irgendein Boss, nur nie derselbe zweimal hintereinander. */
const nextBoss = ({ seed, bosses }) =>
  shuffle(Object.keys(BOSSES).filter((id) => id !== bosses.at(-1)), deriveSeed(seed, 'endless', bosses.length)).items[0];

/** Jeder Boss höchstens einmal je Run. Kurzer Run: drei von sieben. Voller Run: alle acht. */
function pickBosses(mode, seed) {
  const ids = Object.keys(BOSSES);
  if (mode === 'short') return shuffle(ids.filter((id) => id !== LATE_BOSS), deriveSeed(seed, 'bosses')).items.slice(0, STAGES.length);
  for (let i = 0; ; i++) {
    const { items } = shuffle(ids, deriveSeed(seed, 'bosses', i));
    if (!items.slice(0, 2).includes(LATE_BOSS)) return items;
  }
}

export const REWARDS = { round: 4, boss: 6, stonesPerCoin: 3, loot: 6 };
export const LOOT = ['coins', 'module', 'stone'];

/**
 * phase: 'map' (vor der Runde) → 'round' → 'reward' → 'shop' → 'map' …
 *        am Ende 'won' oder 'lost'; nach 'won' geht es mit goEndless() auf Wunsch weiter
 * mode: 'short' | 'full', night: höhere Ziele, pool: Angebot des Shops (null = alles)
 */
export function createRun({ seed, mode = 'short', night = false, pool = null }) {
  return {
    version: RUN_VERSION,
    seed: seed >>> 0,
    mode,
    night,
    endless: false,
    pool,
    phase: 'map',
    stage: 0,
    round: 0,
    coins: 0,
    deck: createStarterDeck(),
    nextId: createStarterDeck().length + 1,
    modules: [],
    bosses: pickBosses(mode, seed),
    current: null, // Zustand der laufenden Runde
    reward: null, // { win, stones, pennies, curses, interest }
    loot: null, // { module, stone, taken? }, nach einem Boss, bis die Wahl fertig ist
    shop: null,
    bestCombo: 0,
    roundsWon: 0,
  };
}

/** Ziel und Boss einer Runde der aktuellen Etappe; level: Stufe des Bosses, 1 bis 3. */
export function roundInfo(run, round = run.round) {
  const targets = targetsOf(run);
  return {
    target: targets[round],
    boss: round === targets.length - 1 ? run.bosses[run.stage] : null,
    level: run.endless ? 3 : bossLevel(run.stage, stagesOf(run).length),
  };
}

export function startRound(run) {
  if (run.phase !== 'map') return run;
  const { state } = createRound({
    seed: deriveSeed(run.seed, 'round', run.stage, run.round),
    deck: run.deck,
    modules: slotted(run.modules), // Helfer wirken nur im Shop
    slots: slotsOf(run.modules),
    coins: run.coins,
    ...roundInfo(run),
  });
  return { ...run, phase: 'round', current: state };
}

/** Zinsen am Rundenende auf die Münzen, mit denen man in die Runde ging. */
export const interestOf = ({ modules, coins }) => acting(modules).reduce((sum, { as }) => {
  const { interest } = MODULES[as];
  return sum + (interest ? Math.min(interest.max, Math.floor(coins / interest.per)) : 0);
}, 0);

/** Münzen für übrige Steine. */
export const stoneCoins = (modules, left) =>
  Math.floor(left / Math.min(REWARDS.stonesPerCoin, ...modules.map((id) => MODULES[id].stonesPerCoin ?? Infinity)));

/** Befehl an die laufende Runde. Gibt wie dispatch() auch die Ereignisse zurück. */
export function playRun(run, command) {
  if (run.phase !== 'round') return { run, events: [] };
  const { state: current, events } = dispatch(run.current, command);
  const next = { ...run, current, bestCombo: Math.max(run.bestCombo, current.bestCombo) };
  if (current.status === 'lost') return { run: { ...next, phase: 'lost' }, events };
  if (current.status !== 'won') return { run: next, events };

  const { boss } = roundInfo(run);
  const reward = {
    win: boss ? REWARDS.boss : REWARDS.round,
    stones: stoneCoins(run.modules, stonesLeft(current)),
    pennies: current.bonusCoins,
    curses: curseDebt(current).coins,
    interest: interestOf(run),
  };
  const last = boss && !run.endless && run.stage === stagesOf(run).length - 1;
  return {
    run: {
      ...next,
      phase: last ? 'won' : 'reward',
      reward,
      loot: boss && !last ? lootFor(run) : null,
      roundsWon: run.roundsWon + 1,
      coins: Math.max(0, run.coins + reward.win + reward.stones + reward.pennies + reward.interest - reward.curses),
    },
    events,
  };
}

/** Nach dem letzten Boss weiterspielen: Es folgen seine Beute, der Shop und Etappen ohne Ende. */
export const goEndless = (run) => (run.phase === 'won' ? { ...run, endless: true, phase: 'reward', loot: lootFor(run) } : run);

/** Beute für den Boss der aktuellen Etappe. */
export const lootFor = (run) => createLoot(deriveSeed(run.seed, 'loot', run.stage), run.modules, run.pool, run.deck);

/** Warum eine Karte der Beute nicht geht: 'taken' | 'none' | 'slots', sonst null. */
export function lootBlocked(run, choice) {
  if (run.loot.taken?.includes(choice)) return 'taken';
  if (choice !== 'module') return null;
  if (!run.loot.module) return 'none';
  return hasRoom(run.modules, run.loot.module) ? null : 'slots';
}

/** Wie viele Karten der Beute man noch nehmen darf. */
export const lootLeft = ({ loot, modules }) => 1 + modules.reduce((sum, id) => sum + (MODULES[id].extraLoot ?? 0), 0) - (loot.taken?.length ?? 0);

/** Nimmt eine Karte der Beute ('coins' | 'module' | 'stone') und öffnet nach der letzten den Shop. */
export function takeLoot(run, choice) {
  if (run.phase !== 'reward' || !run.loot || !LOOT.includes(choice) || lootBlocked(run, choice)) return run;
  const { module, stone } = run.loot;
  const next = { ...run, loot: null };
  if (choice === 'coins') next.coins += REWARDS.loot;
  if (choice === 'module') next.modules = [...run.modules, module];
  if (choice === 'stone') {
    next.deck = [...run.deck, createPiece(`s${run.nextId}`, stone.shape, stone)];
    next.nextId += 1;
  }
  // Ein Beutesack aus dieser Beute gilt erst ab der nächsten
  if (lootLeft(run) > 1) return { ...next, loot: { ...run.loot, taken: [...(run.loot.taken ?? []), choice] } };
  return openShop(next);
}

export const offersFor = (run, rerolls) =>
  createOffers(deriveSeed(run.seed, 'shop', run.stage, run.round, rerolls), run.modules, run.pool, run.deck);

/** Nach einem Boss erst nach der Wahl der Beute, siehe takeLoot(). */
export function openShop(run) {
  if (run.phase !== 'reward' || run.loot) return run;
  return { ...run, phase: 'shop', shop: { rerolls: 0, bought: 0, offers: offersFor(run, 0) } };
}

/** Weiter zur nächsten Runde, nach dem Boss zur nächsten Etappe. */
export function leaveShop(run) {
  if (run.phase !== 'shop') return run;
  const endOfStage = run.round === targetsOf(run).length - 1;
  return {
    ...run,
    bosses: endOfStage && !run.bosses[run.stage + 1] ? [...run.bosses, nextBoss(run)] : run.bosses,
    phase: 'map',
    shop: null,
    reward: null,
    current: null,
    stage: run.stage + (endOfStage ? 1 : 0),
    round: endOfStage ? 0 : run.round + 1,
  };
}

export const rerollPrice = (run) => (run.shop.rerolls === 0 && run.modules.some((id) => MODULES[id].freeReroll)
  ? 0 : PRICES.reroll + run.shop.rerolls);

export function reroll(run) {
  if (run.phase !== 'shop' || run.coins < rerollPrice(run)) return run;
  const rerolls = run.shop.rerolls + 1;
  return { ...run, coins: run.coins - rerollPrice(run), shop: { ...run.shop, rerolls, offers: offersFor(run, rerolls) } };
}

/** Kauft die Karte `index`; target ist der Platz im Deck, wenn sie einen Stein verändert oder kopiert. */
export function buyOffer(run, index, target = null) {
  const item = run.shop?.offers[index];
  if (!item) return run;
  const piece = needsPiece(item) ? run.deck[target] : null;
  if (piece === undefined || blockedReason(run, item, piece)) return run;
  const { kind } = item;
  const next = {
    ...run,
    coins: run.coins - priceOf(run, item),
    shop: { ...run.shop, bought: (run.shop.bought ?? 0) + 1, offers: run.shop.offers.map((o, i) => (i === index ? { ...o, sold: true } : o)) },
  };
  if (kind === 'module') next.modules = [...run.modules, item.id];
  else if (kind === 'stone') {
    next.deck = [...run.deck, createPiece(`s${run.nextId}`, item.shape, item)];
    next.nextId += 1;
  } else if (kind === 'copy') {
    next.deck = [...run.deck, { ...piece, id: `s${run.nextId}` }];
    next.nextId += 1;
  } else if (kind === 'remove') next.deck = run.deck.filter((_, i) => i !== target);
  else next.deck = run.deck.map((p, i) => (i === target ? { ...p, [kind]: item[kind] } : p));
  return next;
}

/** Eine Erweiterung lässt sich nur verkaufen, wenn die übrigen Plätze reichen. */
export function canSell(run, index) {
  const rest = run.modules.filter((_, i) => i !== index);
  return slotted(rest).length <= slotsOf(rest);
}

export function sellModule(run, index) {
  if (run.phase !== 'shop' || !run.modules[index] || !canSell(run, index)) return run;
  return { ...run, coins: run.coins + PRICES.sell, modules: run.modules.filter((_, i) => i !== index) };
}

/** Tauscht ein Modul mit dem nächsten, das ebenfalls wertet; dir ist -1 oder 1. Bei Helfern zählt die Reihenfolge nicht. */
export function moveModule(run, index, dir) {
  let other = index + dir;
  while (run.modules[other] && isHelper(run.modules[other])) other += dir;
  if (run.phase !== 'shop' || !run.modules[index] || isHelper(run.modules[index]) || !run.modules[other]) return run;
  const modules = [...run.modules];
  [modules[index], modules[other]] = [modules[other], modules[index]];
  return { ...run, modules };
}
