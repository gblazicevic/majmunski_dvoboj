// Majmunski dvoboj - mali lokalni server bez ikakvih vanjskih paketa.
// Pokretanje:  npm start   (ili: node server.js)
// Zatim otvori http://localhost:3000 u pregledniku.

const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');
const SCORE_FILE = path.join(__dirname, 'score.json');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
};

function sendJson(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
}

function handleApi(req, res) {
  if (req.method === 'GET') {
    fs.readFile(SCORE_FILE, 'utf8', (err, data) => {
      if (err) return sendJson(res, 200, 'null'); // još nema spremljene runde
      sendJson(res, 200, data);
    });
    return;
  }

  if (req.method === 'POST') {
    let body = '';
    req.on('data', chunk => {
      body += chunk;
      if (body.length > 5 * 1024 * 1024) { // zaštita od prevelikog zahtjeva
        sendJson(res, 413, { error: 'Prevelik zahtjev' });
        req.destroy();
      }
    });
    req.on('end', () => {
      let state;
      try { state = JSON.parse(body); } catch (e) { return sendJson(res, 400, { error: 'Neispravan JSON' }); }
      // Atomsko spremanje: prvo u privremenu datoteku pa preimenuj
      const tmp = SCORE_FILE + '.tmp';
      fs.writeFile(tmp, JSON.stringify(state, null, 2), err => {
        if (err) return sendJson(res, 500, { error: 'Spremanje nije uspjelo' });
        fs.rename(tmp, SCORE_FILE, err2 => {
          if (err2) return sendJson(res, 500, { error: 'Spremanje nije uspjelo' });
          sendJson(res, 200, { ok: true });
        });
      });
    });
    return;
  }

  if (req.method === 'DELETE') {
    fs.unlink(SCORE_FILE, () => sendJson(res, 200, { ok: true }));
    return;
  }

  sendJson(res, 405, { error: 'Metoda nije dozvoljena' });
}

function handleStatic(req, res, pathname) {
  let rel;
  try { rel = decodeURIComponent(pathname); } catch (e) { res.writeHead(400); return res.end(); }
  if (rel === '/') rel = '/index.html';
  const file = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!file.startsWith(PUBLIC_DIR + path.sep)) { res.writeHead(403); return res.end('Zabranjeno'); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Nije pronađeno'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(data);
  });
}

// Popis zvučnih datoteka u public/audio, da igra ne traži one koje ne postoje
function listAudio(dir, base, out) {
  let entries = [];
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return out; }
  for (const e of entries) {
    const rel = base + '/' + e.name;
    if (e.isDirectory()) listAudio(path.join(dir, e.name), rel, out);
    else if (/\.(mp3|wav|ogg)$/i.test(e.name)) out.push(rel.slice(1));
  }
  return out;
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/api/state') return handleApi(req, res);
  if (url.pathname === '/api/audio') return sendJson(res, 200, listAudio(path.join(PUBLIC_DIR, 'audio'), '/audio', []));
  handleStatic(req, res, url.pathname);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log('');
  console.log('  🐒🍌  Majmunski dvoboj radi!');
  console.log(`  Otvori u pregledniku:  http://localhost:${PORT}`);
  console.log(`  Stanje runde se sprema u: ${SCORE_FILE}`);
  console.log('  Za gašenje pritisni Ctrl+C');
  console.log('');
});
