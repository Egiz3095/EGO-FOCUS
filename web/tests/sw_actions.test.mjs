// Reminder buttons in the service worker (5.6).
// Run: node tests/sw_actions.test.mjs  (needs `npm i fake-indexeddb` somewhere on NODE_PATH)
import 'fake-indexeddb/auto';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
let pass = 0, fail = 0; const ok = (n, c) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + n); };
const dir = path.dirname(fileURLToPath(import.meta.url));

const handlers = {}, shown = [], posted = [], fetched = [], opened = [];
let clientsList = [];
const self = {
  addEventListener: (t, f) => { handlers[t] = f; },
  registration: { showNotification: async (title, opts) => { shown.push({ title, opts }); } },
  clients: { matchAll: async () => clientsList, openWindow: async u => { opened.push(u); }, claim: async () => {} },
  skipWaiting() {}
};
const Notification = { maxActions: 3 }; self.Notification = Notification;
const badges = []; self.navigator = { setAppBadge: n => badges.push(n), clearAppBadge: () => badges.push(0) };
const ctx = { self, indexedDB, caches: { open: async () => ({ addAll: async () => {} }), keys: async () => [] }, fetch: async (u, i) => { fetched.push({ u, body: JSON.parse(i.body) }); return { ok: true }; },
  Notification, URL, Date, JSON, Promise, String, Number, encodeURIComponent, console };
vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(dir, '..', 'sw.js'), 'utf8'), ctx);
const fire = async (type, ev) => { let p; ev.waitUntil = x => { p = x; }; handlers[type](ev); await p; };

// Store what the app writes on enable.
await new Promise(res => { const r = indexedDB.open('egofocus-queue', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('acts', { autoIncrement: true }); };
  r.onsuccess = () => { const tx = r.result.transaction('kv', 'readwrite'); tx.objectStore('kv').put({ url: 'https://w.example', deviceId: 'dev-1' }, 'push'); tx.oncomplete = res; }; });

await fire('push', { data: { json: () => ({ title: 'EGO FOCUS', body: 'حان الآن موعد: جرد', tag: 'abc-123|0|1700' }) } });
ok('task reminder gets 3 buttons', shown[0].opts.actions.map(a => a.title).join() === 'تم,أجّل ساعة,بكرة' && shown[0].opts.data.task === 'abc-123');
await fire('push', { data: { json: () => ({ title: 'ملخص', body: 'x', tag: 'summary|morning|1' }) } });
ok('summary has no buttons', !(shown[1].opts.actions || []).length);
ctx.Notification.maxActions = 2;
await fire('push', { data: { json: () => ({ title: 'EGO FOCUS', body: 'y', tag: 'abc-123|overdue|daily|5' }) } });
ok('respects the 2-button limit (Android)', shown[2].opts.actions.length === 2);

const note = (tag, data) => ({ tag, title: 'EGO FOCUS', body: 'حان الآن موعد: جرد', data, close() {} });
clientsList = [{ postMessage: m => posted.push(m), focus: async () => {} }];
const t0 = Date.now();
await fire('notificationclick', { action: 'hour', notification: note('abc-123|0|1700', { task: 'abc-123', title: 'EGO FOCUS', body: 'حان الآن موعد: جرد' }) });
const q = await new Promise(res => { const r = indexedDB.open('egofocus-queue', 1); r.onsuccess = () => { const g = r.result.transaction('acts').objectStore('acts').getAll(); g.onsuccess = () => res(g.result); }; });
ok('button press queued for the app', q.length === 1 && q[0].id === 'abc-123' && q[0].action === 'hour');
ok('open app told to apply it', posted.some(m => m.type === 'EGO_TASK_ACTION'));
ok('server told: move reminder 1h', fetched[0].u === 'https://w.example/snooze' && fetched[0].body.deviceId === 'dev-1' && fetched[0].body.task === 'abc-123' && Math.abs(fetched[0].body.at - (t0 + 3600000)) < 2000);
ok('no window opened for a button', opened.length === 0);
await fire('notificationclick', { action: 'done', notification: note('abc-123|0|1700', { task: 'abc-123' }) });
ok('done: server drops that task\'s reminders', fetched[1].body.at === 0);
clientsList = [];
await fire('notificationclick', { action: '', notification: note('abc-123|0|1700', { task: 'abc-123' }) });
ok('tapping the reminder opens the task', opened[0] === './?task=abc-123');
await fire('notificationclick', { action: '', notification: note('summary|morning|1', {}) });
ok('tapping a summary opens the app', opened[1] === './');
await fire('push', { data: { json: () => ({ title: 'EGO FOCUS', body: 'z', tag: 'abc-123|0|1700|b6' }) } });
ok('icon number set from the reminder (app closed)', badges[badges.length - 1] === 6);
ok('…and the buttons still know the task', shown[shown.length - 1].opts.data.task === 'abc-123');
await fire('push', { data: { json: () => ({ title: 'EGO FOCUS', body: 'z', tag: 'summary|evening|1|b0' }) } });
ok('zero clears the number', badges[badges.length - 1] === 0);
await fire('push', { data: { json: () => ({ title: 'EGO FOCUS', body: 'مكرر', tag: 'dup-1|0|9' }) } });
await fire('push', { data: { json: () => ({ title: 'EGO FOCUS', body: 'مكرر', tag: 'dup-1|0|9' }) } });
ok('a repeat reuses the tag (replaces the first, no pile-up)', shown[shown.length - 1].opts.tag === 'dup-1|0|9' && shown[shown.length - 2].opts.tag === 'dup-1|0|9');
// 5.7.9: if the full notification is refused, a plain one is still shown
{ const real = self.registration.showNotification; let n = 0;
  self.registration.showNotification = async (t, o) => { n++; if (o.actions) throw new TypeError('actions not supported'); shown.push({ title: t, opts: o }); };
  ctx.Notification.maxActions = 2;
  await fire('push', { data: { json: () => ({ title: 'EGO FOCUS', body: 'خطة ب', tag: 'abc-123|0|77' }) } });
  ok('refused → plain notification shown instead', n === 2 && shown[shown.length - 1].opts.body === 'خطة ب' && !shown[shown.length - 1].opts.actions);
  self.registration.showNotification = real; }
await fire('push', { data: { json: () => ({ title: 'EGO FOCUS', body: 'بمفتاح t', t: 'abc-123|0|88|b3' }) } });
ok('reminder id in «t» works like «tag»', shown[shown.length - 1].opts.tag === 'abc-123|0|88|b3' && shown[shown.length - 1].opts.data.task === 'abc-123' && badges[badges.length - 1] === 3);
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
