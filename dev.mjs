// Local preview only. Run with node dev.mjs and stop with Ctrl+C.
import { watch } from 'node:fs';
import { readFile, realpath } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = await realpath(fileURLToPath(new URL('.', import.meta.url)));
const host = '127.0.0.1';
const port = 8000;
const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript',
  '.mjs': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.wav': 'audio/wav'
};
const clients = new Set();
let revision = Date.now();
let timer;

function isAsset(name) {
  return name !== 'dev.mjs' && types[extname(name)] &&
    !name.split(/[\\/]/).some(part => part.startsWith('.') || part === 'node_modules');
}

watch(root, { recursive: true }, (_, name) => {
  if (!name || !isAsset(name)) return;
  clearTimeout(timer);
  timer = setTimeout(() => {
    revision = Date.now();
    for (const client of clients) client.write(`data: ${revision}\n\n`);
  }, 150);
});

createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.headers.host !== `${host}:${port}` || req.method !== 'GET') {
    res.writeHead(403).end();
    return;
  }
  try {
    const url = new URL(req.url, `http://${host}:${port}`);
    if (url.pathname === '/_reload') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      res.write(`data: ${revision}\n\n`);
      clients.add(res);
      res.on('close', () => clients.delete(res));
      return;
    }

    const name = decodeURIComponent(url.pathname.slice(1)) || 'index.html';
    if (!isAsset(name) || /[:\\]/.test(name)) return res.writeHead(404).end();
    const file = await realpath(resolve(root, name));
    if (!file.startsWith(root + sep)) return res.writeHead(404).end();
    const version = revision;
    let body = await readFile(file);
    if (name.endsWith('.html') && !url.searchParams.has('manual')) {
      const reload = `<script>
        new EventSource('/_reload').onmessage = event => {
          if (event.data !== '${version}') location.reload();
        };
      </script>`;
      body = body.toString().replace('</body>', reload + '</body>');
    }
    res.writeHead(200, { 'Content-Type': types[extname(name)] });
    res.end(body);
  } catch {
    res.writeHead(404).end();
  }
}).listen(port, host, () => console.log(`MiniGames preview at http://${host}:${port}/`));
