// Spielverhalten des Messbots: ein Zug Vorausschau, gezielter Einkauf je Spielstil.
import { MODULES, slotsOf, slotted } from '../src/core/effects.js';
import { curseDebt, dispatch, stonesLeft } from '../src/core/game.js';
import {
  LOOT, buyOffer, createRun, interestOf, leaveShop, lootBlocked, lootFor, REWARDS, reroll, rerollPrice, roundInfo,
  stagesOf, stoneCoins, startRound, takeLoot, openShop,
} from '../src/core/run.js';

const SAFE_HEIGHT = 8; // höher zu stapeln lohnt sich für den Bot nicht einmal mit Türmer

/** Bewertet ein Feld: wenig Löcher, glatte Oberfläche, linke Randspalte frei für mehrere Reihen. */
function boardValue(board) {
  const width = board[0].length;
  const rows = board.length;
  let value = 0;
  let last = null;
  for (let x = 0; x < width; x++) {
    let top = -1;
    for (let y = 0; y < rows; y++) {
      if (board[y][x]) {
        if (top < 0) top = y;
      } else if (top >= 0) value -= 9;
    }
    const height = top < 0 ? 0 : rows - top;
    value -= Math.max(0, height - SAFE_HEIGHT) ** 2 * 1.5;
    if (x === 0) value -= height * 3;
    else {
      if (last !== null) value -= Math.abs(height - last) * 1.2;
      last = height;
    }
  }
  for (const row of board) {
    if (!row[0] && row.every((block, x) => x === 0 || block)) value += 5;
  }
  return value;
}

/** Alle Felder, die der aktive oder der gehaltene Stein erreichen kann. */
function options(state) {
  const seen = new Set();
  const out = [];
  for (const start of [state, dispatch(state, 'hold').state]) {
    let turned = start;
    for (let turn = 0; turn < 4; turn++) {
      for (const dir of ['left', 'right']) {
        let moved = turned;
        for (;;) {
          const { x, piece } = moved.active;
          const key = `${piece.id}/${turn}/${x}`;
          if (!seen.has(key)) {
            seen.add(key);
            out.push(dispatch(moved, 'drop').state);
          }
          const next = dispatch(moved, dir).state;
          if (next.active.x === x) break;
          moved = next;
        }
      }
      turned = dispatch(turned, 'rotateCw').state;
    }
  }
  return out;
}

