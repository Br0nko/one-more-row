import {
  clearRows, fits, fullRows, placeBlocks, removeBlocks, stackHeight,
} from './board.js';
import { BOSSES, startBoard } from './bosses.js';
import { DEFAULTS } from './config.js';
import { createStarterDeck, fillQueue } from './deck.js';
import { ABILITIES, acting, CURSE_COINS, MAX_EXTRA_STONES, MODULES, slotted } from './effects.js';
import { resolveLanding } from './landing.js';
import { shapeCells } from './pieces.js';
import { activeCells, rotate } from './rotation.js';
import { scoreClear } from './scoring.js';

// Der Zustand ist reines JSON und wird nie verändert: dispatch() gibt einen
// neuen Zustand und die Liste der Ereignisse zurück.

export function createRound({ seed, deck = createStarterDeck(), modules = [], boss = null, coins = 0, ...overrides }) {
  let config = { ...DEFAULTS, ...overrides };
  if (boss) config = { ...config, ...BOSSES[boss](config, seed >>> 0) };
  if (slotted(modules).length > config.slots || modules.some((id) => !MODULES[id])) throw new Error('Ungültige Module');
  const state = {
    config,
    boss,
    seed,
    rng: seed >>> 0,
    status: 'playing', // 'playing' | 'won' | 'lost'
    reason: null, // bei 'lost': 'stones' | 'blocked'
    board: startBoard(config, seed >>> 0),
    deck,
    pile: [],
    queue: [],
    active: null, // { piece, x, y, rot }
    held: null,
    holdUsed: false,
    holds: 0, // wie oft in dieser Runde gehalten wurde
    drawn: 0, // gezogene Steine, danach richtet sich der Rost
    placed: 0,
    extra: 0, // zusätzliche Steine durch Nachschub
    purse: coins, // Münzen zu Rundenbeginn (Sparschwein)
    bonusCoins: 0, // in dieser Runde verdient (Glückspfennig)
    score: 0,
    combo: 0, // Combo-Schritte in Folge
    charge: 0, // gesprengte Punkte für die nächste Räumung (Recycler)
    blasts: 0, // gesprengte Blöcke für die nächste Räumung (Kettenreaktion)
    waited: 0, // Steine seit der letzten Räumung (Geduld)
    rested: 0, // Steine ohne Räumung, die die Combo gerade übersteht (Atempause)
    drift: 0, // Reihen, die Sand seit der letzten Räumung fiel (Treibsand)
    wind: false, // der nächste Stein wird zu Sand (Wüstenwind)
    minted: 0, // Münzen des Prägestempels in dieser Runde
    echo: 0, // Punkte der vorigen Räumung, solange die Combo läuft (Nachhall)
    bestCombo: 0,
    modules,
  };
  return spawnNext(state, []);
}

export function dispatch(state, command) {
  if (state.status !== 'playing') return { state, events: [] };
  switch (command) {
    case 'left': return shift(state, -1, 0, 'moved');
    case 'right': return shift(state, 1, 0, 'moved');
    case 'lower': return shift(state, 0, 1, 'lowered');
    case 'rotateCw': return turn(state, 1);
    case 'rotateCcw': return turn(state, -1);
    case 'drop': return drop(state);
    case 'hold': return hold(state);
    default: throw new Error(`Unbekannter Befehl: ${command}`);
  }
}

/** Der aktive Stein an seiner Landestelle (Schattenstein). */
export function landing(state) {
  let active = state.active;
  if (!active) return null;
  for (;;) {
    const below = { ...active, y: active.y + 1 };
    if (!fits(state.board, activeCells(below))) return active;
    active = below;
  }
}

/** Liegt der aktive Stein auf, kann also nicht weiter sinken? */
export const isResting = (state) => state.active !== null && landing(state).y === state.active.y;

/**
 * Eingedreht: Der liegende Stein lässt sich weder heben noch seitlich schieben. Senken und
 * Schieben kann man immer zurücknehmen, dorthin kommt er also nur durch Drehen.
 */
function isSpun(board, active) {
  return [[0, -1], [-1, 0], [1, 0]].every(([dx, dy]) =>
    !fits(board, activeCells({ ...active, x: active.x + dx, y: active.y + dy })));
}

