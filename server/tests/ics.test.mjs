// Calendar feed endpoints: run like push.test.mjs (copy worker.js to tests/worker.mjs first).
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import worker from './worker.mjs';
let pass = 0, fail = 0; const ok = (n, c) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + n); };
const sql = new DatabaseSync(':memory:'); sql.exec(fs.readFileSync('../schema.sql', 'utf8'));
const stmt = (q, args = []) => ({ bind: (...a) => stmt(q, a), first: async () => sql.prepare(q).get(...args) ?? null,
  all: async () => ({ results: sql.prepare(q).all(...args) }), run: async () => sql.prepare(q).run(...args), _q: q, _a: args });
const env = { DB: { prepare: q => stmt(q), batch: async s => { for (const x of s) sql.prepare(x._q).run(...x._a); } } };
const post = async (path, body) => { const r = await worker.fetch(new Request('https://w.example' + path, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://egiz3095.github.io' }, body: JSON.stringify(body) }), env); return { status: r.status, j: await r.json() }; };
const get = path => worker.fetch(new Request('https://w.example' + path), env);
const token = 'Ab3_-'.repeat(8), cal = 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nSUMMARY:اجتماع\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n';
ok('unknown feed 404', (await get('/ics/' + token + '.ics')).status === 404);
ok('bad token rejected', (await post('/ics/put', { token: 'short', body: cal })).status === 400);
ok('non-calendar body rejected', (await post('/ics/put', { token, body: '<html>' })).status === 400);
ok('put feed', (await post('/ics/put', { token, body: cal })).status === 200);
const r = await get('/ics/' + token + '.ics');
ok('get feed as text/calendar', r.status === 200 && r.headers.get('Content-Type').startsWith('text/calendar') && (await r.text()) === cal);
ok('token not stored in plain text', !JSON.stringify(sql.prepare('SELECT * FROM ics_feeds').all()).includes(token));
ok('wrong token 404', (await get('/ics/' + 'x'.repeat(40) + '.ics')).status === 404);
ok('delete feed', (await post('/ics/delete', { token })).status === 200 && (await get('/ics/' + token + '.ics')).status === 404);
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
