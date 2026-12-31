import { createBoard } from '../core/board.js';
import { createRound, curseDebt, darkInfo, dispatch, isResting, stonesLeft } from '../core/game.js';
import { createPiece } from '../core/pieces.js';
import { interestOf, stoneCoins } from '../core/run.js';

// Beispiele für „So geht's“. Rein und getestet. Jede Szene wird mit den echten Regeln gespielt,
// deshalb stimmen Punkte und Bewegungen immer mit dem Spiel überein.
//
// rows: Feld von oben nach unten, '#' ist ein neutraler Block, unten bündig; Buchstaben stehen in blocks,
//       jeder ist ein eigener Stein { shape, color, ability }
// visible: sichtbare Reihen, sonst 6; end: ms für das letzte Bild
// deck: weitere Steine im Deck, mark: was davon zählt ({ shape } oder { color }, auch als Liste); info: Hinweis zu Beginn
// leftover: zeigt am Ende die Münzen für übrige Steine
// lights: Schritt, bei dem das Modul leuchtet, obwohl er nicht seinen Namen trägt
// boss: Boss der Runde, bei der Mauer sind die Reihen 7 breit; placed: schon abgelegte Steine
// pieces: Steine in dieser Folge, script: Befehle; 'sink' senkt, bis der Stein aufliegt, 'stuck' versucht vergeblich zu drehen
const LOW = 4; // Fähigkeiten brauchen weniger Höhe, dann passt das Raster der Sammlung daneben
const REST = '#.......'; // bleibt liegen, sonst käme überall der Bonus fürs leere Feld dazu
const place = ['right', 'right', 'drop'];
const row = (ability) => [{ visible: LOW, rows: [REST, '####....'], pieces: [{ shape: 'bar', ability }], script: place }];

const tall = Array(4).fill('####.###');
const waves = { rows: [REST, '####....', '####....'], script: [...place, ...place] };
const sweep = { visible: LOW, rows: ['######..', '######..'], script: ['right', 'right', 'right', 'drop'] };
// vier Steine ohne Räumung, der fünfte räumt zwei Reihen
const patience = {
  rows: [], pieces: [...Array(3).fill({ shape: 'square' }), { shape: 'bar' }, { shape: 'square' }],
  script: ['left', 'left', 'left', 'drop', 'left', 'drop', 'right', 'drop', 'left', 'left', 'drop', 'right', 'right', 'right', 'drop'],
};

/** Ein Beispiel je Fähigkeit, für die Sammlung. */
const ABILITY_SCENES = {
  crystal: row('crystal'),
  ember: row('ember'),
  resonance: [{
    visible: LOW, rows: ['###a....', '#.##bb#b'], blocks: { a: { color: 'pink' }, b: { color: 'pink' } },
    pieces: [{ shape: 'bar', ability: 'resonance' }], script: place,
  }],
  mirror: [{
    visible: LOW, rows: ['####....', '##.#aaaa'], blocks: { a: { shape: 'bar', color: 'violet', ability: 'crystal' } },
    pieces: [{ shape: 'bar', ability: 'mirror' }], script: place,
  }],
  bomb: [{ visible: LOW, rows: ['...##...', '###..###'], pieces: [{ shape: 'square', ability: 'bomb' }], script: ['drop'] }],
  sand: [{ visible: LOW, rows: ['##.##.##', '##.##.##'], pieces: [{ shape: 'bar', ability: 'sand' }], script: ['drop'] }],
  curse: [{
    visible: LOW, rows: [REST, '######..', '######..'], pieces: [{ shape: 'square', ability: 'curse' }], script: ['right', 'right', 'right', 'drop'],
  }],
  penny: row('penny'),
  battery: [{
    visible: LOW, rows: ['##......'], pieces: [{ shape: 'bar', ability: 'battery' }, { shape: 'square' }, { shape: 'square' }],
    script: ['drop', 'left', 'left', 'left', 'drop', 'right', 'right', 'right', 'drop'],
  }],
  refill: row('refill'),
  twin: [{
    visible: LOW, rows: [REST, '##aabb..', '##aabb..'], blocks: { a: { shape: 'square', color: 'orange' }, b: { shape: 'square', color: 'green' } },
    pieces: [{ shape: 'square', ability: 'twin' }], script: ['right', 'right', 'right', 'drop'],
  }],
  impact: [{ visible: LOW, rows: ['.......#', ...tall], pieces: [{ shape: 'bar', ability: 'impact' }], script: ['rotateCw', 'drop'] }],
  spark: [{ visible: LOW, ...waves, pieces: [{ shape: 'bar' }, { shape: 'bar', ability: 'spark' }] }],
  wax: [{ ...sweep, pieces: [{ shape: 'square', ability: 'wax' }] }],
  spring: [{
    visible: LOW, rows: ['##......'], pieces: [{ shape: 'bar' }, { shape: 'square' }, { shape: 'square', ability: 'spring' }],
    script: ['drop', 'left', 'left', 'left', 'drop', 'right', 'right', 'right', 'drop'],
  }],
  lead: [{ visible: LOW, rows: [REST, '####....'], pieces: [{ shape: 'bar', ability: 'lead' }], script: ['stuck', ...place] }],
};

