// Kleiner Server zum lokalen Spielen, ohne Abhängigkeiten.
//   node tools/serve.mjs          nur dieser Rechner
//   node tools/serve.mjs --lan    auch andere Geräte im selben WLAN
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { extname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
let port = Number(process.env.PORT) || 8080;
const lan = process.argv.includes('--lan');
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
};

const server = createServer(async (req, res) => {
  try {
    let path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (path.endsWith('/')) path += 'index.html';
    const file = join(root, path);
    const inside = relative(root, file);
    const type = TYPES[extname(file)];
    if (!type || inside.split(sep).some((part) => part.startsWith('.'))) throw new Error('not found');
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' }).end(body);
  } catch {
    res.writeHead(404).end('404');
  }
});

const listen = () => server.listen(port, lan ? '0.0.0.0' : '127.0.0.1');
server.on('error', (error) => {
  if (error.code !== 'EADDRINUSE') throw error;
  console.log(`Port ${port} ist belegt, versuche ${port + 1} …`);
  port += 1;
  listen();
});
server.on('listening', () => {
  console.log(`http://localhost:${port}`);
  if (!lan) return;
  for (const { family, internal, address } of Object.values(networkInterfaces()).flat()) {
    if (family === 'IPv4' && !internal) console.log(`http://${address}:${port}`);
  }
});
listen();
