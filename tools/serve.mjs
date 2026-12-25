// Yerel oyun sunucusu. no-store: tarayıcı eski modülleri önbellekten açmasın.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url))), PORT = Number(process.env.PORT ?? 8080);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json', '.css': 'text/css', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };

http.createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(req.url.split('?')[0]), file = join(ROOT, path.endsWith('/') ? path + 'index.html' : path);
    if (!file.startsWith(ROOT + sep)) throw new Error('kök dışı');
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' }).end(body);
  } catch { res.writeHead(404, { 'Cache-Control': 'no-store' }).end('Bulunamadı'); }
}).on('error', (e) => {
  console.error(e.code === 'EADDRINUSE' ? `${PORT} portu dolu: açık kalmış eski sunucuyu kapatıp yeniden dene.` : e);
  process.exit(1);
}).listen(PORT, () => console.log(`Oyun: http://localhost:${PORT}`));
