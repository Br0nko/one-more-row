import assert from 'node:assert/strict';
import test from 'node:test';
import { ABILITIES, MODULES } from '../src/core/effects.js';
import de from '../src/lang/de.js';
import en from '../src/lang/en.js';
import { ABILITY_KIND, KINDS, splitMarks } from '../src/ui/marks.js';

const split = (lang, text) => splitMarks(text, Object.fromEntries(KINDS.map((kind) => [kind, lang[`mark.${kind}`]])), lang['mark.cap']);
const marked = (lang, text) => split(lang, text).filter((p) => p.kind).map((p) => [p.kind, p.text]);

test('Werte werden samt Einheit erkannt, der Rest bleibt unverändert', () => {
  assert.deepEqual(split(de, '+30 Punkte je geräumtem Block'), [
    { text: '+30 Punkte', kind: 'points' }, { text: ' je geräumtem Block', kind: null },
  ]);
  assert.deepEqual(marked(de, de['ability.curse.text']), [['multi', '×1,5 Multi'], ['coins', '3 Münzen']]);
  assert.deepEqual(marked(en, en['ability.curse.text']), [['multi', '×1.5 Multi'], ['coins', '3 Coins']]);
  assert.deepEqual(marked(de, de['module.piggy.text']), [['multi', '+1 Multi'], ['coins', '5 Münzen'], ['multi', 'max. +5']]);
  assert.deepEqual(marked(en, en['module.savings.text']), [['points', '+5 Points'], ['coins', 'Coin'], ['points', 'max. +100']]);
  assert.deepEqual(marked(de, de['module.aftershock.text']), [['multi', '+2 Combo']]);
  assert.deepEqual(marked(de, de['ability.refill.text']), [['stones', '+1 Stein'], ['stones', 'max. +5']]);
});

test('Beide Sprachen heben dasselbe hervor, kein Text geht verloren', () => {
  const ids = [...Object.keys(ABILITIES).map((id) => `ability.${id}.text`), ...Object.keys(MODULES).map((id) => `module.${id}.text`)];
  for (const id of ids) {
    assert.deepEqual(marked(de, de[id]).map(([k]) => k).sort(), marked(en, en[id]).map(([k]) => k).sort(), id);
    for (const lang of [de, en]) assert.equal(split(lang, lang[id]).map((p) => p.text).join(''), lang[id]);
  }
});

test('Die Tagfarbe passt zur Beschreibung', () => {
  for (const [id, kind] of Object.entries(ABILITY_KIND)) {
    assert.ok(id in ABILITIES);
    assert.equal(marked(de, de[`ability.${id}.text`])[0][0], kind, id);
  }
});
