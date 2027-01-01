import { t } from './i18n.js';
import { pieceTags } from './rich.js';

// Der aktuelle Stein als Tags, am PC rechts unter der Vorschau. Die Effekte stehen im Infofenster (ui/info.js).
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
  const rust = document.createElement('p');
  rust.textContent = piece.rusty ? t('rusty') : '';
  $('stone-info').replaceChildren(pieceTags(piece), ...(piece.rusty ? [rust] : []));
}
