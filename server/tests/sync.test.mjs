// Encrypted sync endpoints: run like push.test.mjs (copy worker.js to tests/worker.mjs first).
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import worker from './worker.mjs';
let pass = 0, fail = 0; const ok = (n, c) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + n); };

const sql = new DatabaseSync(':memory:'); sql.exec(fs.readFileSync('../schema.sql', 'utf8'));
const stmt = (q, args = []) => ({ bind: (...a) => stmt(q, a), first: async () => sql.prepare(q).get(...args) ?? null,
  all: async () => ({ results: sql.prepare(q).all(...args) }), run: async () => sql.prepare(q).run(...args), _q: q, _a: args });
// D1 batches are transactions.
const env = { DB: { prepare: q => stmt(q), batch: async s => { sql.exec('BEGIN'); try { for (const x of s) sql.prepare(x._q).run(...x._a); sql.exec('COMMIT'); } catch (e) { sql.exec('ROLLBACK'); throw e; } } } };
const call = async (path, body) => { const r = await worker.fetch(new Request('https://w.example' + path, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://egiz3095.github.io' }, body: JSON.stringify(body) }), env); return { status: r.status, j: await r.json() }; };
const space = 'a'.repeat(64), other = 'b'.repeat(64);

ok('rejects bad space', (await call('/sync/pull', { space: 'xyz' })).status === 400);
let r = await call('/sync/pull', { space, since: 0 });
ok('empty space pulls nothing', r.status === 200 && r.j.items.length === 0 && r.j.cursor === 0 && typeof r.j.now === 'number');

r = await call('/sync/push', { space, items: [{ k: 't:1', ts: 1000, data: 'CIPHER1' }, { k: 'n:2', ts: 1000, data: 'CIPHER2' }, { k: 's', ts: 1000, data: 'S' }] });
ok('push ok', r.status === 200 && r.j.ok);
r = await call('/sync/pull', { space, since: 0 });
ok('pull returns 3 in seq order', r.j.items.map(x => x.k).join() === 't:1,n:2,s' && r.j.cursor === 3);
const c1 = r.j.cursor;

// Last write wins: older ts is ignored, newer replaces.
await call('/sync/push', { space, items: [{ k: 't:1', ts: 500, data: 'OLD' }] });
r = await call('/sync/pull', { space, since: 0 });
ok('older write ignored', r.j.items.find(x => x.k === 't:1').data === 'CIPHER1');
ok('ignored write does not bump seq', (await call('/sync/pull', { space, since: c1 })).j.items.length === 0);
await call('/sync/push', { space, items: [{ k: 't:1', ts: 2000, data: 'NEW' }] });
r = await call('/sync/pull', { space, since: c1 });
ok('newer write delivered after cursor', r.j.items.length === 1 && r.j.items[0].data === 'NEW');

// Tombstones
await call('/sync/push', { space, items: [{ k: 'n:2', ts: 3000, del: true }] });
r = await call('/sync/pull', { space, since: r.j.cursor });
ok('tombstone delivered', r.j.items.length === 1 && r.j.items[0].del === true && r.j.items[0].data === '');

// Isolation between spaces
ok('other space empty', (await call('/sync/pull', { space: other, since: 0 })).j.items.length === 0);

// Validation and limits
ok('bad key rejected', (await call('/sync/push', { space, items: [{ k: 'DROP TABLE', ts: 1, data: 'x' }] })).status === 400);
ok('empty data rejected', (await call('/sync/push', { space, items: [{ k: 't:9', ts: 1 }] })).status === 400);
ok('too many items rejected', (await call('/sync/push', { space, items: Array.from({ length: 41 }, (_, i) => ({ k: 't:' + i, ts: 1, data: 'x' })) })).status === 413);
ok('huge item rejected', (await call('/sync/push', { space, items: [{ k: 'p:big', ts: 1, data: 'x'.repeat(2000000) }] })).status === 413);
ok('bad batch writes nothing', sql.prepare("SELECT count(*) c FROM sync_items WHERE k = 't:9'").get().c === 0);
await call('/sync/push', { space, items: [{ k: 't:future', ts: Date.now() + 86400000, data: 'F' }] });
ok('future client clock clamped', sql.prepare("SELECT ts FROM sync_items WHERE k = 't:future'").get().ts <= Date.now() + 60000);

// Paging: many items come back across pages with no gaps or repeats.
for (let b = 0; b < 12; b++) await call('/sync/push', { space: other, items: Array.from({ length: 40 }, (_, i) => ({ k: 'e:' + (b * 40 + i), ts: 10, data: 'D' + (b * 40 + i) })) });
let since = 0, seen = new Set(), pages = 0, dup = false;
for (;;) { const p = (await call('/sync/pull', { space: other, since })).j; pages++; p.items.forEach(x => { if (seen.has(x.k)) dup = true; seen.add(x.k); }); since = p.cursor; if (!p.more) break; }
ok('480 items paged without gaps', seen.size === 480 && !dup && pages >= 2);
ok('space byte counter tracks size', sql.prepare('SELECT bytes FROM sync_spaces WHERE space = ?').get(other).bytes > 0);
ok('CORS on sync', (await worker.fetch(new Request('https://w.example/sync/pull', { method: 'OPTIONS', headers: { Origin: 'https://egiz3095.github.io' } }), env)).headers.get('Access-Control-Allow-Origin') === 'https://egiz3095.github.io');

console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
