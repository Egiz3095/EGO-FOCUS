/* EGO FOCUS push server — Cloudflare Worker + D1.
 * Stores only: a device id, the browser's push subscription, and upcoming reminder times
 * (with the task title only if the user allowed it). A cron runs every minute and sends
 * due reminders with standard Web Push (VAPID + aes128gcm), using WebCrypto only. */

const ALLOWED_ORIGINS = ['https://egiz3095.github.io'];
// Sync limits (per space = one person's devices sharing one sync code).
const SYNC = { MAX_ITEM: 1900000, MAX_SPACE: 300 * 1024 * 1024, MAX_PUSH: 40, PAGE_BYTES: 3 * 1024 * 1024, PAGE_ITEMS: 400 };
const validSpace = s => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s);
const validKey = k => typeof k === 'string' && /^[a-z]{1,3}(:[A-Za-z0-9_.-]{1,80})?$/.test(k);
const MAX_REMINDERS = 300;
const enc = new TextEncoder();

// ---------- base64url ----------
export function b64u(bytes) {
  let s = ''; const b = new Uint8Array(bytes);
  for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function unb64u(str) {
  const s = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const bin = atob(s); const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
const concat = (...arrs) => { const n = arrs.reduce((a, b) => a + b.length, 0); const o = new Uint8Array(n); let p = 0; for (const a of arrs) { o.set(a, p); p += a.length; } return o; };

// ---------- VAPID keys (generated once, kept in D1) ----------
async function getVapid(env) {
  const row = await env.DB.prepare('SELECT v FROM config WHERE k = ?').bind('vapid').first();
  if (row) return JSON.parse(row.v);
  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const jwk = await crypto.subtle.exportKey('jwk', kp.privateKey);
  const pub = new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey));
  const vapid = { jwk, publicKey: b64u(pub) };
  await env.DB.prepare('INSERT OR IGNORE INTO config (k, v) VALUES (?, ?)').bind('vapid', JSON.stringify(vapid)).run();
  const again = await env.DB.prepare('SELECT v FROM config WHERE k = ?').bind('vapid').first();
  return JSON.parse(again.v);
}

export async function vapidAuthHeader(endpoint, vapid, subject) {
  const aud = new URL(endpoint).origin;
  const header = b64u(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = b64u(enc.encode(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject })));
  const key = await crypto.subtle.importKey('jwk', vapid.jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(header + '.' + claims)));
  return `vapid t=${header}.${claims}.${b64u(sig)}, k=${vapid.publicKey}`;
}

// ---------- RFC 8291 payload encryption (aes128gcm) ----------
async function hkdf(salt, ikm, info, length) {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8));
}

export async function encryptPayload(payload, p256dhB64, authB64, saltOverride, localKeysOverride) {
  const uaPublic = unb64u(p256dhB64), authSecret = unb64u(authB64);
  const local = localKeysOverride || await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', local.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, local.privateKey, 256));
  const ikm = await hkdf(authSecret, shared, concat(enc.encode('WebPush: info\0'), uaPublic, asPublic), 32);
  const salt = saltOverride || crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const aes = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const plain = concat(enc.encode(payload), new Uint8Array([2]));
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aes, plain));
  const rs = new Uint8Array([0, 0, 0x10, 0]); // 4096
  return concat(salt, rs, new Uint8Array([asPublic.length]), asPublic, cipher);
}

async function sendPush(env, vapid, device, message) {
  const body = await encryptPayload(JSON.stringify(message), device.p256dh, device.auth);
  const auth = await vapidAuthHeader(device.endpoint, vapid, env.VAPID_SUBJECT || 'https://egiz3095.github.io/EGO-FOCUS/web/');
  const res = await fetch(device.endpoint, {
    method: 'POST',
    headers: { 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '3600', Urgency: 'high', Authorization: auth },
    body
  });
  return res.status;
}

