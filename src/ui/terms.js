import { MODULE_SLOTS } from '../core/config.js';
import { isHelper } from '../core/effects.js';
import { shapeCells } from '../core/pieces.js';
import { t } from './i18n.js';

// Was ein Tag bedeutet, für Detailfenster und Sammlung. Jedes Tag trägt seinen Verweis in data-about:
// style:<Spielweise>, key:<Schlüsselwort>, ability:<Id>, shape:<Id>, slot:<Modul>, color, rank, award, price
const ABILITY_WORDS = ['bomb', 'sand', 'curse']; // diese erklärt ihre Fähigkeit

/** slots: { used, all } im Run, ohne Run gilt die Zahl zu Beginn. */
export function explain(about, slots = null) {
  const [kind, id] = about.split(':');
  if (kind === 'ability' || ((kind === 'style' || kind === 'key') && ABILITY_WORDS.includes(id))) return t(`ability.${id}.text`);
  if (kind === 'style') return t(id === 'combo' ? 'key.combo.text' : `style.${id}.text`);
  if (kind === 'key') return t(`key.${id}.text`);
  if (kind === 'shape') return t('key.shape', { n: shapeCells(id).length });
  if (kind === 'slot') return isHelper(id) ? t('key.helper') : slots ? t('key.slot', slots) : t('key.slotStart', { n: MODULE_SLOTS });
  return t(`key.${kind}`);
}
