/* EGO FOCUS service worker: offline app shell. No data leaves the device.
   Updates wait for the user's tap in the app so a Home Screen install never
   swaps versions mid-use; the app checks hourly and on foreground. */
const CACHE = 'egofocus-v75';
const SHELL = ['./', 'index.html', 'styles.css?v=75', 'push-config.js?v=75', 'core.js?v=75', 'notes.js?v=75', 'sync.js?v=75', 'desktop.js?v=75', 'projects.js?v=75', 'morph.js?v=75', 'app.js?v=75', 'manifest.webmanifest?v=75',
  'fonts.css?v=75', 'fonts/ibm-plex-sans-arabic-arabic-400-normal.woff2', 'fonts/ibm-plex-sans-arabic-arabic-500-normal.woff2', 'fonts/ibm-plex-sans-arabic-arabic-600-normal.woff2', 'fonts/ibm-plex-sans-arabic-latin-400-normal.woff2', 'fonts/ibm-plex-sans-arabic-latin-500-normal.woff2', 'fonts/ibm-plex-sans-arabic-latin-600-normal.woff2', 'fonts/readex-pro-arabic-500-normal.woff2', 'fonts/readex-pro-arabic-600-normal.woff2', 'fonts/readex-pro-arabic-700-normal.woff2', 'fonts/readex-pro-latin-500-normal.woff2', 'fonts/readex-pro-latin-600-normal.woff2', 'fonts/readex-pro-latin-700-normal.woff2',
  'icons/ego-180-v2.png', 'icons/ego-192-v2.png', 'icons/ego-512-v2.png', 'icons/ego-maskable-512-v2.png', 'icons/ego-v2.svg'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL))); });
self.addEventListener('message', e => { if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// Network first (to get updates), fall back to cache when offline.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r; })
    .catch(() => caches.match(e.request).then(m => m || caches.match('index.html'))));
});
// ---------- Reminders with buttons (5.6) ----------
// «تم / أجّل ساعة / بكرة» under a task reminder. A button press is saved in
// a small IndexedDB queue and applied by the app (right away if it is open in
// the background, otherwise next time it opens); the server is told at once
// so the rest of that task's reminders stop (or move) without opening the app.
const QDB = () => new Promise((res, rej) => { const r = indexedDB.open('egofocus-queue', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('acts', { autoIncrement: true }); };
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const qput = (store, val, key) => QDB().then(db => new Promise(res => { const tx = db.transaction(store, 'readwrite'); tx.objectStore(store).put(val, key); tx.oncomplete = () => res(); tx.onerror = () => res(); }));
const qget = (store, key) => QDB().then(db => new Promise(res => { const r = db.transaction(store).objectStore(store).get(key); r.onsuccess = () => res(r.result); r.onerror = () => res(null); }));
const taskOf = tag => { const s = String(tag || ''), id = s.split('|')[0];
  return s.includes('|') && !/^(summary|review|focus|brief|selftest)$/.test(id) && /^[A-Za-z0-9_-]{4,64}$/.test(id) ? id : null; };
const IOS = /iPhone|iPad|iPod/.test((self.navigator && self.navigator.userAgent) || '') || (/Macintosh/.test((self.navigator && self.navigator.userAgent) || '') && /Safari/.test((self.navigator && self.navigator.userAgent) || '') && !/Chrome|Edg/.test((self.navigator && self.navigator.userAgent) || ''));
const BUTTONS = [{ action: 'done', title: 'تم' }, { action: 'hour', title: 'أجّل ساعة' }, { action: 'tomorrow', title: 'بكرة' }];

self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (err) { d = { body: e.data && e.data.text() }; }
  if (!d.tag && d.t) d.tag = d.t; // 5.7.10: the server sends the reminder id as «t»
  const task = taskOf(d.tag), max = (self.Notification && Notification.maxActions) || 2;
  // 5.7.8: show the notification first and keep the handler light. On the
  // iPhone a push handler that waits on storage (IndexedDB, added in 5.7.4)
  // can fail to show anything, which also makes iOS stop delivering pushes.
  e.waitUntil((async () => {
    // A repeat of the same reminder (same tag) simply replaces the first one.
    // 5.7.9: iPhone shows no buttons, so none are passed there; and if the
    // full notification is refused for any reason, a plain one is shown —
    // a push must always end in a visible notification.
    const title = d.title || 'EGO FOCUS', body = d.body || 'لديك تذكير';
    const full = { body, tag: d.tag, icon: 'icons/ego-192-v2.png', badge: 'icons/ego-192-v2.png', lang: 'ar', dir: 'rtl', data: { task, title: d.title, body: d.body } };
    if (task && !IOS) full.actions = BUTTONS.slice(0, max);
    try { await self.registration.showNotification(title, full); }
    catch (err) { await self.registration.showNotification(title, { body, data: { task } }); }
    // Icon number while the app is closed (5.6.2): the app put it in the tag.
    const b = /\|b(\d+)$/.exec(d.tag || '');
    if (b && self.navigator && self.navigator.setAppBadge) {
      try { +b[1] > 0 ? await self.navigator.setAppBadge(+b[1]) : self.navigator.clearAppBadge && await self.navigator.clearAppBadge(); } catch (err) {}
    }
  })());
});
self.addEventListener('notificationclick', e => {
  const n = e.notification, tag = n.tag || '', task = (n.data && n.data.task) || taskOf(tag), act = e.action;
  n.close();
  if (task && ['done', 'hour', 'tomorrow'].includes(act)) {
    const at = Date.now();
    e.waitUntil((async () => {
      await qput('acts', { id: task, action: act, at });
      const cs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      cs.forEach(c => c.postMessage({ type: 'EGO_TASK_ACTION' }));
      try {
        const meta = await qget('kv', 'push');
        if (meta && meta.url && meta.deviceId) await fetch(meta.url + '/snooze', { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ deviceId: meta.deviceId, task, at: act === 'hour' ? at + 3600000 : act === 'tomorrow' ? at + 86400000 : 0,
            title: (n.data && n.data.title) || n.title, body: (n.data && n.data.body) || n.body }) });
      } catch (err) { /* offline: the app fixes the server list when it opens */ }
    })());
    return;
  }
  const url = task ? './?task=' + encodeURIComponent(task)
    : (tag.startsWith('focus|') || tag.includes('|overdue|')) ? './?tab=tasks' : './';
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(cs => {
    if (!cs.length) return self.clients.openWindow(url);
    if (task) cs[0].postMessage({ type: 'EGO_OPEN_TASK', id: task });
    return cs[0].focus();
  }));
});