/** Module, die beim nächsten Ablegen wirken, ohne das vom Kurzschluss: [{ id, as }] */
function working(state) {
  const off = fuseInfo(state)?.off ?? null;
  return acting(state.modules).filter((_, i) => i !== off);
}

/** Summe einer Eigenschaft über diese Module. */
const sumOf = (acts, key) => acts.reduce((sum, { as }) => sum + (MODULES[as][key] ?? 0), 0);
const digsOf = (acts) => 1 + sumOf(acts, 'extraDigs');

/**
 * Wo und als was der aktive Stein liegen bleibt, Spiegel, Sand und Bombe eingerechnet.
 * blasted: Blöcke, die er dabei wegsprengt
 */
export function landingPreview(state) {
  if (!state.active) return null;
  const { piece } = state.active;
  const { cells, block, blasted } = resolveLanding(state.board, activeCells(landing(state)), piece, digsOf(working(state)));
  return { cells, piece: block, blasted };
}

/** Fluchsteine, die noch im Feld liegen, und was sie am Rundenende kosten. */
export function curseDebt(state) {
  const stones = new Set(state.board.flat().filter((b) => b?.ability === 'curse').map((b) => b.stone));
  const waived = state.modules.some((id) => MODULES[id].waivesCurse);
  return { stones: stones.size, coins: waived ? 0 : stones.size * CURSE_COINS };
}

export const stonesLeft = (state) => state.config.stones + state.extra - state.placed;

/**
 * Kurzschluss: Platz des Moduls, das gerade ausfällt (off) und das als Nächstes dran ist (next),
 * dazu die Steine bis zum Wechsel. null, wenn nichts ausfällt.
 */
export function fuseInfo({ config, placed, modules }) {
  if (!config.fuseEvery || modules.length === 0) return null;
  const turn = Math.floor(placed / config.fuseEvery);
  return {
    off: turn === 0 ? null : (turn - 1) % modules.length,
    next: turn % modules.length,
    left: config.fuseEvery - (placed % config.fuseEvery),
  };
}

/** Presse: Reihen, um die die Decke schon gesunken ist, und Steine bis zur nächsten. null ohne Presse. */
export function pressInfo({ config: { pressEvery }, placed }) {
  if (!pressEvery) return null;
  return { rows: Math.floor(placed / pressEvery), left: pressEvery - (placed % pressEvery) };
}

/** Stromausfall: Steine bis zum nächsten im Dunkeln, 1 = der aktuelle. null ohne Stromausfall. */
export const darkInfo = ({ config: { darkEvery }, placed }) => (darkEvery ? { left: darkEvery - (placed % darkEvery) } : null);

const ceiling = (state) => pressInfo(state)?.rows ?? 0;

/** Wie oft man in dieser Runde noch halten darf, null = beliebig. */
export const holdsLeft = ({ config, holds }) => (config.holds === null ? null : config.holds - holds);

const rejected = (state, command) => ({ state, events: [{ type: 'rejected', command }] });

function shift(state, dx, dy, type) {
  const active = { ...state.active, x: state.active.x + dx, y: state.active.y + dy };
  if (!fits(state.board, activeCells(active))) return rejected(state, type);
  return { state: { ...state, active }, events: [{ type }] };
}

function turn(state, dir) {
  const { piece } = state.active;
  const fixed = piece.rusty || ABILITIES[piece.ability]?.fixed;
  const active = fixed ? null : rotate(state.board, state.active, dir, ceiling(state));
  if (!active) return rejected(state, 'rotated');
  return { state: { ...state, active }, events: [{ type: 'rotated', dir }] };
}

/**
 * Startposition: mittig, unterste Blöcke in der untersten Startreihe. Hohe Formen
 * (Kreuz, Langer Balken) starten eine Reihe tiefer, damit sie sich sofort drehen lassen.
 * Sinkt die Decke, sinken die Startreihen mit.
 */
function spawnPosition(piece, state) {
  const { cols, hiddenRows } = state.config;
  const cells = shapeCells(piece.shape);
  const xs = cells.map(([x]) => x);
  const minX = Math.min(...xs);
  const width = Math.max(...xs) - minX + 1;
  const maxY = Math.max(...cells.map(([, y]) => y));
  return { piece, rot: 0, x: Math.floor((cols - width) / 2) - minX, y: ceiling(state) + Math.max(0, hiddenRows - 1 - maxY) };
}