const modRow = (id, extra = {}) => [{ ...row(null)[0], modules: [id], ...extra }];
const stones = (list) => list.split(' ').map((name) => {
  const [shape, color] = name.split('/');
  return color ? { shape, color } : { shape };
});
// der Fluch liegt über der geräumten Reihe und bleibt deshalb liegen
const cursed = {
  visible: LOW, rows: ['c.......', 'cc......', 'c.......', '####....'], blocks: { c: { shape: 'fork', color: 'green', ability: 'curse' } },
  pieces: [{ shape: 'bar' }], script: place, config: { target: 40 },
};

/** Erst ohne, dann mit dem Modul. */
const compare = (id, scene, partner = null) => [
  { ...scene, ...(partner ? { modules: [partner] } : { info: 'without' }) },
  { ...scene, modules: partner ? [partner, id] : [id] },
];
const twoRows = { rows: [REST, '######..', '######..'], pieces: [{ shape: 'square' }], script: sweep.script };
const threeRows = { rows: tall.slice(1), script: ['rotateCw', 'drop'] };
const curses = {
  rows: [REST, '####cc..', '####cc..'], blocks: { c: { shape: 'square', color: 'green', ability: 'curse' } },
  pieces: [{ shape: 'square' }], script: sweep.script,
};
const bars = { mark: { shape: 'bar' }, deck: stones('bar bar bar bar square square fork fork hookLeft hookRight stepUp stepDown stepDown') };

