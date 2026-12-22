// Local stand-in for the Cloudflare Worker: the real worker.js on node:sqlite.
// Usage: node --experimental-sqlite sync_server.mjs <port> <path-to-worker.mjs> <schema.sql>
import http from 'node:http';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
const [port, workerPath, schemaPath] = process.argv.slice(2);
const worker = (await import(workerPath)).default;
const sql = new DatabaseSync(':memory:'); sql.exec(fs.readFileSync(schemaPath, 'utf8'));
const stmt = (q, args = []) => ({ bind: (...a) => stmt(q, a), first: async () => sql.prepare(q).get(...args) ?? null,
  all: async () => ({ results: sql.prepare(q).all(...args) }), run: async () => sql.prepare(q).run(...args), _q: q, _a: args });
const env = { EXTRA_ORIGINS: 'http://127.0.0.1:8771', DB: { prepare: q => stmt(q),
  batch: async s => { sql.exec('BEGIN'); try { for (const x of s) sql.prepare(x._q).run(...x._a); sql.exec('COMMIT'); } catch (e) { sql.exec('ROLLBACK'); throw e; } } } };
http.createServer(async (req, res) => {
  if (req.url === '/__dump') { res.end(JSON.stringify(sql.prepare('SELECT k, del, data FROM sync_items').all())); return; }
  const chunks = []; for await (const c of req) chunks.push(c);
  const r = await worker.fetch(new Request('http://127.0.0.1:' + port + req.url, { method: req.method, headers: req.headers, body: ['GET', 'HEAD', 'OPTIONS'].includes(req.method) ? undefined : Buffer.concat(chunks) }), env);
  res.writeHead(r.status, Object.fromEntries(r.headers)); res.end(Buffer.from(await r.arrayBuffer()));
}).listen(+port, () => console.log('ready'));
