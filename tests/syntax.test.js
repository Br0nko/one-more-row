import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readdirSync } from 'node:fs';
import test from 'node:test';
import { promisify } from 'node:util';

// Dateien mit DOM lädt sonst kein Test. Ein Tippfehler dort ließe die Seite schwarz.
test('Jede Datei der Anzeige lässt sich lesen', async () => {
  const dir = new URL('../src/ui/', import.meta.url);
  const files = readdirSync(dir).filter((name) => name.endsWith('.js'));
  assert.ok(files.length > 20);
  await Promise.all(files.map((name) => promisify(execFile)(process.execPath, ['--check', `src/ui/${name}`], { cwd: new URL('..', import.meta.url) })));
});