/** Ein Beispiel je wertendem Modul, für die Sammlung. Die Helfer stehen in helper-demo.js. */
const MODULE_SCENES = {
  cornerstone: modRow('cornerstone'),
  polish: modRow('polish'),
  talent: modRow('talent', { pieces: [{ shape: 'bar', ability: 'mirror' }] }),
  amplifier: modRow('amplifier'),
  bulk: modRow('bulk', { rows: ['.......#', ...tall], script: ['rotateCw', 'drop'] }),
  heavyLoad: modRow('heavyLoad', { rows: tall.slice(1), script: ['rotateCw', 'drop'] }),
  ...Object.fromEntries(['metronome', 'echo', 'greenWave'].map((id) => [id, modRow(id, { ...waves, pieces: [{ shape: 'bar' }, { shape: 'bar' }] })])),
  ...Object.fromEntries(['broom', 'spotless'].map((id) => [id, modRow(id, { ...sweep, pieces: [{ shape: 'square' }] })])),
  nearly: modRow('nearly'),
  ...Object.fromEntries(['boiler', 'longBreath', 'floodgate'].map((id) => [id, modRow(id, patience)])),
  savings: modRow('savings', { info: 'coins', config: { coins: 15 } }),
  interest: modRow('interest', { info: 'coins', config: { coins: 15, target: 40 } }),
  ...Object.fromEntries(['sandcastle', 'dune', 'aftershock'].map((id) => [id, modRow(id, {
    rows: ['##.##.##', '##.##.##'], pieces: [{ shape: 'bar', ability: 'sand' }], script: ['drop'], lights: id === 'aftershock' ? 'combo' : undefined,
  })])),
  ...Object.fromEntries(['recycler', 'blaster', 'chain'].map((id) => [id, modRow(id, {
    rows: ['...##...', '###..###'], pieces: [{ shape: 'square', ability: 'bomb' }], script: ['drop'],
  })])),
  ...Object.fromEntries([['ritual', null], ['coven', 'curse']].map(([id, ability]) => [id, modRow(id, {
    rows: [REST, '####cc..', '####cc..'], blocks: { c: { shape: 'square', color: 'green', ability: 'curse' } },
    pieces: [{ shape: 'square', ability }], script: ['right', 'right', 'right', 'drop'],
  })])),
  opening: modRow('opening'),
  mirrorHall: modRow('mirrorHall', { modules: ['cornerstone', 'mirrorHall'] }),
  doubleLayer: modRow('doubleLayer', twoRows),
  ...Object.fromEntries(['foreman', 'mint'].map((id) => [id, modRow(id, threeRows)])),
  runUp: modRow('runUp', { rows: [REST, ...Array(3).fill('####....')], pieces: Array(3).fill({ shape: 'bar' }), script: [...place, ...place, ...place] }),
  breather: modRow('breather', {
    ...waves, pieces: [{ shape: 'bar' }, { shape: 'square' }, { shape: 'bar' }], script: [...place, 'left', 'drop', ...place], lights: 'combo',
  }),
  openLane: modRow('openLane'),
  goodEye: modRow('goodEye', { lights: 'fullClear' }),
  reservoir: modRow('reservoir', patience),
  // zwei Steine warten, danach räumen zwei direkt nacheinander
  backlog: modRow('backlog', {
    modules: ['boiler', 'backlog'], rows: ['####....', '####....'], pieces: [{ shape: 'square' }, { shape: 'square' }, { shape: 'bar' }, { shape: 'bar' }],
    script: ['left', 'left', 'left', 'drop', 'left', 'drop', ...place, ...place],
  }),
  dividend: compare('dividend', { ...row(null)[0], leftover: true, config: { stones: 13, target: 40 } }),
  lineup: modRow('lineup', { ...bars, rows: [REST, 'aaaa....'], blocks: { a: { shape: 'bar', color: 'green' } } }),
  mould: compare('mould', { ...row(null)[0], ...bars }, 'sorted'),
  colorField: modRow('colorField', { rows: [REST, 'aaaa....'], blocks: { a: { color: 'green' } } }),
  twoTone: compare('twoTone', {
    ...row(null)[0], rows: [REST, 'aaaa....'], blocks: { a: { color: 'green' } }, mark: { color: ['pink', 'green'] },
    deck: stones('square/pink fork/pink stepUp/pink square/green fork/green hookLeft/green hookLeft/cyan hookRight/cyan hookRight/violet stepUp/violet stepDown/orange'),
  }, 'homeColor'),
  quicksand: modRow('quicksand', { rows: ['##.##.##', '##.##.##'], pieces: [{ shape: 'bar', ability: 'sand' }], script: ['drop'] }),
  desertWind: modRow('desertWind', { rows: ['##.##.##', '##.##.##'], pieces: [{ shape: 'bar', ability: 'sand' }, { shape: 'bar' }], script: ['drop', 'drop'] }),
  crater: modRow('crater', { rows: ['#.####..', '##....##'], pieces: [{ shape: 'bar', ability: 'bomb' }], script: ['drop'] }),
  doubleCharge: compare('doubleCharge', { visible: LOW, rows: ['#.####..', '#.####..', '##....##'], pieces: [{ shape: 'bar', ability: 'bomb' }], script: ['drop'] }),
  ...Object.fromEntries(['offering', 'revenant'].map((id) => [id, modRow(id, curses)])),
  tower: modRow('tower', { visible: 10, rows: [...Array(5).fill('#.......'), ...Array(4).fill('##......'), '####....'] }),
  slimDeck: modRow('slimDeck', { deck: stones('bar square fork fork hookLeft hookRight hookRight stepUp stepDown square') }),
  seal: [{ ...cursed, info: 'without' }, { ...cursed, modules: ['seal'] }],
  jackpot: modRow('jackpot', { rows: ['.......#', ...tall], script: ['rotateCw', 'drop'] }),
  finalSprint: modRow('finalSprint', { info: 'stones', config: { stones: 24, placed: 19 } }),
  mono: modRow('mono', { rows: [REST, '##aa....'], blocks: { a: { color: 'pink' } } }),
  piggy: modRow('piggy', { info: 'coins', config: { coins: 15 } }),
  ...Object.fromEntries(['homeShape', 'series', 'sorted'].map((id) => [id, modRow(id, {
      mark: { shape: 'bar' }, deck: stones('bar bar bar bar square square fork fork hookLeft hookRight stepUp stepDown stepDown'),
  })])),
  ...Object.fromEntries(['homeColor', 'dyed'].map((id) => [id, modRow(id, {
      mark: { color: 'pink' }, deck: stones('bar square/pink fork/pink stepUp/pink square fork fork hookLeft hookLeft hookRight hookRight stepUp stepDown'),
  })])),
  rainbow: modRow('rainbow', {
    rows: [REST, 'abcd....'], blocks: { a: { color: 'green' }, b: { color: 'yellow' }, c: { color: 'violet' }, d: { color: 'cyan' } },
  }),
};

