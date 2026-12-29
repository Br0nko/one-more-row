import assert from 'node:assert/strict';
import test from 'node:test';
import { readIndex, withVersions } from '../tools/version.mjs';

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