function chooseDrop(state) {
  // Punkte zählen im Verhältnis zum Ziel, sonst räumt er spät im Run zu gierig
  const weight = 0.09 * Math.min(1, 1500 / state.config.target);
  const gain = (after, before) => (after.score - before.score) * weight
    + (after.status === 'won' ? 1e6 : after.status === 'lost' ? -1e5 : 0);
  const value = (s) => boardValue(s.board);
  const top = options(state)
    .map((after) => ({ after, value: value(after) + gain(after, state) }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 6);
  let best = null;
  for (const { after } of top) {
    const later = after.status === 'playing'
      ? Math.max(...options(after).map((s) => value(s) + gain(s, after)))
      : value(after);
    const total = gain(after, state) + later;
    if (!best || total > best.total) best = { total, after };
  }
  return best.after;
}

export function playRound(state) {
  while (state.status === 'playing') state = chooseDrop(state);
  return state;
}

/** Was ein Stil kauft, das Wichtigste zuerst. slim: Steine entfernen statt kaufen, reserve: Münzen, die er behält. shapes: Formen, die er auch ohne Fähigkeit nimmt. paint: färbt in die häufigste Farbe um. */
export const STYLES = {
  'ohne Einkauf': null,
  Sand: { modules: ['aftershock', 'desertWind', 'dune', 'quicksand', 'sandcastle'], trader: 'sandTrader', abilities: ['sand', 'crystal', 'ember'] },
  Bombe: { modules: ['chain', 'doubleCharge', 'recycler', 'crater', 'blaster'], trader: 'bombTrader', abilities: ['bomb', 'crystal', 'ember'] },
  Fluch: { modules: ['coven', 'revenant', 'ritual', 'offering', 'seal'], trader: 'curseTrader', abilities: ['curse', 'crystal', 'ember'] },
  'Große Räumung': { modules: ['jackpot', 'heavyLoad', 'doubleLayer', 'bulk', 'foreman'], trader: 'bigTrader', abilities: ['impact', 'crystal', 'ember'] },
  Combo: { modules: ['greenWave', 'breather', 'metronome', 'echo', 'runUp'], trader: 'comboTrader', abilities: ['spark', 'crystal', 'ember'] },
  Leergeräumt: { modules: ['spotless', 'goodEye', 'openLane', 'nearly', 'broom'], trader: 'cleanTrader', abilities: ['wax', 'crystal', 'ember'] },
  Geduld: { modules: ['floodgate', 'reservoir', 'boiler', 'longBreath', 'backlog'], trader: 'patienceTrader', abilities: ['spring', 'crystal', 'ember'] },
  Gold: { modules: ['piggy', 'savings', 'dividend', 'interest', 'mint'], trader: 'goldTrader', abilities: ['penny', 'crystal', 'ember'], reserve: 8 },
  Form: { modules: ['sorted', 'homeShape', 'lineup', 'series', 'mould'], trader: 'shapeTrader', abilities: ['twin', 'crystal', 'ember'], shapes: ['bar'] },
  Farbe: { modules: ['dyed', 'twoTone', 'homeColor', 'colorField', 'mono'], trader: 'colorTrader', abilities: ['resonance', 'crystal', 'ember'], paint: true },
  Allgemein: { modules: ['amplifier', 'cornerstone', 'talent', 'mirrorHall'], abilities: ['crystal', 'ember', 'lead', 'battery'] },
};

/** Nützen in jedem Deck. Die kauft jeder Stil, sobald er sein wichtigstes Modul hat oder genug Münzen übrig sind. */
/** Helfer kosten keinen Platz; sie lohnen sich früh im Run, mehr Plätze erst, wenn es eng wird. */
const HELPERS = ['guidepost', 'regular', 'freeRoll', 'moduleSupplier', 'showcase'];

const ALWAYS_GOOD = ['amplifier', 'cornerstone', 'finalSprint', 'talent', 'rainbow', 'polish'];

function shopping(run, style, bought) {
  for (let round = 0; round < 6; round++) {
    const before = run;
    const buy = (next, name) => {
      if (next !== run) bought[name] = (bought[name] ?? 0) + 1;
      run = next;
    };
    const each = (kind, act) => run.shop.offers.forEach((item, i) => item.kind === kind && act(item, i));
    for (const id of style.modules) each('module', (m, i) => m.id === id && buy(buyOffer(run, i), id));
    // Fehlt noch das wichtigste Modul, wird dafür gespart
    const spare = () => run.coins - (style.modules.some((id) => run.modules.includes(id)) ? style.reserve ?? 0 : roundInfo(run).boss ? 0 : 2);
    each('module', (m, i) => ALWAYS_GOOD.includes(m.id) && spare() >= m.price && buy(buyOffer(run, i), m.id));
    each('module', (m, i) => (([...HELPERS, style.trader].includes(m.id) && run.stage === 0)
      || (MODULES[m.id].slots && slotted(run.modules).length >= slotsOf(run.modules) - 1))
      && spare() >= m.price && buy(buyOffer(run, i), m.id));
    const plain = () => run.deck.findIndex((p) => !p.ability);
    for (const ability of style.abilities) {
      each('ability', (item, i) => item.ability === ability && plain() >= 0 && spare() >= item.price
        && buy(buyOffer(run, i, plain()), 'Fähigkeit geben'));
      if (!style.slim) each('stone', (s, i) => s.ability === ability && spare() >= s.price && buy(buyOffer(run, i), ability));
    }
    // kopiert wird ein Stein mit der wichtigsten Fähigkeit im Deck
    const best = () => run.deck.findIndex((p) => p.ability === style.abilities.find((id) => run.deck.some((q) => q.ability === id)));
    each('copy', (item, i) => !style.slim && run.deck.some((p) => style.abilities.includes(p.ability)) && spare() >= item.price
      && buy(buyOffer(run, i, best()), 'Kopieren'));
    if (style.shapes) each('stone', (s, i) => style.shapes.includes(s.shape) && !s.ability && spare() >= s.price && buy(buyOffer(run, i), s.shape));
    if (style.paint) {
      const count = (color) => run.deck.filter((p) => p.color === color).length;
      const most = Math.max(...run.deck.map((p) => count(p.color)));
      each('color', (item, i) => count(item.color) === most && spare() >= item.price
        && buy(buyOffer(run, i, run.deck.findIndex((p) => p.color !== item.color)), 'Umfärben'));
    }
    if (style.slim) each('remove', (item, i) => plain() >= 0 && spare() >= item.price && buy(buyOffer(run, i, plain()), 'Entfernen'));
    if (run.coins < rerollPrice(run) + 6 + (style.reserve ?? 0) || (run === before && round > 3)) break;
    buy(reroll(run), 'Würfeln');
  }
  return run;
}

/** Wählt die Beute: was zum Stil passt, sonst Gold. fixed erzwingt eine Karte, wenn sie geht. */
function chooseLoot(run, style, fixed) {
  if (run.loot.taken) return LOOT.find((choice) => !lootBlocked(run, choice));
  if (fixed) return lootBlocked(run, fixed) ? 'coins' : fixed;
  const { module, stone } = run.loot;
  if (style.modules.includes(module) && !lootBlocked(run, 'module')) return 'module';
  return !style.slim && stone.shape !== 'splinter' && style.abilities.slice(0, 2).includes(stone.ability) ? 'stone' : 'coins';
}

/**
 * Spielt alle Runden, auch nach einer Niederlage, damit jede Runde messbar ist.
 * endless: so viele Etappen spielt er nach einem Sieg höchstens weiter, bis er verliert.
 * gift: Modul, das er von Anfang an hat. alive: Der Run wäre bis hier ohne Niederlage gelaufen.
 */
export function playRun(seed, styleName, { loot = null, gift = null, endless = 0, ...options } = {}) {
  const style = STYLES[styleName];
  let run = createRun({ seed, ...options });
  if (gift) run = { ...run, modules: [gift] };
  let alive = true;
  const rounds = [];
  const bought = {};
  for (;;) {
    run = startRound(run);
    const end = playRound(run.current);
    const { boss } = roundInfo(run);
    const won = end.status === 'won';
    const left = won ? stoneCoins(run.modules, stonesLeft(end)) : 0;
    const coins = Math.max(-run.coins, (boss ? REWARDS.boss : REWARDS.round) + left + end.bonusCoins + interestOf(run) - curseDebt(end).coins);
    rounds.push({ won, alive, boss, score: end.score, coins, purse: run.coins + coins });
    alive &&= won;
    const beyond = run.stage - stagesOf(run).length + 1; // Etappen über den Run hinaus
    if (beyond >= 0 && boss && (!alive || beyond >= endless)) return { rounds, alive, bought };
    if (run.endless && !alive) return { rounds, alive, bought };
    if (beyond === 0 && boss) run = { ...run, endless: true };
    run = { ...run, phase: 'reward', coins: run.coins + coins };
    if (boss && style && loot !== 'none') {
      run = { ...run, loot: lootFor(run) };
      while (run.loot) {
        const choice = chooseLoot(run, style, loot);
        bought[`Beute ${choice}`] = (bought[`Beute ${choice}`] ?? 0) + 1;
        run = takeLoot(run, choice);
      }
    } else run = openShop(run);
    if (style) run = shopping(run, style, bought);
    run = leaveShop(run);
  }
}