/** Nimmt den nächsten Stein aus der Vorschau und füllt sie wieder auf. */
function takeNext(state) {
  const { preview, rustEvery } = state.config;
  const filled = fillQueue(state, preview + 1);
  const known = state.queue.length;
  const [piece, ...queue] = filled.queue.map((next, i) => (
    i >= known && rustEvery && (state.drawn + i - known + 1) % rustEvery === 0 ? { ...next, rusty: true } : next));
  return { piece, state: { ...state, ...filled, queue, drawn: state.drawn + filled.queue.length - known } };
}

/** Wüstenwind: Der Stein wird für dieses Ablegen zu Sand, `was` merkt sich seine Fähigkeit fürs Haltefeld. */
const blown = (piece, { wind }) => (wind && piece.ability !== 'sand' ? { ...piece, ability: 'sand', was: piece.ability } : piece);
function calm({ was, ...piece }) {
  return was === undefined ? piece : { ...piece, ability: was };
}

function spawnNext(before, events) {
  const { piece: drawn, state } = takeNext(before);
  const piece = blown(drawn, state);
  const active = spawnPosition(piece, state);
  if (!fits(state.board, activeCells(active))) {
    return {
      state: { ...state, active: null, status: 'lost', reason: 'blocked' },
      events: [...events, { type: 'lost', reason: 'blocked', piece }],
    };
  }
  return { state: { ...state, active }, events: [...events, { type: 'spawned', piece }] };
}

function hold(state) {
  if (state.holdUsed || holdsLeft(state) === 0 || state.active.piece.rusty) return rejected(state, 'held');
  const taken = state.held ? { piece: state.held, state } : takeNext(state);
  const piece = blown(taken.piece, state);
  const active = spawnPosition(piece, state);
  if (!fits(state.board, activeCells(active))) return rejected(state, 'held');
  return {
    state: { ...taken.state, active, held: calm(state.active.piece), holdUsed: true, holds: state.holds + 1 },
    events: [{ type: 'held', piece: calm(state.active.piece) }, { type: 'spawned', piece }],
  };
}

/** Münzen und zusätzliche Steine aus einer Räumung; board: Feld danach. */
function clearGains(removed, board) {
  const stones = new Map(removed.map(({ block }) => [block.stone, ABILITIES[block.ability]]));
  const rest = new Set(board.flat().filter(Boolean).map((b) => b.stone));
  const gains = { coins: 0, stones: 0 };
  for (const [stone, ability] of stones) {
    gains.coins += ability?.coins ?? 0;
    if (ability?.extraStone && !rest.has(stone)) gains.stones += 1;
  }
  return gains;
}

/**
 * Feste Reihenfolge: ablegen, Spiegel, Sand oder Bombe, räumen und werten, nächster Stein.
 * Jedes Ereignis trägt in `board` das Feld direkt danach.
 */