export const SCENES = {
  ...MODULE_SCENES,
  ...ABILITY_SCENES,
  goal: [{
    rows: [REST, '##...###', '###.####'], pieces: [{ shape: 'fork' }], script: ['rotateCw', 'rotateCw', 'drop'],
  }],
  controls: [{
    rows: ['.......#', '#####...', '#####...'], pieces: [{ shape: 'square' }, { shape: 'bar' }],
    script: ['right', 'right', 'sink', 'right', 'drop', 'rotateCw', 'right', 'drop'],
  }],
  hold: [{
    rows: [REST, '####....'], pieces: [{ shape: 'square' }, { shape: 'bar' }, { shape: 'fork' }, { shape: 'stepUp' }],
    script: ['hold', 'right', 'right', 'drop'],
  }],
  score: [
    { rows: [REST, '####....'], pieces: [{ shape: 'bar' }], script: ['right', 'right', 'drop'] },
    {
      rows: [REST, '#######.', '#######.', '#######.', '#######.'], pieces: [{ shape: 'bar' }],
      script: ['rotateCw', 'right', 'right', 'right', 'drop'],
    },
  ],
  combo: [{
    rows: [REST, '####....', '####....', '####....'], pieces: [{ shape: 'bar' }, { shape: 'bar' }, { shape: 'bar' }],
    script: ['right', 'right', 'drop', 'right', 'right', 'drop', 'right', 'right', 'drop'],
  }],
  spin: [{
    rows: ['....####', '##...###', '###.####'], pieces: [{ shape: 'fork' }],
    script: ['rotateCcw', 'sink', 'rotateCcw', 'drop'],
  }],
  fullClear: [{ rows: ['######..', '######..'], pieces: [{ shape: 'square' }], script: ['right', 'right', 'right', 'drop'] }],
  abilities: [
    { rows: [REST, '####....'], pieces: [{ shape: 'bar', ability: 'crystal' }], script: ['right', 'right', 'drop'] },
    { rows: ['...##...', '###..###'], pieces: [{ shape: 'square', ability: 'bomb' }], script: ['drop'] },
    { rows: ['##.##.##', '##.##.##'], pieces: [{ shape: 'bar', ability: 'sand' }], script: ['drop'] },
  ],
  modules: ['amplifier,jackpot', 'jackpot,amplifier'].map((order) => ({
    rows: [REST, '#######.', '#######.', '#######.', '#######.'], pieces: [{ shape: 'bar' }], modules: order.split(','),
    script: ['rotateCw', 'right', 'right', 'right', 'drop'],
  })),
  wall: [{
    boss: 'wall', rows: ['#......', '###....', '###....'], pieces: [{ shape: 'bar' }, { shape: 'bar' }],
    script: ['right', 'right', 'drop', 'right', 'right', 'drop'],
  }],
  blackout: [{
    boss: 'blackout', config: { level: 2 }, placed: 3, rows: [REST, '##......', '##......'], pieces: [{ shape: 'square' }, { shape: 'square' }, { shape: 'square' }, { shape: 'bar' }],
    script: ['left', 'drop', 'right', 'drop', 'right', 'right', 'right', 'drop'],
  }],
  toll: [{
    boss: 'toll', config: { level: 2 }, rows: [REST, '#######.', '#######.', '#######.', '#######.'], pieces: [{ shape: 'bar' }],
    script: ['rotateCw', 'right', 'right', 'right', 'drop'],
  }],
  // die obere Reihe verdeckt die Lücken der unteren, nur die eigenen Blöcke bringen Punkte
  scrap: [{
    boss: 'scrap', blocks: { s: { scrap: true } }, rows: ['s.ssss.s', 'ssss.sss'], pieces: [{ shape: 'bar' }, { shape: 'bar' }, { shape: 'bar' }],
    script: ['rotateCw', 'left', 'left', 'left', 'drop', 'rotateCw', 'right', 'right', 'drop', 'rotateCw', 'drop'],
  }],
  // das letzte Mal halten, danach ist Schluss
  warden: [{
    boss: 'warden', config: { level: 2 }, held: 'bar', holds: 2, rows: [REST, '####....'], pieces: [{ shape: 'square' }, { shape: 'square' }],
    script: ['hold', 'right', 'right', 'drop'],
  }],
  rust: [{
    boss: 'rust', config: { level: 3 }, rows: [REST, '####....'], pieces: [{ shape: 'square' }, { shape: 'bar', rusty: true }, { shape: 'square' }, { shape: 'fork' }],
    script: ['left', 'left', 'left', 'drop', 'stuck', 'stuckHold', 'right', 'right', 'drop'],
  }],
  press: [{
    boss: 'press', config: { level: 3 }, placed: 2, rows: ['###..###'], pieces: [{ shape: 'bar' }, { shape: 'square' }, { shape: 'bar' }],
    script: ['right', 'right', 'drop', 'left', 'left', 'left', 'drop', 'left', 'drop'],
  }],
  // erst mit beiden Modulen, dann fällt nach dem sechsten Stein das linke aus
  fuse: [
    { boss: 'fuse', config: { level: 2 }, modules: ['amplifier', 'homeColor'], rows: [REST, '####....'], pieces: [{ shape: 'bar' }], script: ['right', 'right', 'drop'] },
    {
      boss: 'fuse', config: { level: 2 }, modules: ['amplifier', 'homeColor'], placed: 5, rows: ['####....'], pieces: [{ shape: 'square' }, { shape: 'bar' }],
      script: ['left', 'left', 'left', 'drop', 'right', 'right', 'drop'],
    },
  ],
};

