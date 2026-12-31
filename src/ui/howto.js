import { DEFAULTS } from '../core/config.js';
import { MODES, REWARDS } from '../core/run.js';
import { paintBoard, playDemo, stopDemo } from './demo-view.js';
import { t } from './i18n.js';
import { rich } from './rich.js';
import { hasShow, playShow, stopShow } from './run-view.js';

// „So geht's“: blätterbare Seiten. Oben läuft ein Beispiel in Schleife, darunter steht die Erklärung.
// Die meisten spielen auf einem kleinen Feld (demo-view.js), Run und Shop zeigen Abläufe, siehe run-view.js.
const $ = (id) => document.getElementById(id);

// Zahlen kommen aus den Regeln, damit die Texte immer stimmen
const VALUES = {
  stones: DEFAULTS.stones, points: DEFAULTS.pointsPerBlock, spin: DEFAULTS.spinMulti, fullClear: DEFAULTS.fullClearMulti, slots: DEFAULTS.slots, preview: DEFAULTS.preview,
  round: REWARDS.round, boss: REWARDS.boss, per: REWARDS.stonesPerCoin, short: MODES.short.length, full: MODES.full.length, shortRounds: MODES.short[0].length - 1, fullRounds: MODES.full[0].length - 1,
};

const PAGES = ['goal', 'controls', 'hold', 'score', 'combo', 'spin', 'fullClear', 'abilities', 'modules', 'run', 'shop', 'rarity'];

let page = 0;

/** Hält das Beispiel an, z. B. beim Verlassen. */
export function stopHowto() {
  stopDemo();
  stopShow();
}

export function openHowto() {
  page = 0;
}

/** Blättert um; false, wenn es in diese Richtung nicht weitergeht. */
export function turnPage(step) {
  if (!PAGES[page + step]) return false;
  page += step;
  drawHowto();
  return true;
}

export function drawHowto() {
  stopHowto();
  const id = PAGES[page];
  const board = !hasShow(id);
  $('howto-title').textContent = t(`howto.${id}`);
  $('howto-count').textContent = `${page + 1}/${PAGES.length}`;
  $('howto-text').replaceChildren(...rich(t(`howto.${id}.text`, VALUES)));
  $('howto-card-demo').hidden = board;
  $('howto-back').disabled = page === 0;
  $('howto-next').textContent = t(page === PAGES.length - 1 ? 'howtoDone' : 'howtoNext');
  if (board) {
    playDemo(id, (stage) => $('howto-card-demo').before(stage));
    return;
  }
  $('demo').hidden = true;
  playShow(id, VALUES, paintBoard);
}