function drop(state) {
  const landed = landing(state);
  const { piece } = landed;
  const landedCells = activeCells(landed);
  const placed = state.placed + 1;
  const dropped = {
    stone: placed, pieceId: piece.id, shape: piece.shape, color: piece.color, ability: piece.ability,
  };
  let board = placeBlocks(state.board, landedCells, dropped);
  const events = [{
    type: 'landed', piece, cells: landedCells, distance: landed.y - state.active.y, board,
  }];

  const acts = working(state);
  const sum = (key) => sumOf(acts, key);
  const { cells, block, copied, blasted, moves } = resolveLanding(state.board, landedCells, dropped, digsOf(acts));
  if (copied) {
    board = placeBlocks(state.board, landedCells, block);
    events.push({ type: 'copied', ability: copied, cells: landedCells, board });
  }

  const modules = acts.map(({ as }) => MODULES[as]);
  let { score, charge, blasts, drift, extra, bonusCoins, minted } = state;
  const ground = removeBlocks(state.board, blasted);
  if (blasted.length > 0) {
    const own = blasted.filter(({ block: b }) => !b.scrap); // Schrott zählt für kein Modul
    if (modules.some((m) => m.storesBlast)) {
      for (const { block: { ability } } of own) charge += state.config.pointsPerBlock + (ABILITIES[ability]?.blockPoints ?? 0);
    }
    if (modules.some((m) => m.countsBlast)) blasts += own.length;
    board = placeBlocks(ground, landedCells, block);
    events.push({ type: 'blasted', blocks: blasted, charge, blasts, board });
  }
  if (moves.length > 0) {
    board = placeBlocks(ground, cells, block);
    if (blasted.length === 0 && modules.some((m) => m.storesFall)) drift += moves.reduce((n, { from, to }) => n + to[1] - from[1], 0);
    // whole: sinkt als ganzer Stein, statt zu rieseln
    events.push({ type: 'fell', moves, whole: blasted.length > 0, drift, board });
  }

  const rows = fullRows(board);
  // Ohne Räumung reißt die Combo, außer sie übersteht diesen Stein
  const rests = rows.length === 0 && state.combo > 0 && state.rested < sum('comboRests');
  let combo = rests ? state.combo : 0;
  let echo = rests ? state.echo : 0;
  if (rows.length > 0) {
    const steps = modules.reduce((n, m) => n + (m.extraCombo?.({ ability: block.ability }) ?? 0), 0);
    combo = state.combo + 1 + steps;
    const cleared = clearRows(board, rows);
    const blocksLeft = cleared.board.flat().filter(Boolean).length;
    const remaining = blocksLeft <= sum('emptyUpTo') ? 0 : blocksLeft;
    const spun = isSpun(state.board, landed);
    const facts = {
      board, remaining, height: stackHeight(board), deckSize: state.deck.length, deck: state.deck,
      shape: piece.shape, ability: block.ability, placed, waited: state.waited,
      freeCols: cleared.board[0].filter((_, x) => cleared.board.every((line) => !line[x])).length,
      favour: { shape: { extra: sum('extraShape') }, color: { wide: 1 + sum('extraColors') } },
      charge, blasts, drift, echo: state.combo > 0 ? state.echo : 0,
      left: stonesLeft({ ...state, placed }), coins: state.purse + bonusCoins,
    };
    board = cleared.board;
    const scored = scoreClear({
      removed: cleared.removed,
      rows: rows.length,
      combo,
      pointsPerBlock: state.config.pointsPerBlock,
      modules: acts,
      facts,
      tollRows: state.config.tollRows,
      spin: spun ? state.config.spinMulti ?? 0 : 0,
      fullClear: remaining === 0 ? state.config.fullClearMulti ?? 0 : 0,
    });
    score += scored.result;
    charge = 0;
    blasts = 0;
    drift = 0;
    echo = scored.points;
    const gains = clearGains(cleared.removed, board);
    const gainers = [];
    const own = cleared.removed.filter(({ block: b }) => !b.scrap);
    for (const { id, as } of acts) {
      const { coins = 0, stones = 0 } = MODULES[as].gains?.({ rows: rows.length, removed: own, minted }) ?? {};
      if (coins || stones) gainers.push(id);
      if (as === 'mint') minted += coins;
      gains.coins += coins;
      gains.stones += stones;
    }
    bonusCoins += gains.coins;
    extra = Math.min(MAX_EXTRA_STONES, extra + gains.stones);
    events.push({ type: 'cleared', rows, tollRows: state.config.tollRows, blocks: cleared.removed, combo, waited: state.waited, board, coins: gains.coins, stones: extra - state.extra, gainers, ...scored });
  }

  const next = {
    ...state, board, score, combo, charge, blasts, drift, echo, placed, extra, bonusCoins, minted,
    rested: rests ? state.rested + 1 : 0,
    // Was der Wind verwandelt hat, weckt ihn nicht noch einmal
    wind: block.ability === 'sand' && piece.was === undefined && modules.some((m) => m.sandNext),
    waited: rows.length === 0 ? state.waited + 1 : sum('keepsWait') ? Math.floor(state.waited * (1 - 0.5 ** sum('keepsWait'))) : 0,
    bestCombo: Math.max(state.bestCombo, combo),
    active: null, holdUsed: false,
  };
  // Sieg zuerst: Das Ziel darf auch mit dem letzten Stein fallen.
  if (score >= state.config.target) {
    return { state: { ...next, status: 'won' }, events: [...events, { type: 'won' }] };
  }
  if (stonesLeft(next) <= 0) {
    return {
      state: { ...next, status: 'lost', reason: 'stones' },
      events: [...events, { type: 'lost', reason: 'stones' }],
    };
  }
  return spawnNext(next, events);
}
