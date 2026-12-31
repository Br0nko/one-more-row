import { curseDebt, holdsLeft, stonesLeft } from '../core/game.js';
import { roundInfo } from '../core/run.js';
import { t } from './i18n.js';
import { restart } from './tally.js';

const $ = (id) => document.getElementById(id);

let lastCombo = 0;

/** score und combo kommen getrennt, weil sie während der Auswertung nachlaufen. */
export function drawHud(state, { score, combo }) {
  const { config } = state;
  $('score').textContent = score;
  $('target').textContent = config.target;
  $('stones').textContent = stonesLeft(state);
  $('combo').textContent = combo;
  if (combo > lastCombo && combo > 1) restart($('combo'), 'bump');
  lastCombo = combo;
  $('combo-stat').classList.toggle('hot', combo > 1);
  $('progress').style.width = `${Math.min(100, (score / config.target) * 100)}%`;
  const holds = holdsLeft(state);
  $('hold-left').textContent = holds ?? '';
  $('hold').classList.toggle('used', state.holdUsed || holds === 0 || Boolean(state.active?.piece.rusty));
}

/** run fehlt bei Runden aus dem Testmenü. */
export function drawEnd(state, run) {
  const won = state.status === 'won';
  $('end').classList.toggle('won', won);
  $('end-title').textContent = t(won ? (run ? 'runWon' : 'won') : 'lost');
  $('end-text').textContent = t(won ? (run ? (run.mode === 'full' ? 'runWonFullText' : 'runWonText') : 'wonText') : state.reason === 'stones' ? 'lostStones' : 'lostBlocked');
  $('end-score').textContent = state.score;
  $('end-target').textContent = state.config.target;
  $('end-placed').textContent = `${state.placed} / ${state.config.stones + state.extra}`;
  $('end-combo').textContent = run ? run.bestCombo : state.bestCombo;
  $('end-seed').textContent = run ? run.seed : state.seed;
  for (const id of ['end-mode', 'end-reached']) $(id).hidden = $(`${id}-label`).hidden = !run;
  if (run) {
    $('end-mode').textContent = [t(`mode.${run.mode}`), run.night && t('mode.night'), run.endless && t('endless')].filter(Boolean).join(', ');
    const boss = roundInfo(run).boss;
    $('end-reached').textContent = `${t('stage')} ${run.stage + 1}, ${boss ? t('boss') : t('round', { n: run.round + 1 })}`;
  }
  // Nach dem Sieg gibt es nur die Wahl zwischen Endlos und Menü
  const choice = Boolean(run) && won;
  $('end-endless').hidden = $('end-endless-text').hidden = !choice;
  $('restart').hidden = choice;
  const debt = curseDebt(state);
  $('end-curse').textContent = `${debt.stones} (−${debt.coins} ${t('coins')})`;
  $('end-curse').hidden = $('end-curse-label').hidden = Boolean(run) || debt.stones === 0;
}
