import { ABILITIES, isHelper, MODULES } from '../core/effects.js';
import { getLang, t } from './i18n.js';
import { ABILITY_KIND, KINDS, splitMarks } from './marks.js';

// Farben wie in der Rechnung über dem Feld: Punkte cyan, Multi und Combo pink. Dazu Münzen gelb, Steine grün, Plätze violett.
// Spielweisen sind blau, die Farbe hat sonst keine Bedeutung.

/** Ein hervorgehobener Wert. */
export function mark(kind, text) {
  const node = document.createElement('em');
  node.className = `hl hl-${kind}`;
  node.textContent = text;
  return node;
}

/** Beschreibung mit farbigen Werten, zum Einsetzen mit append(...rich(text)). */
export function rich(text) {
  const patterns = Object.fromEntries(KINDS.map((kind) => [kind, t(`mark.${kind}`)]));
  return splitMarks(text, patterns, t('mark.cap')).map((part) => (part.kind ? mark(part.kind, part.text) : part.text));
}

function tag(kind, text) {
  const node = document.createElement('em');
  node.className = `tag tag-${kind}`;
  node.textContent = text;
  return node;
}

/** Fähigkeit: Rahmen in der Farbe dessen, was sie beeinflusst. */
export const abilityTag = (id) => tag(ABILITY_KIND[id] ?? 'plain', t(`ability.${id}`));

/** Eine Spielweise. */
export const styleTag = (id) => tag('style', t(`style.${id}`));

/** Spielweise einer Fähigkeit oder eines Moduls; keine, wenn es überall passt oder schon so heißt. */
export function styleTags(id) {
  const { style } = ABILITIES[id] ?? MODULES[id] ?? {};
  return !style || style === 'generic' || style === id ? [] : [' ', styleTag(style)];
}

/** „1 Platz“ oder „0 Plätze“ */
export const slotText = (id) => t(isHelper(id) ? 'tagHelper' : 'tagSlot');

/** Hinter dem Namen eines Moduls: Spielweise und Platzbedarf. */
export const moduleTags = (id) => [...styleTags(id), ' ', tag('slot', slotText(id))];

/** Seltenheit als Wort in ihrer Farbe. */
export function rankTag(tier) {
  const node = document.createElement('span');
  node.className = 'rank';
  node.dataset.rank = tier;
  node.textContent = t(`rarity.${tier}`);
  return node;
}

/** Form: grau gefüllt. */
export const shapeTag = (id) => tag('shape', t(`shape.${id}`));

/** Farbe: gefüllt, damit sie sich von den gerahmten Fähigkeiten unterscheidet. */
export function colorTag(id) {
  const node = tag('color', t(`color.${id}`));
  node.style.setProperty('--kind', `var(--c-${id})`);
  return node;
}

/** Form, Farbe und Fähigkeit eines Steins nebeneinander, mit withStyle auch seine Spielweise. */
export function pieceTags({ shape, color, ability, mirrored }, withStyle = false) {
  const node = document.createElement('span');
  node.className = 'tags';
  node.append(shapeTag(shape), colorTag(color));
  if (mirrored) node.append(abilityTag('mirror'), '→');
  if (ability) node.append(abilityTag(ability));
  if (withStyle) node.append(...styleTags(ability).slice(1)); // Abstand kommt hier aus dem CSS
  return node;
}

const OPS = { points: (n) => `+${n}`, multi: (n) => `+${n} ${t('multi')}`, times: (n) => `×${n.toLocaleString(getLang())} ${t('multi')}` };

/** „Kristall +120“, „Grüne Welle ×2 Multi“ */
export const stepLabel = ({ source, id, op, value }) => [
  source === 'ability' ? abilityTag(id) : t(id === null ? source : `${source}.${id}`),
  ' ', mark(op === 'points' ? 'points' : 'multi', OPS[op](value)),
];
