import assert from 'node:assert/strict';
import test from 'node:test';
import { readIndex, withNumber, withVersions } from '../tools/version.mjs';

test('Die Versionsnummern in index.html passen zu den Dateien', () => {
  const html = readIndex();
  assert.ok(html === withVersions(html), 'Bitte ausführen: node tools/version.mjs');
});

test('Die Importkarte steht vor dem ersten Modul und nennt jede Datei relativ', () => {
  const html = readIndex();
  assert.ok(html.indexOf('type="importmap"') < html.indexOf('type="module"'));
  const { imports } = JSON.parse(/<script type="importmap">([\s\S]*?)<\/script>/.exec(html)[1]);
  for (const [from, to] of Object.entries(imports)) {
    assert.match(from, /^\.\/src\/.+\.js$/);
    assert.equal(to.replace(/\?v=[0-9a-f]{8}$/, ''), from);
  }
  assert.equal(html.includes(`src="${imports['./src/ui/main.js'].slice(2)}"`), true);
});

test('Die Version zählt je Veröffentlichung einmal hoch, klein an dritter, groß an zweiter Stelle', () => {
  const page = (n, text) => `<meta name="version" content="${n}">${text}`;
  const old = page('1.0.6', 'alt');
  assert.equal(withNumber(old, old), old);
  assert.equal(withNumber(old, old, true), old);
  assert.equal(withNumber(page('1.0.6', 'neu'), old), page('1.0.7', 'neu'));
  assert.equal(withNumber(page('1.0.7', 'neuer'), old), page('1.0.7', 'neuer'));
  assert.equal(withNumber(page('1.0.7', 'neu'), old, true), page('1.1.0', 'neu'));
  assert.equal(withNumber(page('1.1.0', 'neuer'), old), page('1.1.0', 'neuer'));
  assert.equal(withNumber(page('1.0.7', 'alt'), old), old);
  assert.equal(withNumber(page('1.0.9', 'neu'), page('1.0.9', 'alt')), page('1.0.10', 'neu'));
  assert.match(readIndex(), /<meta name="version" content="\d+\.\d+\.\d+">/);
});
