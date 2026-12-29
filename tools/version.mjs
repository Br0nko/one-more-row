// Gibt jeder Spieldatei eine Versionsnummer aus ihrem Inhalt. Vor jedem Veröffentlichen ausführen:
//   node tools/version.mjs
// GitHub Pages lässt Browser Dateien 10 Minuten zwischenspeichern. Ohne Nummern mischen sie danach alte und neue.
// Die Nummern stehen nur in index.html, die Importe in den Modulen leitet dort eine Importkarte um.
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

export const readIndex = () => read('index.html').replaceAll('\r\n', '\n');

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const before = readIndex();
  const after = withVersions(before);
  if (after !== before) writeFileSync(fileURLToPath(new URL('index.html', root)), after);
  console.log(after === before ? 'Versionsnummern sind aktuell' : 'Versionsnummern erneuert');
}
