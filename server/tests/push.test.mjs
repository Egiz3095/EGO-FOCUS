import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import ece from 'http_ece';
import worker, { encryptPayload, vapidAuthHeader, b64u, unb64u } from './worker.mjs';
let pass = 0, fail = 0; const ok = (n, c) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + n); };

// Fake browser subscription keys
const ua = crypto.createECDH('prime256v1'); ua.generateKeys();
const p256dh = b64u(ua.getPublicKey()), auth = b64u(crypto.randomBytes(16));
const decrypt = body => ece.decrypt(Buffer.from(body), { version: 'aes128gcm', privateKey: ua, authSecret: Buffer.from(unb64u(auth)) }).toString();

// 1) encryption round trip
const msg = JSON.stringify({ title: 'EGO FOCUS', body: 'حان الآن موعد: مراجعة الفواتير' });
ok('aes128gcm decrypts with http_ece', decrypt(await encryptPayload(msg, p256dh, auth)) === msg);

// 2) D1 shim on node:sqlite
const sql = new DatabaseSync(':memory:'); sql.exec(fs.readFileSync('../schema.sql', 'utf8'));
const stmt = (q, args = []) => ({ bind: (...a) => stmt(q, a), first: async () => sql.prepare(q).get(...args) ?? null,
  all: async () => ({ results: sql.prepare(q).all(...args) }), run: async () => sql.prepare(q).run(...args), _q: q, _a: args });
const env = { DB: { prepare: q => stmt(q), batch: async s => { for (const x of s) sql.prepare(x._q).run(...x._a); } } };

// capture outgoing pushes
const pushes = []; globalThis.fetch = async (url, init) => { pushes.push({ url, init }); return new Response(null, { status: 201 }); };
const call = (path, method = 'GET', body) => worker.fetch(new Request('https://w.example' + path, { method, headers: { 'Content-Type': 'application/json', Origin: 'https://egiz3095.github.io' }, body: body && JSON.stringify(body) }), env);

const v = await (await call('/vapid')).json(); ok('vapid public key 65 bytes', unb64u(v.publicKey).length === 65);
const v2 = await (await call('/vapid')).json(); ok('vapid key stable', v.publicKey === v2.publicKey);
const dev = crypto.randomUUID();
ok('subscribe', (await call('/subscribe', 'POST', { deviceId: dev, subscription: { endpoint: 'https://web.push.apple.com/abc', keys: { p256dh, auth } } })).status === 200);
ok('reject bad id', (await call('/subscribe', 'POST', { deviceId: 'x', subscription: {} })).status === 400);
const now = Date.now();
// 'a|0' is already stored and comes due now (5.7.6: a due reminder is kept, never re-added)
sql.prepare("INSERT INTO reminders (device_id, rid, fire_at, title, body) VALUES (?, 'a|0', ?, 'EGO FOCUS', 'حان الآن موعد: أ')").run(dev, now - 1000);
const r = await (await call('/sync', 'POST', { deviceId: dev, reminders: [
  { id: 'a|0', at: now - 1000, title: 'EGO FOCUS', body: 'حان الآن موعد: أ' },
  { id: 'b|15', at: now + 3600000, title: 'EGO FOCUS', body: 'بعد 15 دقيقة: ب' },
  { id: 'old', at: now - 86400000, title: 'x', body: 'x' } ] })).json();
ok('sync stores valid reminders only (2)', r.stored === 2);
{ // 5.7.3: same list again writes nothing; one change writes one row
  const same = await (await call('/sync', 'POST', { deviceId: dev, reminders: [
    { id: 'a|0', at: now - 1000, title: 'EGO FOCUS', body: 'حان الآن موعد: أ' }, { id: 'b|15', at: now + 3600000, title: 'EGO FOCUS', body: 'بعد 15 دقيقة: ب' }] })).json();
  ok('unchanged list → 0 writes', same.written === 0 && same.stored === 2);
  const one = await (await call('/sync', 'POST', { deviceId: dev, reminders: [
    { id: 'a|0', at: now - 1000, title: 'EGO FOCUS', body: 'حان الآن موعد: أ' }, { id: 'b|15', at: now + 3600000, title: 'EGO FOCUS', body: 'بعد 15 دقيقة: ب (عُدّل)' }] })).json();
  ok('one changed reminder → 1 write', one.written === 1 && one.stored === 2);
  const drop = await (await call('/sync', 'POST', { deviceId: dev, reminders: [{ id: 'a|0', at: now - 1000, title: 'EGO FOCUS', body: 'حان الآن موعد: أ' }, { id: 'b|15', at: now + 3600000, title: 'EGO FOCUS', body: 'بعد 15 دقيقة: ب' }] })).json();
  ok('back to original → 1 write', drop.written === 1);
}
ok('CORS header', (await call('/vapid')).headers.get('Access-Control-Allow-Origin') === 'https://egiz3095.github.io');