// ---------- HTTP API ----------
let extraOrigins = [];
function cors(req) {
  const origin = req.headers.get('Origin') || '';
  const allowed = ALLOWED_ORIGINS.includes(origin) || extraOrigins.includes(origin);
  return {
    'Access-Control-Allow-Origin': allowed ? origin : ALLOWED_ORIGINS[0],
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400', Vary: 'Origin'
  };
}
const json = (req, data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', ...cors(req) } });
const validId = id => typeof id === 'string' && /^[A-Za-z0-9-]{16,64}$/.test(id);

// ---------- Encrypted sync ----------
// Items are opaque ciphertext keyed by "kind:id". ts is the client's
// change time (corrected to server time by the client); last write wins.
// Deletions are tombstones (del=1, empty data). Readers page by seq.
async function syncPull(req, env, data) {
  const since = Math.max(0, Math.floor(Number(data.since) || 0));
  const rows = await env.DB.prepare('SELECT k, ts, del, data, seq FROM sync_items WHERE space = ? AND seq > ? ORDER BY seq LIMIT ?')
    .bind(data.space, since, SYNC.PAGE_ITEMS).all();
  const items = []; let bytes = 0, cursor = since;
  for (const r of rows.results) {
    if (items.length && bytes + r.data.length > SYNC.PAGE_BYTES) break;
    items.push({ k: r.k, ts: r.ts, del: !!r.del, data: r.data }); bytes += r.data.length; cursor = r.seq;
  }
  const more = items.length < rows.results.length || rows.results.length === SYNC.PAGE_ITEMS;
  return json(req, { ok: true, items, cursor, more, now: Date.now() });
}
async function syncPush(req, env, data) {
  const now = Date.now();
  const list = Array.isArray(data.items) ? data.items : [];
  if (list.length > SYNC.MAX_PUSH) return json(req, { error: 'too many items' }, 413);
  const space = await env.DB.prepare('SELECT bytes FROM sync_spaces WHERE space = ?').bind(data.space).first();
  let incoming = 0;
  const stmts = [env.DB.prepare('INSERT OR IGNORE INTO sync_spaces (space, seq, bytes, created_at, updated_at) VALUES (?, 0, 0, ?, ?)').bind(data.space, now, now)];
  for (const it of list) {
    if (!it || !validKey(it.k)) return json(req, { error: 'bad key' }, 400);
    const del = it.del ? 1 : 0, body = del ? '' : String(it.data || '');
    if (!del && !body) return json(req, { error: 'empty item' }, 400);
    if (body.length > SYNC.MAX_ITEM) return json(req, { error: 'item too large' }, 413);
    // Never trust a client clock in the future by more than a minute.
    const ts = Math.min(Math.max(0, Math.floor(Number(it.ts) || 0)), now + 60000);
    incoming += body.length;
    stmts.push(env.DB.prepare(`INSERT INTO sync_items (space, k, ts, del, data, size) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(space, k) DO UPDATE SET ts = excluded.ts, del = excluded.del, data = excluded.data, size = excluded.size
      WHERE excluded.ts >= sync_items.ts`).bind(data.space, it.k, ts, del, body, body.length));
  }
  if ((space ? space.bytes : 0) + incoming > SYNC.MAX_SPACE) return json(req, { error: 'space full' }, 507);
  await env.DB.batch(stmts);
  return json(req, { ok: true, now: Date.now() });
}

// ---------- Calendar feed (opt-in, readable by calendar apps) ----------
const validToken = t => typeof t === 'string' && /^[A-Za-z0-9_-]{32,64}$/.test(t);
const tokenId = async t => [...new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode('ics|' + t)))].map(b => b.toString(16).padStart(2, '0')).join('');
async function icsGet(req, env, token) {
  if (!validToken(token)) return new Response('not found', { status: 404 });
  const row = await env.DB.prepare('SELECT body FROM ics_feeds WHERE id = ?').bind(await tokenId(token)).first();
  if (!row) return new Response('not found', { status: 404 });
  return new Response(row.body, { headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Cache-Control': 'max-age=300', 'Content-Disposition': 'inline; filename="ego-focus.ics"' } });
}

async function handle(req, env, ctx) {
  if (env.EXTRA_ORIGINS) extraOrigins = String(env.EXTRA_ORIGINS).split(',');
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req) });
  const url = new URL(req.url);
  if (req.method === 'GET' && url.pathname === '/vapid') return json(req, { publicKey: (await getVapid(env)).publicKey });
  if (req.method === 'GET' && url.pathname === '/health') return json(req, { ok: true });
  const icsPath = /^\/ics\/([A-Za-z0-9_-]+)\.ics$/.exec(url.pathname);
  if ((req.method === 'GET' || req.method === 'HEAD') && icsPath) return icsGet(req, env, icsPath[1]);
  if (req.method !== 'POST') return json(req, { error: 'not found' }, 404);

  let data; try { data = await req.json(); } catch (e) { return json(req, { error: 'bad json' }, 400); }
  if (url.pathname === '/ics/put' || url.pathname === '/ics/delete') {
    if (!validToken(data.token)) return json(req, { error: 'bad token' }, 400);
    const id = await tokenId(data.token);
    if (url.pathname === '/ics/delete') { await env.DB.prepare('DELETE FROM ics_feeds WHERE id = ?').bind(id).run(); return json(req, { ok: true }); }
    const body = String(data.body || '');
    if (!body.startsWith('BEGIN:VCALENDAR') || body.length > 1500000) return json(req, { error: 'bad calendar' }, 400);
    await env.DB.prepare('INSERT INTO ics_feeds (id, body, updated_at) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET body = excluded.body, updated_at = excluded.updated_at').bind(id, body, Date.now()).run();
    return json(req, { ok: true });
  }
  if (url.pathname === '/sync/pull' || url.pathname === '/sync/push') {
    if (!validSpace(data.space)) return json(req, { error: 'bad space' }, 400);
    return url.pathname === '/sync/pull' ? syncPull(req, env, data) : syncPush(req, env, data);
  }
  if (!validId(data.deviceId)) return json(req, { error: 'bad device' }, 400);
  const now = Date.now();

  if (url.pathname === '/subscribe') {
    const s = data.subscription || {};
    if (typeof s.endpoint !== 'string' || !/^https:\/\//.test(s.endpoint) || !s.keys?.p256dh || !s.keys?.auth) return json(req, { error: 'bad subscription' }, 400);
    await env.DB.prepare(`INSERT INTO devices (id, endpoint, p256dh, auth, updated_at) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET endpoint = excluded.endpoint, p256dh = excluded.p256dh, auth = excluded.auth, updated_at = excluded.updated_at`)
      .bind(data.deviceId, s.endpoint, s.keys.p256dh, s.keys.auth, now).run();
    return json(req, { ok: true });
  }
  // 5.11.2: whose reminders list is this? Devices that share a sync space
  // share one list (owner «s:<space>»); others keep their own (owner = device).
  async function ownerOf() {
    if (typeof data.space === 'string' && validSpace(data.space)) {
      const cur = await env.DB.prepare('SELECT space FROM device_space WHERE device_id = ?').bind(data.deviceId).first();
      if (!cur || cur.space !== data.space)
        await env.DB.prepare('INSERT OR REPLACE INTO device_space (device_id, space) VALUES (?, ?)').bind(data.deviceId, data.space).run();
      return 's:' + data.space;
    }
    const cur = await env.DB.prepare('SELECT space FROM device_space WHERE device_id = ?').bind(data.deviceId).first();
    return cur ? 's:' + cur.space : data.deviceId;
  }
  if (url.pathname === '/sync') {
    const owner = await ownerOf();
    // Moving to a shared list: drop this device's old personal reminders (once).
    if (owner !== data.deviceId) {
      const old = await env.DB.prepare("SELECT count(*) n FROM reminders WHERE device_id = ? AND rid NOT LIKE 'selftest|%'").bind(data.deviceId).first();
      if (old && old.n) await env.DB.prepare("DELETE FROM reminders WHERE device_id = ? AND rid NOT LIKE 'selftest|%'").bind(data.deviceId).run();
    }
    // 5.7.3: compare with what is stored and write only the difference —
    // replacing the whole list on every app save used up the free daily
    // write allowance (and then sent reminders could not be removed).
    const list = Array.isArray(data.reminders) ? data.reminders.slice(0, MAX_REMINDERS) : [];
    const want = new Map();
    for (const r of list) {
      const at = Number(r.at);
      if (!Number.isFinite(at) || at < now - SEND_WINDOW || at > now + 62 * 86400000) continue;
      want.set(String(r.id).slice(0, 120), { at, title: String(r.title || 'EGO FOCUS').slice(0, 120), body: String(r.body || 'لديك تذكير').slice(0, 300) });
    }
    const have = (await env.DB.prepare('SELECT rid, fire_at, title, body FROM reminders WHERE device_id = ?').bind(owner).all()).results || [];
    const stmts = []; let kept = 0;
    // 5.8.3: the icon number rides at the end of the id («…|b6»). A changed
    // number alone is only rewritten for reminders due in the next 3 hours,
    // so adding or finishing a task doesn't rewrite every stored reminder —
    // whatever app version the phone runs.
    const base = rid => rid.replace(/\|b\d+$/, '');
    const byBase = new Map();
    for (const [rid, w] of want) byBase.set(base(rid), rid);
    for (const h of have) {
      const wr = byBase.get(base(h.rid));
      if (wr && wr !== h.rid && !want.has(h.rid)) {
        const w = want.get(wr);
        if (w && w.at === h.fire_at && w.title === h.title && w.body === h.body && h.fire_at > now + 3 * 3600000) { want.delete(wr); want.set(h.rid, w); }
      }
    }
    for (const h of have) {
      const w = want.get(h.rid);
      if (!w) { if (/^selftest\||\|snooze\|/.test(h.rid)) { kept++; continue; } stmts.push(env.DB.prepare('DELETE FROM reminders WHERE device_id = ? AND rid = ?').bind(owner, h.rid)); }
      else if (w.at === h.fire_at && w.title === h.title && w.body === h.body) { want.delete(h.rid); kept++; }
    }
    for (const [rid, w] of want) {
      // 5.7.6: an already-due reminder is only kept, never added back —
      // missing means the cron already sent it.
      if (w.at <= now + 20000 && !have.some(h => h.rid === rid)) { want.delete(rid); continue; }
      stmts.push(env.DB.prepare('INSERT OR REPLACE INTO reminders (device_id, rid, fire_at, title, body) VALUES (?, ?, ?, ?, ?)').bind(owner, rid, w.at, w.title, w.body));
    }
    if (stmts.length) await env.DB.batch(stmts);
    return json(req, { ok: true, stored: kept + want.size, written: stmts.length, shared: owner !== data.deviceId });
  }
  // A button on a reminder (5.6): drop the rest of that task's reminders
  // for this device, and for «أجّل» put one back at the new time. The app
  // replaces the whole list on its next /sync anyway.
  if (url.pathname === '/snooze') {
    const task = String(data.task || '');
    if (!/^[A-Za-z0-9_-]{4,64}$/.test(task)) return json(req, { error: 'bad task' }, 400);
    const owner = await ownerOf();
    const stmts = [env.DB.prepare("DELETE FROM reminders WHERE device_id = ? AND substr(rid, 1, ?) = ?").bind(owner, task.length + 1, task + '|')];
    const at = Number(data.at);
    if (at && Number.isFinite(at) && at > now && at < now + 3 * 86400000)
      stmts.push(env.DB.prepare('INSERT OR REPLACE INTO reminders (device_id, rid, fire_at, title, body) VALUES (?, ?, ?, ?, ?)')
        .bind(owner, (task + '|snooze|' + at).slice(0, 120), at, String(data.title || 'EGO FOCUS').slice(0, 120), String(data.body || 'لديك تذكير').slice(0, 300)));
    await env.DB.batch(stmts);
    return json(req, { ok: true });
  }
  // 5.7.11: the same instant test, sent 20 s later — time to close the app.
  // Tells «the phone drops pushes while the app is closed» apart from «the
  // scheduler path differs».
  if (url.pathname === '/test-delayed') {
    const device = await env.DB.prepare('SELECT * FROM devices WHERE id = ?').bind(data.deviceId).first();
    if (!device) return json(req, { error: 'not subscribed' }, 404);
    const vapid = await getVapid(env);
    const job = (async () => {
      await new Promise(r => setTimeout(r, 20000));
      const status = await sendPush(env, vapid, device, { title: 'EGO FOCUS', body: 'تنبيه تجريبي بعد 20 ثانية — وصل والتطبيق مقفول ✓' }).catch(e => -1);
      try { await env.DB.prepare('INSERT OR REPLACE INTO push_log (device_id, at, status, rid) VALUES (?, ?, ?, ?)').bind(data.deviceId, Date.now(), status, 'delayed-test').run(); } catch (e) {}
    })();
    if (ctx && ctx.waitUntil) ctx.waitUntil(job); else await job;
    return json(req, { ok: true, at: Date.now() + 20000 });
  }
  if (url.pathname === '/test') {
    const device = await env.DB.prepare('SELECT * FROM devices WHERE id = ?').bind(data.deviceId).first();
    if (!device) return json(req, { error: 'not subscribed' }, 404);
    const status = await sendPush(env, await getVapid(env), device, { title: 'EGO FOCUS', body: 'تنبيه تجريبي من الخادم — سيصلك التذكير حتى والتطبيق مغلق.' });
    // Which push service took it (Apple / Google / Microsoft / Mozilla) — helps tell a wrong or stale device row.
    let host = ''; try { host = new URL(device.endpoint).hostname; } catch (e) {}
    const service = /apple\.com$/.test(host) ? 'apple' : /googleapis\.com$/.test(host) ? 'google' : /windows\.com$/.test(host) ? 'microsoft' : /mozilla|mozaws/.test(host) ? 'mozilla' : 'other';
    // 5.7.5: also tell how many reminders the server holds for this device,
    // when the next one is, and whether the database accepts writes today.
    const owner = await ownerOf();
    const rem = await env.DB.prepare('SELECT count(*) n, min(fire_at) next FROM reminders WHERE device_id IN (?, ?)').bind(owner, data.deviceId).first();
    let write = 'ok';
    try {
      await env.DB.batch([env.DB.prepare("INSERT OR REPLACE INTO reminders (device_id, rid, fire_at, title, body) VALUES (?, 'probe', 0, '', '')").bind(data.deviceId),
        env.DB.prepare("DELETE FROM reminders WHERE device_id = ? AND rid = 'probe'").bind(data.deviceId)]);
    } catch (e) { write = String((e && e.message) || e).slice(0, 160); }
    const last = await env.DB.prepare('SELECT at, status, rid FROM push_log WHERE device_id = ?').bind(data.deviceId).first().catch(() => null);
    const cron = await env.DB.prepare('SELECT at, due, err FROM cron_log WHERE id = 1').first().catch(() => null);
    return json(req, { ok: status < 300, status, service, reminders: (rem && rem.n) || 0, next: (rem && rem.next) || null, write, last, cron, shared: owner !== data.deviceId });
  }
  // 5.7.7: a scheduled test — goes through the same path as real reminders.
  if (url.pathname === '/test-later') {
    const at = Date.now() + 60000;
    await env.DB.prepare('INSERT OR REPLACE INTO reminders (device_id, rid, fire_at, title, body) VALUES (?, ?, ?, ?, ?)')
      .bind(data.deviceId, 'selftest|' + at, at, 'EGO FOCUS', 'تذكير مجدول تجريبي — لو وصلك يبقى الجدولة شغالة ✓').run();
    return json(req, { ok: true, at });
  }
  if (url.pathname === '/unsubscribe') {
    await env.DB.batch([env.DB.prepare('DELETE FROM reminders WHERE device_id = ?').bind(data.deviceId),
      env.DB.prepare('DELETE FROM devices WHERE id = ?').bind(data.deviceId),
      env.DB.prepare('DELETE FROM device_space WHERE device_id = ?').bind(data.deviceId)]);
    return json(req, { ok: true });
  }
  return json(req, { error: 'not found' }, 404);
}

