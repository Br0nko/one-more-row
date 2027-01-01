import assert from 'node:assert/strict';
import test from 'node:test';
import { ABILITIES, MODULES } from '../src/core/effects.js';
import de from '../src/lang/de.js';
import en from '../src/lang/en.js';
import { KEYWORDS, keywordsIn, splitKeywords } from '../src/ui/keywords.js';

const ALL = [...Object.keys(ABILITIES).map((id) => ['ability', id]), ...Object.keys(MODULES).map((id) => ['module', id])];
const found = (lang, kind, id) => keywordsIn(lang[`${kind}.${id}.text`], (key) => lang[`key.${key}.find`], id);

test('Beide Sprachen erklären auf jeder Karte dieselben Schlüsselwörter', () => {
  for (const [kind, id] of ALL) assert.deepEqual(found(de, kind, id), found(en, kind, id), id);
  for (const key of KEYWORDS) assert.ok(ALL.some(([kind, id]) => found(de, kind, id).includes(key)), key);
});

test('Jedes Schlüsselwort hat eine Erklärung', () => {
  for (const key of KEYWORDS) for (const lang of [de, en]) assert.ok(lang[`key.${key}`] && (lang[`key.${key}.text`] || lang[`ability.${key}.text`]), key);
});

test('Fluch erklärt sich nicht selbst, Händler nennen nur ihre Spielweise', () => {
  assert.deepEqual(found(de, 'ability', 'curse'), ['multi']);
  for (const id of Object.keys(MODULES).filter((m) => m.endsWith('Trader'))) assert.deepEqual(found(de, 'module', id), [], id);
});

test('Kurze Texte sind kürzer und nennen nur Zahlen aus der vollen Beschreibung', () => {
  for (const [kind, id] of ALL) for (const lang of [de, en]) {
    const [short, full] = [lang[`${kind}.${id}.short`], lang[`${kind}.${id}.text`]];
    if (!short) continue;
    assert.ok(short.length < full.length, id);
    for (const number of short.match(/\d+/g) ?? []) assert.ok(full.match(/\d+/g).includes(number), `${id}: ${number}`);
  }
});

test('Begriffe der Spielweisen werden als ganze Wörter erkannt', () => {
  const split = (lang, text) => splitKeywords(text, (key) => lang[`key.${key}.find`]).filter((p) => p.key).map((p) => [p.key, p.text]);
  assert.deepEqual(split(de, de['module.ritual.short']), [['curse', 'Fluchstein']]);
  assert.deepEqual(split(de, de['module.homeShape.short']), [['common', 'häufigsten Form']]);
  assert.deepEqual(split(en, en['module.broom.short']), [['empty', 'empty field']]);
  assert.deepEqual(split(de, de['module.polish.text']), []);
  for (const [kind, id] of ALL) for (const lang of [de, en]) {
    const text = lang[`${kind}.${id}.text`];
    assert.equal(splitKeywords(text, (key) => lang[`key.${key}.find`]).map((p) => p.text).join(''), text);
  }
});
