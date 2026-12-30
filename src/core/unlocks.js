import { ABILITIES, MODULES, PLAYSTYLES, tierOf } from './effects.js';
import { SHAPES, SPECIAL_SHAPES } from './pieces.js';

// Freischaltungen. Jede Aufgabe gibt Inhalte für alle späteren Runs frei; was in keiner
// Aufgabe steht, gibt es von Anfang an.
//
// met({ run, cleared, blasted }): run nach dem Schritt, cleared und blasted: Ereignisse oder undefined.
// Die Reihenfolge steckt im Sicherungscode: Neue Aufgaben nur hinten anhängen.

const hasStep = (cleared, source) => Boolean(cleared?.steps?.some((step) => step.source === source));
const beaten = (run) => run.phase === 'reward' || run.phase === 'won';
const longestColor = ({ blocks }) => {
  const count = {};
  for (const { y, block } of blocks) {
    const key = `${y}/${block.color}`;
    count[key] = (count[key] ?? 0) + 1;
  }
  return Math.max(...Object.values(count));
};

export const TASKS = {
  stage2: {
    abilities: ['curse'], modules: ['seal', 'ritual', 'offering', 'curseTrader'],
    met: ({ run }) => run.stage > 0 || (beaten(run) && Boolean(run.current.boss)),
  },
  combo3: { abilities: ['sand'], modules: ['sandcastle', 'dune', 'aftershock', 'quicksand', 'sandTrader'], met: ({ cleared }) => cleared?.combo >= 3 },
  fourRows: { modules: ['jackpot'], shapes: ['longBar'], met: ({ cleared }) => cleared?.rows.length >= 4 },
  slimBoss: {
    modules: ['slimDeck'],
    met: ({ run }) => beaten(run) && Boolean(run.current.boss) && run.deck.length <= 10,
  },
  firstWin: { modes: ['full'], met: ({ run }) => run.phase === 'won' },
  coins12: { abilities: ['penny'], modules: ['piggy'], met: ({ run }) => run.coins >= 12 },
  sameColor: {
    modules: ['mono', 'dyed'],
    met: ({ cleared }) => Boolean(cleared) && longestColor(cleared) >= 5,
  },
  bigClear: { abilities: ['battery'], modules: ['amplifier'], met: ({ cleared }) => cleared?.result >= 1000 },
  closeWin: {
    abilities: ['refill'], modules: ['finalSprint'],
    met: ({ run }) => beaten(run) && run.current.config.stones + run.current.extra - run.current.placed <= 3,
  },
  smallShape: {
    modules: ['series'],
    met: ({ run }) => run.deck.some((p) => SHAPES[p.shape].cells.length <= 3),
  },
  fiveColors: {
    modules: ['rainbow'],
    met: ({ cleared }) => new Set(cleared?.blocks.map(({ block }) => block.color)).size >= 5,
  },
  sameShape: {
    abilities: ['twin'], modules: ['sorted'],
    met: ({ run }) => run.deck.some((p) => run.deck.filter((q) => q.shape === p.shape).length >= 4),
  },
  shopping: { modules: ['regular', 'showcase'], met: ({ run }) => (run.shop?.bought ?? 0) >= 3 },
  fullClear: { modules: ['spotless'], met: ({ cleared }) => hasStep(cleared, 'fullClear') },
  // hieß einmal „Räume eingedreht“; die Id steht in gespeicherten Ständen
  spinClear: { modules: ['floodgate'], met: ({ cleared }) => cleared?.waited >= 4 },
  bigBlast: { modules: ['chain'], met: ({ blasted }) => (blasted?.blocks.length ?? 0) >= 3 },
  twoCurses: {
    modules: ['coven'],
    met: ({ cleared }) => new Set(cleared?.blocks.filter(({ block }) => block.ability === 'curse').map(({ block }) => block.stone)).size >= 2,
  },
  fullWin: { modes: ['night'], met: ({ run }) => run.phase === 'won' && run.mode === 'full' },
  // Die Rarität jeder Spielweise
  ...Object.fromEntries(PLAYSTYLES.slice(1).map((style) => [`${style}Boss`, {
    modules: Object.keys(MODULES).filter((id) => MODULES[id].style === style && tierOf(id) === 'veryRare'),
    met: ({ run }) => beaten(run) && Boolean(run.current.boss) && run.modules.filter((id) => MODULES[id].style === style).length >= 2,
  }])),
};

/** Aufgabe, die einen Inhalt freigibt, sonst null. kind: abilities | modules | shapes | modes */
export const taskFor = (kind, id) =>
  Object.keys(TASKS).find((task) => TASKS[task][kind]?.includes(id)) ?? null;

export const isOpen = (kind, id, done) => {
  const task = taskFor(kind, id);
  return task === null || done.includes(task);
};

/** Was der Shop eines Runs anbieten darf; steht ab dem Start des Runs fest. */
export const poolFor = (done) => ({
  abilities: Object.keys(ABILITIES).filter((id) => isOpen('abilities', id, done)),
  modules: Object.keys(MODULES).filter((id) => isOpen('modules', id, done)),
  shapes: SPECIAL_SHAPES.filter((id) => isOpen('shapes', id, done)),
});

/** Aufgaben, die mit diesem Schritt neu erfüllt sind. */
export function newlyDone(done, run, events = []) {
  const find = (type) => events.find((e) => e.type === type);
  const facts = { run, cleared: find('cleared'), blasted: find('blasted') };
  return Object.keys(TASKS).filter((id) => !done.includes(id) && TASKS[id].met(facts));
}

const checksum = (bits) => ((bits * 37 + 11) % 256).toString(16).padStart(2, '0');

/** Sicherungscode, kurz genug zum Abtippen: OMR-<Aufgaben>-<Prüfsumme> */
export function encodeProgress(done) {
  const bits = Object.keys(TASKS).reduce((sum, id, i) => sum + (done.includes(id) ? 2 ** i : 0), 0);
  return `OMR-${bits.toString(16).padStart(4, '0')}-${checksum(bits)}`.toUpperCase();
}

/** Liste der Aufgaben oder null bei einem falschen Code. */
export function decodeProgress(code) {
  const match = /^OMR-?([0-9A-F]{4,8})-?([0-9A-F]{2})$/.exec(code.toUpperCase().replace(/\s/g, ''));
  if (!match) return null;
  const bits = parseInt(match[1], 16);
  const ids = Object.keys(TASKS);
  if (checksum(bits).toUpperCase() !== match[2] || bits >= 2 ** ids.length) return null;
  return ids.filter((_, i) => Math.floor(bits / 2 ** i) % 2 === 1);
}