// ---------- Cron: send due reminders ----------
// 5.7.4: a reminder is sent only within 3 minutes of its time. If the
// database ever refuses the delete after sending (daily write limit), it can
// repeat at most twice — and the phone shows repeats silently.
const SEND_WINDOW = 3 * 60000;
async function sendDue(env) {
  try { return await sendDueInner(env); }
  catch (e) {
    const err = String((e && e.message) || e).slice(0, 200);
    console.error('cron failed:', err);
    try { await env.DB.prepare('INSERT OR REPLACE INTO cron_log (id, at, due, err) VALUES (1, ?, -1, ?)').bind(Date.now(), err).run(); } catch (e2) {}
    return -1;
  }
}
async function sendDueInner(env) {
  const now = Date.now();
  // 5.11.2: a shared list («s:<space>») goes to every device in that space.
  const due = await env.DB.prepare(`SELECT r.device_id owner, r.rid, r.title, r.body, d.id device_id, d.endpoint, d.p256dh, d.auth
      FROM reminders r JOIN devices d ON d.id = r.device_id WHERE r.fire_at <= ?1 AND r.fire_at > ?2
    UNION ALL
    SELECT r.device_id owner, r.rid, r.title, r.body, d.id device_id, d.endpoint, d.p256dh, d.auth
      FROM reminders r JOIN device_space ds ON r.device_id = 's:' || ds.space JOIN devices d ON d.id = ds.device_id
      WHERE r.fire_at <= ?1 AND r.fire_at > ?2
    LIMIT 800`).bind(now + 20000, now - SEND_WINDOW).all();
  if (!due.results.length) {
    await env.DB.prepare('DELETE FROM reminders WHERE fire_at <= ?').bind(now - 15 * 60000).run();
    // heartbeat every 30 minutes, so «the scheduler is running» can be checked
    if (now % 1800000 < 60000) await env.DB.prepare("INSERT OR REPLACE INTO cron_log (id, at, due, err) VALUES (1, ?, 0, '')").bind(now).run();
    return 0;
  }
  const vapid = await getVapid(env);
  const gone = new Set(), sent = [], failed = new Set(), done = new Map();
  for (const r of due.results) {
    const key = r.owner + '\u0000' + r.rid;
    if (!done.has(key)) done.set(key, { owner: r.owner, rid: r.rid });
    if (gone.has(r.device_id)) continue;
    try {
      // 5.7.10: the reminder id travels as «t», not «tag»: service workers
      // from 5.7.4–5.7.7 still running on a phone that hasn't tapped «تحديث»
      // fail on tagged pushes; without «tag» they take the plain path that
      // the test notification proves works. Newer workers read «t».
      const status = await sendPush(env, vapid, r, { title: r.title, body: r.body, t: r.rid });
      if (status === 404 || status === 410) gone.add(r.device_id);
      sent.push(env.DB.prepare('INSERT OR REPLACE INTO push_log (device_id, at, status, rid) VALUES (?, ?, ?, ?)').bind(r.device_id, now, status, r.rid.slice(0, 120)));
    } catch (e) {
      sent.push(env.DB.prepare('INSERT OR REPLACE INTO push_log (device_id, at, status, rid) VALUES (?, ?, ?, ?)').bind(r.device_id, now, -1, ('error: ' + ((e && e.message) || e)).slice(0, 120)));
      failed.add(key); /* retry next minute while within the window */
    }
  }
  // Delete each reminder once it went out (to every device that could take it).
  for (const [key, x] of done) if (!failed.has(key)) sent.push(env.DB.prepare('DELETE FROM reminders WHERE device_id = ? AND rid = ?').bind(x.owner, x.rid));
  for (const id of gone) {
    sent.push(env.DB.prepare('DELETE FROM reminders WHERE device_id = ?').bind(id), env.DB.prepare('DELETE FROM devices WHERE id = ?').bind(id),
      env.DB.prepare('DELETE FROM device_space WHERE device_id = ?').bind(id));
  }
  sent.push(env.DB.prepare('DELETE FROM reminders WHERE fire_at <= ?').bind(now - 15 * 60000));
  sent.push(env.DB.prepare("INSERT OR REPLACE INTO cron_log (id, at, due, err) VALUES (1, ?, ?, '')").bind(now, due.results.length));
  await env.DB.batch(sent);
  return due.results.length;
}

export default {
  async fetch(req, env, ctx) {
    try { return await handle(req, env, ctx); }
    catch (e) {
      // 5.7.2: say what failed (database message only — never request data).
      const why = String((e && e.message) || e).replace(/\s+/g, ' ').slice(0, 160);
      console.error('handle failed:', why);
      return json(req, { error: 'server error', why }, 500);
    }
  },
  async scheduled(event, env, ctx) { ctx.waitUntil(sendDue(env)); }
};
