import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { DatabaseSync } from 'node:sqlite';

const ROOT = path.resolve(import.meta.dirname, '..');
const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || '127.0.0.1';
const DB_DIR = path.join(ROOT, '.data');
const DB_PATH = process.env.STOCKFOLIO_DB || path.join(DB_DIR, 'stockfolio.sqlite');

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
const rawDb = new DatabaseSync(DB_PATH);
rawDb.exec('PRAGMA journal_mode = WAL');
rawDb.exec('CREATE TABLE IF NOT EXISTS _migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL)');
for (const f of fs.readdirSync(path.join(ROOT, 'drizzle')).filter(x => x.endsWith('.sql')).sort()) {
  const done = rawDb.prepare('SELECT 1 FROM _migrations WHERE name = ?').get(f);
  if (!done) {
    rawDb.exec(fs.readFileSync(path.join(ROOT, 'drizzle', f), 'utf8'));
    rawDb.prepare('INSERT INTO _migrations(name, applied_at) VALUES(?, ?)').run(f, new Date().toISOString());
  }
}

function makeStmt(sql, params) {
  return {
    bind: (...vals) => makeStmt(sql, vals),
    async run() {
      const info = rawDb.prepare(sql).run(...params);
      return { meta: { changes: info.changes } };
    },
    async all() {
      return { results: rawDb.prepare(sql).all(...params) };
    }
  };
}

const DB = {
  prepare: sql => makeStmt(sql, []),
  async batch(stmts) {
    rawDb.exec('BEGIN');
    try {
      const out = [];
      for (const s of stmts) out.push(await s.run());
      rawDb.exec('COMMIT');
      return out;
    } catch (e) {
      rawDb.exec('ROLLBACK');
      throw e;
    }
  }
};

// Build BASE metadata from web/data.js + web/research.js just like scripts/build.mjs
const dataJs = fs.readFileSync(path.join(ROOT, 'web/data.js'), 'utf8');
const researchJs = fs.readFileSync(path.join(ROOT, 'web/research.js'), 'utf8');
const BASE = {};
for (const m of ['kr', 'us']) {
  const { db, market } = vm.runInNewContext(dataJs + ';({db,market})', {
    location: { search: '?market=' + m },
    URLSearchParams
  });
  const list = m === 'us'
    ? Object.keys(db)
    : JSON.parse(researchJs.match(/const listKR=(\[[^\]]+\])/)[1].replaceAll("'", '"'));
  BASE[m] = {
    list,
    known: Object.fromEntries(
      Object.entries(db).map(([t, b]) => [
        t,
        { t: market[t].at(-1).t, q: b.rows.at(-1).date, keys: Object.keys(b.rows.at(-1)) }
      ])
    )
  };
}

const workerCode = 'const BASE=' + JSON.stringify(BASE) + ';\nconst ASSETS={};\n' +
  fs.readFileSync(path.join(ROOT, 'worker/index.js'), 'utf8');
const workerMod = await import('data:text/javascript;base64,' + Buffer.from(workerCode).toString('base64'));

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

const env = {
  DB,
  ALLOW_OPEN_ACCESS: process.env.ALLOW_OPEN_ACCESS ?? '1',
  ...(process.env.ADMIN_TOKEN ? { ADMIN_TOKEN: process.env.ADMIN_TOKEN } : {}),
  ...(process.env.AUTH_TOKEN ? { AUTH_TOKEN: process.env.AUTH_TOKEN } : {}),
  ...(process.env.AUTOMATION_TOKEN ? { AUTOMATION_TOKEN: process.env.AUTOMATION_TOKEN } : {})
};

const server = http.createServer(async (req, res) => {
  try {
    const reqUrl = new URL(req.url || '/', `http://${req.headers.host || `${HOST}:${PORT}`}`);
    const pathname = reqUrl.pathname === '/' ? '/index.html' : reqUrl.pathname;

    if (pathname.startsWith('/api/')) {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const bodyBuf = chunks.length ? Buffer.concat(chunks) : undefined;
      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) {
        if (v !== undefined) headers.set(k, Array.isArray(v) ? v.join(', ') : v);
      }
      const webReq = new Request(reqUrl.toString(), {
        method: req.method,
        headers,
        body: req.method === 'GET' || req.method === 'HEAD' ? undefined : bodyBuf
      });
      const webRes = await workerMod.default.fetch(webReq, env);
      res.statusCode = webRes.status;
      webRes.headers.forEach((v, k) => res.setHeader(k, v));
      const buf = Buffer.from(await webRes.arrayBuffer());
      res.end(buf);
      return;
    }

    const safePath = path.normalize(pathname).replace(/^(\.\.[/\\])+/, '');
    const filePath = path.join(ROOT, 'web', safePath);
    if (!filePath.startsWith(path.join(ROOT, 'web')) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      res.statusCode = 404;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ error: 'Not found' }));
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    res.statusCode = 200;
    res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    fs.createReadStream(filePath).pipe(res);
  } catch (err) {
    console.error('Server error:', err);
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'Internal server error' }));
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Stockfolio local server running at http://${HOST}:${PORT}`);
  console.log(`SQLite DB: ${DB_PATH}`);
});