// 3) cron sends due reminder only
const waits = []; await worker.scheduled({}, env, { waitUntil: p => waits.push(p) }); await Promise.all(waits);
ok('one push sent', pushes.length === 1 && pushes[0].url === 'https://web.push.apple.com/abc');
const h = pushes[0].init.headers;
ok('push headers', h['Content-Encoding'] === 'aes128gcm' && h.TTL && h.Authorization.startsWith('vapid t='));
ok('push payload decrypts', JSON.parse(decrypt(new Uint8Array(pushes[0].init.body))).body === 'حان الآن موعد: أ');
{ const m = JSON.parse(decrypt(new Uint8Array(pushes[0].init.body))); ok('reminder id sent as «t», no «tag» (old phone workers)', m.t === 'a|0' && !('tag' in m)); }
// verify JWT signature with vapid public key
const [, t] = h.Authorization.match(/t=([^,]+)/); const [hd, cl, sg] = t.split('.');
const pub = await crypto.webcrypto.subtle.importKey('raw', unb64u(v.publicKey), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
ok('VAPID JWT signature valid', await crypto.webcrypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, unb64u(sg), new TextEncoder().encode(hd + '.' + cl)));
ok('JWT aud = push origin', JSON.parse(Buffer.from(unb64u(cl)).toString()).aud === 'https://web.push.apple.com');
ok('sent reminder removed, future kept', sql.prepare('SELECT rid FROM reminders').all().map(x => x.rid).join() === 'b|15');
pushes.length = 0; await worker.scheduled({}, env, { waitUntil: p => waits.push(p) }); await Promise.all(waits);
ok('no duplicate on next cron', pushes.length === 0);
// 5.7.5: the test button reports what the server holds and whether writes work
{
  await call('/sync', 'POST', { deviceId: dev, reminders: [{ id: 'z|0|1', at: Date.now() + 7200000, title: 'EGO FOCUS', body: 'x' }] });
  const t = await (await call('/test', 'POST', { deviceId: dev })).json();
  ok('test reports reminders + write ok', t.ok && t.reminders === 1 && t.next > Date.now() && t.write === 'ok');
  ok('probe row cleaned up', !sql.prepare("SELECT 1 FROM reminders WHERE rid = 'probe'").get());
}
// 5.7.6: a save right at the due time must not remove an unsent reminder, nor re-add a sent one
{
  sql.prepare("DELETE FROM reminders WHERE device_id = ?").run(dev);
  const t0 = Date.now(), R = [{ id: 'race|0|1', at: t0 + 2000, title: 'EGO FOCUS', body: 'حان الآن موعد' }];
  sql.prepare("INSERT INTO reminders (device_id, rid, fire_at, title, body) VALUES (?, 'race|0|1', ?, 'EGO FOCUS', 'حان الآن موعد')").run(dev, t0 + 2000);
  const again = await (await call('/sync', 'POST', { deviceId: dev, reminders: R })).json();
  ok('due-now reminder kept by a save at that moment', again.stored === 1 && again.written === 0);
  pushes.length = 0; const w2 = []; await worker.scheduled({}, env, { waitUntil: p => w2.push(p) }); await Promise.all(w2);
  ok('cron sends it', pushes.length === 1);
  const after = await (await call('/sync', 'POST', { deviceId: dev, reminders: R })).json();
  ok('…and a later save does not add it back', after.stored === 0 && !sql.prepare("SELECT 1 FROM reminders WHERE rid = 'race|0|1'").get());
}
// 5.7.7: scheduler log + scheduled self-test
{
  const t = await (await call('/test', 'POST', { deviceId: dev })).json();
  ok('test reports the last scheduled push for this device', t.last && t.last.status === 201 && t.cron && t.cron.due >= 1 && !t.cron.err);
  const tl = await (await call('/test-later', 'POST', { deviceId: dev })).json();
  ok('scheduled test stored ~1 min ahead', tl.ok && tl.at > Date.now() + 50000);
  await call('/sync', 'POST', { deviceId: dev, reminders: [] });
  ok('a reminder sync does not remove the self-test', !!sql.prepare("SELECT 1 FROM reminders WHERE rid LIKE 'selftest|%'").get());
  sql.prepare("UPDATE reminders SET fire_at = ? WHERE rid LIKE 'selftest|%'").run(Date.now());
  pushes.length = 0; const w3 = []; await worker.scheduled({}, env, { waitUntil: p => w3.push(p) }); await Promise.all(w3);
  ok('cron sends the self-test', pushes.length === 1);
  const real = env.DB; env.DB = { prepare: () => { throw new Error('D1_ERROR: boom'); } };
  const w4 = []; await worker.scheduled({}, env, { waitUntil: p => w4.push(p) }); await Promise.all(w4);
  env.DB = real;
}
// 5.8.3: a changed icon number alone doesn't rewrite far-away reminders
{
  sql.prepare("DELETE FROM reminders WHERE device_id = ?").run(dev);
  const t0 = Date.now(), far = t0 + 2 * 86400000, near = t0 + 3600000;
  await call('/sync', 'POST', { deviceId: dev, reminders: [{ id: 'k|0|1|b3', at: far, title: 'EGO FOCUS', body: 'x' }, { id: 'n|0|1|b3', at: near, title: 'EGO FOCUS', body: 'y' }] });
  const r2 = await (await call('/sync', 'POST', { deviceId: dev, reminders: [{ id: 'k|0|1|b4', at: far, title: 'EGO FOCUS', body: 'x' }, { id: 'n|0|1|b4', at: near, title: 'EGO FOCUS', body: 'y' }] })).json();
  const rids = sql.prepare("SELECT rid FROM reminders WHERE device_id = ? ORDER BY rid").all(dev).map(x => x.rid).join();
  ok('badge-only change: far reminder kept, near one updated (2 writes, not 4)', r2.written === 2 && rids === 'k|0|1|b3,n|0|1|b4');
  sql.prepare("DELETE FROM reminders WHERE device_id = ?").run(dev);
}
// snooze from a notification button (5.6)
{
  const t0 = Date.now();
  await call('/sync', 'POST', { deviceId: dev, reminders: [
    { id: 'task1|0|1', at: t0 + 600000, title: 'EGO FOCUS', body: 'x' }, { id: 'task1|overdue|daily|2', at: t0 + 86400000, title: 'EGO FOCUS', body: 'y' },
    { id: 'task10|0|1', at: t0 + 600000, title: 'EGO FOCUS', body: 'z' }, { id: 'summary|morning|3', at: t0 + 700000, title: 's', body: 's' }] });
  ok('snooze: bad task id rejected', (await call('/snooze', 'POST', { deviceId: dev, task: 'a b' })).status === 400);
  ok('snooze ok', (await call('/snooze', 'POST', { deviceId: dev, task: 'task1', at: t0 + 3600000, title: 'EGO FOCUS', body: 'تذكير' })).status === 200);
  const rows = sql.prepare("SELECT rid, fire_at FROM reminders WHERE device_id = ? ORDER BY rid").all(dev);
  ok('snooze drops only that task (not task10) and adds one', rows.map(x => x.rid).sort().join() === ['summary|morning|3', 'task1|snooze|' + (t0 + 3600000), 'task10|0|1'].sort().join() && rows.some(x => x.fire_at === t0 + 3600000));
  await call('/snooze', 'POST', { deviceId: dev, task: 'task1', at: 0 });
  ok('done: all of that task gone', !sql.prepare("SELECT rid FROM reminders WHERE rid LIKE 'task1|%'").all().length);
}
// 5.11.2: phone + PC on the same sync space share ONE reminders list
{
  globalThis.fetch = async (url, init) => { pushes.push({ url, init }); return new Response(null, { status: 201 }); };
  sql.exec('DELETE FROM reminders; DELETE FROM devices; DELETE FROM device_space;');
  const space = 'ab'.repeat(32), phone = crypto.randomUUID(), pc = crypto.randomUUID(), solo = crypto.randomUUID();
  for (const [d, ep] of [[phone, 'https://web.push.apple.com/p'], [pc, 'https://wns2-par02p.notify.windows.com/w'], [solo, 'https://fcm.googleapis.com/s']])
    await call('/subscribe', 'POST', { deviceId: d, subscription: { endpoint: ep, keys: { p256dh, auth } } });
  const t0 = Date.now();
  // the PC had its own old list before this version
  sql.prepare("INSERT INTO reminders (device_id, rid, fire_at, title, body) VALUES (?, 'old|0', ?, 'EGO FOCUS', 'قديم')").run(pc, t0 + 7200000);
  const morning = [{ id: 'm1|overdue|hourly|' + (t0 + 3600000), at: t0 + 3600000, title: 'EGO FOCUS', body: 'لسه ما اتعملتش: مهمة الصبح' },
                   { id: 'summary|evening|' + (t0 + 5 * 3600000), at: t0 + 5 * 3600000, title: 'ملخص يومك', body: 'أنجزت 0 اليوم، ولسه 9 مهام' }];
  let r = await (await call('/sync', 'POST', { deviceId: pc, space, reminders: morning })).json();
  ok('shared: PC list stored under the space', r.shared === true && sql.prepare("SELECT count(*) c FROM reminders WHERE device_id = ?").get('s:' + space).c === 2);
  ok('shared: PC old personal list removed', sql.prepare("SELECT count(*) c FROM reminders WHERE device_id = ?").get(pc).c === 0);
  // the phone postpones the task and finishes others → its list replaces the shared one
  const later = [{ id: 'summary|evening|' + (t0 + 5 * 3600000), at: t0 + 5 * 3600000, title: 'ملخص يومك', body: 'أنجزت 6 اليوم وخلصت كل حاجة. أحسنت!' }];
  r = await (await call('/sync', 'POST', { deviceId: phone, space, reminders: later })).json();
  const rows = sql.prepare("SELECT rid, body FROM reminders WHERE device_id = ?").all('s:' + space);
  ok('shared: postponing on the phone cancels the overdue chain for the PC too', !rows.some(x => x.rid.startsWith('m1|')));
  ok('shared: evening summary updated for both', rows.length === 1 && rows[0].body.includes('أنجزت 6'));
  // when due, it goes to BOTH devices, once each, and is then deleted
  pushes.length = 0;
  sql.prepare('UPDATE reminders SET fire_at = ? WHERE device_id = ?').run(Date.now() - 1000, 's:' + space);
  const w = []; await worker.scheduled({}, env, { waitUntil: p => w.push(p) }); await Promise.all(w);
  const hosts = pushes.map(p => new URL(p.url).hostname).sort();
  ok('shared: sent to phone and PC (2 pushes)', pushes.length === 2 && hosts.some(h => /apple/.test(h)) && hosts.some(h => /windows/.test(h)));
  ok('shared: deleted after sending', sql.prepare("SELECT count(*) c FROM reminders WHERE device_id = ?").get('s:' + space).c === 0);
  // a device without sync keeps its own list, untouched by the space
  await call('/sync', 'POST', { deviceId: solo, reminders: [{ id: 's1|0', at: t0 + 3600000, title: 'EGO FOCUS', body: 'خاص' }] });
  ok('shared: device without sync keeps its own list', sql.prepare("SELECT count(*) c FROM reminders WHERE device_id = ?").get(solo).c === 1);
  // a notification button (snooze) from the PC acts on the shared list, without sending the space
  await call('/sync', 'POST', { deviceId: phone, space, reminders: [{ id: 'kk11|0|' + (t0 + 3600000), at: t0 + 3600000, title: 'EGO FOCUS', body: 'ك' }, { id: 'kk11|15|' + (t0 + 3600000), at: t0 + 2700000, title: 'EGO FOCUS', body: 'ك' }] });
  await call('/snooze', 'POST', { deviceId: pc, task: 'kk11' });
  ok('shared: «تم» on the PC clears that task for the phone too', sql.prepare("SELECT count(*) c FROM reminders WHERE device_id = ? AND rid LIKE 'kk11|%'").get('s:' + space).c === 0);
  // test endpoint reports the shared count
  await call('/sync', 'POST', { deviceId: phone, space, reminders: [{ id: 'z|0', at: t0 + 3600000, title: 'EGO FOCUS', body: 'z' }] });
  const tr = await (await call('/test', 'POST', { deviceId: pc })).json();
  ok('shared: /test counts the shared list', tr.shared === true && tr.reminders === 1);
  // unsubscribing a device removes its link, not the shared list
  await call('/unsubscribe', 'POST', { deviceId: pc });
  ok('shared: unsubscribe drops the link only', !sql.prepare('SELECT 1 FROM device_space WHERE device_id = ?').get(pc) && sql.prepare("SELECT count(*) c FROM reminders WHERE device_id = ?").get('s:' + space).c === 1);
}
// 410 Gone removes device
globalThis.fetch = async () => new Response(null, { status: 410 });
sql.prepare('UPDATE reminders SET fire_at = ?').run(Date.now() - 1000);
await worker.scheduled({}, env, { waitUntil: p => waits.push(p) }); await Promise.all(waits);
ok('expired subscription cleaned up', sql.prepare('SELECT count(*) c FROM devices').get().c === 0);
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
