import { ABILITIES, isHelper, MODULES, PLAYSTYLES } from '../core/effects.js';
import { getLang, t } from './i18n.js';
import { splitKeywords } from './keywords.js';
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

/** about: was das Tag bedeutet, siehe ui/terms.js */
function tag(kind, text, about = null) {
  const node = document.createElement('em');
  node.className = `tag tag-${kind}`;
  if (about) node.dataset.about = about;
  node.textContent = text;
  return node;
}

/** Wie rich(), dazu stehen Begriffe der Spielweisen als blaue Tags im Satz. Für Module und Fähigkeiten. */
export function described(text) {
  // „Combo“ in Anführungszeichen ist der Name einer Spielweise
  const names = new RegExp(`[„“](${PLAYSTYLES.map((id) => t(`style.${id}`)).join('|')})[“”]`);
  return text.split(names).flatMap((part, i) => (i % 2 ? [styleTag(PLAYSTYLES.find((id) => t(`style.${id}`) === part))] : rich(part)))
    .flatMap((part) => (typeof part === 'string' ? splitKeywords(part, (id) => t(`key.${id}.find`)).map(({ text: word, key }) => (key ? tag('style', word, `key:${key}`) : word)) : [part]));
}

/** Satz mit einem Tag an der Stelle {tag}. */
export function sentence(key, node) {
  const [before, after] = t(key, { tag: '|' }).split('|');
  return [before, node, after];
}

/** Fähigkeit: Rahmen in der Farbe dessen, was sie beeinflusst. */
export const abilityTag = (id) => tag(ABILITY_KIND[id] ?? 'plain', t(`ability.${id}`), `ability:${id}`);

/** Eine Spielweise. */
export const styleTag = (id) => tag('style', t(`style.${id}`), `style:${id}`);

/** Spielweise einer Fähigkeit oder eines Moduls; keine, wenn es überall passt oder schon so heißt. */
export function styleTags(id) {
  const { style } = ABILITIES[id] ?? MODULES[id] ?? {};
  return !style || style === 'generic' || style === id ? [] : [' ', styleTag(style)];
}

/** „1 Platz“ oder „0 Plätze“ */
export const slotText = (id) => t(isHelper(id) ? 'tagHelper' : 'tagSlot');

/** Hinter dem Namen eines Moduls: Spielweise und Platzbedarf. */
export const moduleTags = (id) => [...styleTags(id), ' ', tag('slot', slotText(id), `slot:${id}`)];

/** Seltenheit als Wort in ihrer Farbe. */
export function rankTag(tier) {
  const node = document.createElement('span');
  node.className = 'rank';
  node.dataset.rank = tier;
  node.textContent = t(`rarity.${tier}`);
  return node;
}

/** Seltenheit als Tag neben anderen Tags. about: 'rank' oder 'award' */
export function tierTag(tier, about = 'rank') {
  const node = tag('rank', t(`rarity.${tier}`), about);
  node.dataset.rank = tier;
  return node;
}

/** Preis als Tag. */
export const priceTag = (text) => tag('coins', text, 'price');

/** Form: grau gefüllt. */
export const shapeTag = (id) => tag('shape', t(`shape.${id}`), `shape:${id}`);

/** Farbe: gefüllt, damit sie sich von den gerahmten Fähigkeiten unterscheidet. */
export function colorTag(id) {
  const node = tag('color', t(`color.${id}`), 'color');
  node.style.setProperty('--kind', `var(--c-${id})`);
  return node;
}

/** Form, Farbe und Fähigkeit eines Steins nebeneinander. */
export function pieceTags({ shape, color, ability, mirrored }) {
  const node = document.createElement('span');
  node.className = 'tags';
  node.append(shapeTag(shape), colorTag(color));
  if (mirrored) node.append(abilityTag('mirror'), '→');
  if (ability) node.append(abilityTag(ability));
  return node;
}

const OPS = { points: (n) => `+${n}`, multi: (n) => `+${n} ${t('multi')}`, times: (n) => `×${n.toLocaleString(getLang())} ${t('multi')}` };

/** „Kristall +120“, „Grüne Welle ×2 Multi“ */
export const stepLabel = ({ source, id, op, value }) => [
  source === 'ability' ? abilityTag(id) : t(id === null ? source : `${source}.${id}`),
  ' ', mark(op === 'points' ? 'points' : 'multi', OPS[op](value)),
];
