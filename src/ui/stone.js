import { t } from './i18n.js';
import { pieceTags, rich } from './rich.js';

// Beschreibung des aktuellen Steins, am PC rechts unter der Vorschau.
const $ = (id) => document.getElementById(id);
let drawn = '';

export function drawStone({ active }) {
  const piece = active?.piece ?? null;
  const key = JSON.stringify([piece?.shape, piece?.color, piece?.ability, piece?.rusty, t('language')]);
  if (key === drawn) return;
  drawn = key;
  if (!piece) {
    $('stone-info').replaceChildren();
    return;
  }
  const text = document.createElement('p');
  text.append(...(piece.ability ? rich(t(`ability.${piece.ability}.text`)) : [t('noAbility')]));
  const rust = document.createElement('p');
  rust.textContent = piece.rusty ? t('rusty') : '';
  $('stone-info').replaceChildren(pieceTags(piece), ...(piece.rusty ? [rust] : []), ...(piece.rusty && !piece.ability ? [] : [text]));
}
