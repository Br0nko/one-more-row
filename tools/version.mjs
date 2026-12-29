// Gibt jeder Spieldatei eine Versionsnummer aus ihrem Inhalt. Vor jedem Veröffentlichen ausführen:
//   node tools/version.mjs           kleine Änderung, 1.0.6 → 1.0.7
//   node tools/version.mjs --gross   große Änderung, 1.0.6 → 1.1.0
// GitHub Pages lässt Browser Dateien 10 Minuten zwischenspeichern. Ohne Nummern mischen sie danach alte und neue.
// Die Nummern stehen nur in index.html, die Importe in den Modulen leitet dort eine Importkarte um.
// Dazu zählt es die Version des Spiels hoch, die in den Optionen steht, ausgehend vom letzten Commit.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');

function versionOf(path) {
  // Zeilenenden zählen nicht, Git kann sie je nach Rechner ändern
  const hash = createHash('sha256').update(read(path).replaceAll('\r\n', '\n')).digest('hex');
  return `${path}?v=${hash.slice(0, 8)}`;
}

const modules = () => readdirSync(new URL('src/', root), { recursive: true })
  .map((name) => `src/${name.replaceAll('\\', '/')}`).filter((path) => path.endsWith('.js')).sort();

/** index.html mit den Nummern zum jetzigen Stand der Dateien. */
export function withVersions(html) {
  const lines = modules().map((path) => `    "./${path}": "./${versionOf(path)}"`);
  const map = `<script type="importmap">\n  { "imports": {\n${lines.join(',\n')}\n  } }\n  </script>`;
  const swap = (text, pattern, next) => {
    if (!pattern.test(text)) throw new Error(`Nicht in index.html gefunden: ${pattern}`);
    return text.replace(pattern, () => next);
  };
  let out = swap(html, /<script type="importmap">[\s\S]*?<\/script>/, map);
  out = swap(out, /css\/style\.css(\?v=\w+)?/, versionOf('css/style.css'));
  return swap(out, /src="src\/ui\/main\.js(\?v=\w+)?"/, `src="${versionOf('src/ui/main.js')}"`);
}

const VERSION = /(<meta name="version" content=")(\d+\.\d+\.\d+)(">)/;

/**
 * Zählt gegenüber dem letzten Commit hoch, sobald sich etwas geändert hat, auch bei mehrfachem Aufruf nur einmal.
 * Kleine Änderung: 1.0.6 → 1.0.7, große (big): 1.0.6 → 1.1.0. Ein schon höherer Stand bleibt stehen.
 */
export function withNumber(html, committed, big = false) {
  const last = VERSION.exec(committed)?.[2];
  if (!last) return html;
  const as = (n) => html.replace(VERSION, (_, a, __, b) => a + n + b);
  if (as(last) === committed) return as(last);
  const [major, minor, patch] = last.split('.').map(Number);
  if (big) return as(`${major}.${minor + 1}.0`);
  return VERSION.exec(html)[2] === last ? as(`${major}.${minor}.${patch + 1}`) : html;
}

function committedIndex() {
  try {
    return execFileSync('git', ['show', 'HEAD:index.html'], { cwd: fileURLToPath(root), encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).replaceAll('\r\n', '\n');
  } catch { return null; } // ohne Git bleibt die Nummer, wie sie ist
}

export const readIndex = () => read('index.html').replaceAll('\r\n', '\n');

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const before = readIndex();
  const stamped = withVersions(before);
  const committed = committedIndex();
  const after = committed === null ? stamped : withNumber(stamped, committed, process.argv.includes('--gross'));
  if (after !== before) writeFileSync(fileURLToPath(new URL('index.html', root)), after);
  console.log(after === before ? 'Versionsnummern sind aktuell' : 'Versionsnummern erneuert', `(Version ${VERSION.exec(after)?.[2]})`);
}
