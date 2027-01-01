import de from '../lang/de.js';
import en from '../lang/en.js';

const LANGS = { de, en };
const KEY = 'one-more-row.lang';

function saved() {
  try { return localStorage.getItem(KEY); } catch { return null; }
}

/** Englisch, bis in den Optionen etwas anderes gewählt wird. */
let lang = saved() in LANGS ? saved() : 'en';

export const getLang = () => lang;
/** Text zum Schlüssel; {name} wird aus values ersetzt. */
export const t = (key, values = {}) =>
  (LANGS[lang][key] ?? key).replace(/\{(\w+)\}/g, (_, name) => values[name]);

/** Kurze Wirkung für die Karten in Shop und Beute, kind: 'ability' | 'module'. Ohne eigene Fassung die volle. */
export const shortText = (kind, id) => LANGS[lang][`${kind}.${id}.short`] ?? t(`${kind}.${id}.text`);

/** Name mit Stufe („Die Mauer II“) und Beschreibung eines Bosses in dieser Stufe. */
export const bossName = (id, level) => `${t(`boss.${id}`)} ${'I'.repeat(level)}`;
export const bossText = (id, level) => t(`boss.${id}.text.${level}`);

export function setLang(next) {
  lang = next;
  try { localStorage.setItem(KEY, next); } catch { /* Speicher gesperrt: gilt nur bis zum Neuladen */ }
}

/** Setzt alle Texte mit data-i18n und data-i18n-label. */
export function applyTexts(root = document) {
  document.documentElement.lang = lang;
  for (const el of root.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  for (const el of root.querySelectorAll('[data-i18n-label]')) {
    el.setAttribute('aria-label', t(el.dataset.i18nLabel));
  }
}