const STUCK = { stuck: 'rotateCw', stuckHold: 'hold' }; // Versuche, die nicht gehen
const VISIBLE = 6; // dazu kommen die 2 Startreihen
const TIMES = {
  start: 900, dark: 1400, stuck: 900, bossEnd: 2200, left: 320, right: 320, rotateCw: 450, rotateCcw: 450, sink: 130, hold: 900, landed: 350, effect: 600, count: 900, step: 1100, result: 1600, end: 600,
};

/** Rundenzustand einer Szene. config: weitere Rundenwerte, dazu score und placed */
export function setUp({ rows, blocks = {}, visible = VISIBLE, pieces, deck: others = [], modules = [], boss = null, placed = 0, held = null, holds = 0, config: { score = 0, ...rest } = {} }) {
  const deck = [...pieces, ...others].map((p, i) => ({ ...createPiece(`d${i}`, p.shape, p), ...(p.rusty && { rusty: true }) }));
  const config = { seed: 1, modules, boss, visibleRows: visible, stones: 99, target: Infinity, ...rest };
  const first = createRound({ ...config, deck: [deck[0]] }).state.active; // steht an der Startposition
  const { state } = createRound({ ...config, deck });
  const height = state.board.length;
  const board = createBoard(state.config.cols, height);
  const kinds = ['#', ...Object.keys(blocks)];
  rows.forEach((line, i) => [...line].forEach((c, x) => {
    if (c === '.') return;
    // Steine von vor der Szene haben die Nummern 0, -1, -2 …
    board[height - rows.length + i][x] = { stone: -kinds.indexOf(c), pieceId: c, shape: null, color: 'steel', ability: null, ...blocks[c] };
  }));
  return { ...state, held: held && createPiece('held', held), holds, placed: rest.placed ?? placed, score, board, active: first, queue: [...deck.slice(1), ...state.queue] };
}

