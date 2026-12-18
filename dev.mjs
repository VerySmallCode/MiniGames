// Local preview only. Run with node dev.mjs and stop with Ctrl+C.
import { watch } from 'node:fs';
import { readFile, realpath } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const host = '127.0.0.1';
const port = 8000;
const preview = `http://${host}:${port}/`;
console.log('Starting VerySmallGames preview...');
const root = await realpath(fileURLToPath(new URL('.', import.meta.url)));
const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript',
  '.mjs': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.wav': 'audio/wav'
};
const previewGames = ['snake','quick-draw','big-snake','ink-tide','mini-cars'];
const clients = new Set();
let revision = Date.now();
let timer;

function isAsset(name) {
  return name !== 'dev.mjs' && types[extname(name)] &&
    !name.split(/[\\/]/).some(part => part.startsWith('.') || part === 'node_modules');
}

function printLinks() {
  console.log(`  Live preview     ${preview}`);
  console.log(`  Manual refresh   ${preview}?manual`);
  for (const id of previewGames) {
    console.log(`  ${id==='snake'?'Four players ':id==='mini-cars'?'Six players  ':'Eight players'}    ${preview}?preview=${id}`);
  }
}

function onChange(_, name) {
  if (!name || !isAsset(name)) return;
  clearTimeout(timer);
  timer = setTimeout(() => {
    revision = Date.now();
    for (const client of clients) client.write(`data: ${revision}\n\n`);
  }, 150);
}

const server = createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.headers.host !== `${host}:${port}` || req.method !== 'GET') {
    res.writeHead(403).end();
    return;
  }
  try {
    const url = new URL(req.url, preview);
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
    if (name === 'index.html' && previewGames.includes(url.searchParams.get('preview'))) {
      const scripts = '<script src="preview/scenes.js"></script><script src="preview/controls.js"></script>';
      body = body.toString().replace('</body>',scripts + '</body>');
    }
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
});

server.on('error', async error => {
  if (error.code !== 'EADDRINUSE') throw error;
  const html = await fetch(preview, { redirect: 'error', signal: AbortSignal.timeout(2000) })
    .then(response => response.ok ? response.text() : '')
    .catch(() => '');
  if (html.includes('<title>VerySmallGames</title>') && html.includes("new EventSource('/_reload')")) {
    console.log('VerySmallGames is already running.');
    printLinks();
    return;
  }
  console.error(`Port ${port} is busy. Stop the service using it and try again.`);
  process.exitCode = 1;
});

server.listen(port, host, () => {
  watch(root, { recursive: true }, onChange);
  printLinks();
  console.log('Ctrl+click a link in VS Code to open it. Press Ctrl+C to stop the server.');
});
