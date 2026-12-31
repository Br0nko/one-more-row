import { BOSSES } from '../core/bosses.js';
import { ABILITIES, MODULES, slotsOf, slotted } from '../core/effects.js';
import { SHAPES } from '../core/pieces.js';
import { MODES, offersFor, RUN_VERSION, stagesOf, targetsOf } from '../core/run.js';
import { poolFor } from '../core/unlocks.js';
import { progress } from './progress.js';

// Der laufende Run überlebt das Schließen des Browsers. Beendete Runs werden gelöscht.
const KEY = 'one-more-row.run';
const NEEDS = { map: null, round: 'current', reward: 'reward', shop: 'shop', won: 'current' }; // gewonnen: Die Wahl, endlos weiterzuspielen, bleibt

/** Was es nicht mehr gibt, und was an seine Stelle tritt. */
const REPLACED = {
  supplier: 'moduleSupplier', beams: 'series', stairs: 'homeShape', smallParts: 'cornerstone', prism: 'resonance', ink: 'resonance',
};

/** Seit Version 9 gibt es Geduld statt Eindrehen. */
const PATIENCE = { vice: 'boiler', gearing: 'longBreath', torque: 'floodgate', thread: 'spring' };
function addPatience(run) {
  const next = JSON.parse(JSON.stringify(run), (_, value) => (typeof value === 'string' && Object.hasOwn(PATIENCE, value) ? PATIENCE[value] : value));
  return dropContrast({ ...next, current: next.current && { waited: 0, ...next.current } });
}

/** Seit Version 10 gibt es Kontrast nicht mehr, dafür kommt Kristall. Er darf im Angebot nicht doppelt stehen, sonst käme er öfter. */
function dropContrast(run) {
  const next = JSON.parse(JSON.stringify(run), (_, value) => (value === 'contrast' ? 'crystal' : value));
  if (next.pool?.abilities) next.pool.abilities = [...new Set(next.pool.abilities)];
  return addRules(next);
}

/** Seit Version 11 merkt sich die Runde mehr: Atempause, Treibsand, Wüstenwind und Prägestempel. */
const addRules = (run) => addRound({
  ...run, endless: false, current: run.current && { rested: 0, drift: 0, wind: false, minted: 0, ...run.current },
});

/** Seit Version 13 hat der Volle Run drei Runden vor dem Boss. Wer beim Boss war, bleibt bei ihm. */
const addRound = (run) => ({ ...run, version: RUN_VERSION, round: run.mode === 'full' && run.round === 2 ? 3 : run.round });

const OLD_LEVEL = { wall: 1, blackout: 2, fuse: 2 };
function addLevels(current) {
  const { mild, ...config } = current.config;
  return {
    holds: 0, drawn: 0, ...current,
    config: {
      scrapRows: 0, scrapGaps: null, holds: null, rustEvery: 0, pressEvery: 0, wallCols: config.wall ? 1 : 0, level: OLD_LEVEL[current.boss] ?? (mild ? 1 : 2), ...config,
    },
  };
}

/** Version 1 kannte nur den kurzen Run ohne Zusatzwerte je Runde, Version 2 noch keine Beute,
 * bis Version 4 bestand der Shop nicht aus vier Karten. Version 5 hatte einen Lieferanten für alles und keine Helfer ohne Platz.
 * Bis Version 6 gab es Balkenwerk, Treppenhaus, Kleinteile, Prisma und Tinte; dafür kommt etwas Ähnliches.
 * Ein offener Shop bekommt ein neues Angebot. Bis Version 7 hatten Bosse keine Stufen: Eine laufende Runde behält ihre Werte.
 * Bis Version 8 gab es die Spielweise Eindrehen, bis Version 9 die Fähigkeit Kontrast, bis Version 10 weniger Module, bis Version 11 kein Endlos,
 * bis Version 12 im Vollen Run nur zwei Runden vor dem Boss. */
export function upgrade(run) {
  if (run?.version === 12) return addRound(run);
  if (run?.version === 11) return addRound({ ...run, endless: false });
  if (run?.version === 10) return addRules(run);
  if (run?.version === 9) return dropContrast(run);
  if (run?.version === 8) return addPatience(run);
  if (run?.version === 7) return addPatience({ ...run, current: run.current && addLevels(run.current) });
  if (![1, 2, 3, 4, 5, 6].includes(run?.version)) return run;
  const next = {
    loot: null,
    ...JSON.parse(JSON.stringify(run), (key, value) => (key === 'ability' ? REPLACED[value] ?? value : value)),
    version: RUN_VERSION,
  };
  if (run.version === 1) {
    Object.assign(next, {
      mode: 'short', night: false, pool: {},
      current: next.current && { extra: 0, purse: 0, bonusCoins: 0, ...next.current },
      reward: next.reward && { pennies: 0, ...next.reward },
    });
  }
  const renamed = (id) => REPLACED[id] ?? PATIENCE[id] ?? id;
  next.modules = next.modules.map(renamed);
  if (next.pool) next.pool = poolFor(progress.done);
  if (next.reward) next.reward = { interest: 0, ...next.reward };
  if (next.loot) next.loot = { ...next.loot, module: renamed(next.loot.module) };
  if (next.current) {
    const { current } = next;
    next.current = {
      blasts: 0, echo: 0, ...addLevels(current), modules: slotted(current.modules.map(renamed)), config: { ...addLevels(current).config, slots: slotsOf(next.modules) },
    };
  }
  if (run.shop) next.shop = { rerolls: run.shop.rerolls, bought: run.shop.bought ?? 0, offers: offersFor(next, run.shop.rerolls) };
  return addPatience(next);
}

function valid(run) {
  return run?.version === RUN_VERSION && run.mode in MODES && run.phase in NEEDS
    && (!NEEDS[run.phase] || Boolean(run[NEEDS[run.phase]]))
    && run.stage < (run.endless ? run.bosses.length : stagesOf(run).length) && run.round < targetsOf(run).length
    && run.deck.every((p) => p.shape in SHAPES && (p.ability === null || p.ability in ABILITIES))
    && run.modules.every((id) => id in MODULES)
    && run.bosses.every((id) => id in BOSSES);
}

export function loadRun() {
  try {
    const run = upgrade(JSON.parse(localStorage.getItem(KEY)));
    return valid(run) ? run : null;
  } catch {
    return null;
  }
}

export function saveRun(run) {
  try {
    if (run && run.phase in NEEDS) localStorage.setItem(KEY, JSON.stringify(run));
    else localStorage.removeItem(KEY);
  } catch { /* Speicher gesperrt: Der Run gilt nur bis zum Neuladen */ }
}