/**
 * Bilder einer Szene: [{ state, ms, command?, lit?, tally? }]
 * lit: Reihen, die gerade gewertet werden; stuck: der Befehl geht nicht;
 * tally: { points, multi, step?, result?, coins?, stones? }; debt: Münzen für liegende Flüche, interest: Zinsen
 */
export function sceneFrames(scene) {
  let state = setUp(scene);
  const frames = [{ state, ms: scene.info || scene.deck ? TIMES.bossEnd : TIMES.start }];
  const act = (command) => {
    const out = dispatch(state, command);
    if (out.events.some((e) => e.type === 'rejected')) throw new Error(`Beispiel klemmt bei: ${command}`);
    state = out.state;
    return out.events;
  };
  scene.script.forEach((command, i) => {
    if (command === 'sink') {
      while (!isResting(state)) {
        act('lower');
        frames.push({ state, ms: TIMES.sink, command: 'lower' });
      }
      frames.at(-1).ms = TIMES.rotateCw;
      return;
    }
    const stuck = STUCK[command];
    if (stuck) {
      if (dispatch(state, stuck).events[0].type !== 'rejected') throw new Error(`Das sollte nicht gehen: ${stuck}`);
      frames.push({ state, ms: TIMES.stuck, command: stuck, stuck: true });
      return;
    }
    const before = state;
    const events = act(command);
    if (command !== 'drop') {
      frames.push({ state, ms: TIMES[command], command });
      return;
    }
    let shown = { ...before, active: null };
    for (const event of events) {
      if (['landed', 'copied', 'blasted', 'fell'].includes(event.type)) {
        shown = { ...shown, board: event.board };
        frames.push({ state: shown, ms: event.type === 'landed' ? TIMES.landed : TIMES.effect, command });
      } else if (event.type === 'cleared') {
        // Blöcke und Reihen zusammen, danach jeder weitere Schritt für sich
        event.steps.slice(1).forEach((step, n) => frames.push({
          state: shown, lit: event.rows, ms: n ? TIMES.step : TIMES.count,
          tally: { points: step.points, multi: step.multi, step: n ? step : null },
        }));
        shown = { ...shown, board: event.board, score: shown.score + event.result, combo: event.combo };
        frames.push({ state: shown, ms: TIMES.result, tally: { points: event.points, multi: event.multi, result: event.result, coins: event.coins, stones: event.stones, gainers: event.gainers } });
      }
    }
    if (scene.leftover && state.status === 'won') {
      frames.push({ state, ms: TIMES.bossEnd, leftover: stoneCoins(state.modules, stonesLeft(state)) });
      return;
    }
    // Liegende Flüche kosten erst mit dem Ende der Runde
    if (state.status === 'won' && curseDebt(state).stones) {
      frames.push({ state, ms: TIMES.bossEnd, debt: curseDebt(state).coins });
    } else if (state.status === 'won' && interestOf({ modules: state.modules, coins: state.purse })) {
      frames.push({ state, ms: TIMES.bossEnd, interest: interestOf({ modules: state.modules, coins: state.purse }) });
    } else if (i < scene.script.length - 1) frames.push({ state, ms: darkInfo(state)?.left === 1 ? TIMES.dark : TIMES.start / 2 });
    else frames.push({ ...frames.at(-1), ms: scene.end ?? (scene.boss ? TIMES.bossEnd : TIMES.end) }); // dann ist der Boss frei zu sehen
  });
  return frames;
}
