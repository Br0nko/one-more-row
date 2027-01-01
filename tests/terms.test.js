import assert from 'node:assert/strict';
import test from 'node:test';
import { ABILITIES, MODULES, PLAYSTYLES } from '../src/core/effects.js';
import { SHAPES } from '../src/core/pieces.js';
import { setLang } from '../src/ui/i18n.js';
import { KEYWORDS } from '../src/ui/keywords.js';
import { explain } from '../src/ui/terms.js';

test('Jedes Tag hat in beiden Sprachen eine Erklärung', () => {
  const all = [
    ...PLAYSTYLES.filter((id) => id !== 'generic').map((id) => `style:${id}`), ...KEYWORDS.map((id) => `key:${id}`),
    ...Object.keys(ABILITIES).map((id) => `ability:${id}`), ...Object.keys(SHAPES).map((id) => `shape:${id}`),
    ...Object.keys(MODULES).map((id) => `slot:${id}`), 'color', 'rank', 'award', 'price',
  ];
  for (const lang of ['de', 'en']) {
    setLang(lang);
    for (const about of all) {
      const text = explain(about);
      assert.ok(text && !/^(style|key|ability)\.|undefined/.test(text), `${lang} ${about}: ${text}`);
    }
  }
});

test('Im Run nennt der Platz die Belegung', () => {
  setLang('de');
  assert.equal(explain('slot:cornerstone', { used: 2, all: 5 }), 'Belegt sind 2/5 Plätze');
  assert.equal(explain('slot:cornerstone'), 'Belegt einen von 5 Modulplätzen');
});
