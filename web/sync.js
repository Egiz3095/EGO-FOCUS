/* EGO FOCUS — encrypted multi-device sync (4.0).
   One secret sync code links all of a person's devices. Everything is
   encrypted on the device with a key derived from that code (AES-GCM);
   the server (Cloudflare Worker + D1) stores ciphertext it cannot read,
   keyed by a hash of the code. No account, no email.
   Records ("kind:id") merge one by one, last write wins; deletions are
   tombstones. Photos sync too. Changes are detected by hashing records on
   every save, so the rest of the app needs no sync-specific code. */
(window.EGO_PLUGINS = window.EGO_PLUGINS || []).push(function (A) {
  'use strict';
  const { ui, esc, EXT } = A;
  const Sync = window.EGOCore.Sync;
  const SKEY = 'egofocus.sync.v1';
  const url = () => (window.EGO_SYNC_URL || window.EGO_PUSH_URL || '').replace(/\/$/, '');
  const te = new TextEncoder(), td = new TextDecoder();

  // ---------- State (device-local, never in backups) ----------
  let st = null;
  try { st = JSON.parse(localStorage.getItem(SKEY) || 'null'); } catch (e) { st = null; }
  const saveState = () => { try { if (st) localStorage.setItem(SKEY, JSON.stringify(st)); else localStorage.removeItem(SKEY); } catch (e) { /* full */ } };
  let key = null, status = st ? 'idle' : 'off', lastError = '', lastDetail = '';
  const seen = {}; // last hash seen per record in this session (refreshes change times)
  const deferred = {}; // remote changes to records open in an editor right now

  // ---------- Crypto ----------
  const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const sha = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', te.encode(s)));
  const hex = u8 => [...u8].map(b => b.toString(16).padStart(2, '0')).join('');
  async function keysFor(code) {
    const raw = await sha('ego-sync-key|' + code);
    return { space: hex(await sha('ego-sync-space|' + code)), key: await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']) };
  }
  async function seal(k, value) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: te.encode(k) }, key, te.encode(JSON.stringify(value))));
    return b64(iv) + '.' + b64(ct);
  }
  async function open(k, data) {
    const [iv, ct] = data.split('.');
    return JSON.parse(td.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv), additionalData: te.encode(k) }, key, unb64(ct))));
  }

  // ---------- Server ----------
  async function post(path, body) {
    const r = await fetch(url() + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ space: st.space }, body)) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error((j.error || ('HTTP ' + r.status)) + (j.why ? ': ' + j.why : '')); e.status = r.status; throw e; }
    if (typeof j.now === 'number') st.offset = j.now - Date.now();
    return j;
  }
  const serverNow = () => Date.now() + ((st && st.offset) || 0);

  // ---------- Change detection ----------
  function scan() {
    if (!st) return;
    const cur = Sync.records(A.db), now = serverNow();
    for (const [k, r] of cur) {
      const h = Sync.hash(JSON.stringify(r));
      if (h !== (seen[k] ?? st.hashes[k])) st.dirty[k] = now;
      seen[k] = h;
    }
    for (const k of Object.keys(st.hashes)) if (!k.startsWith('p:') && !cur.has(k) && seen[k] !== null) { st.dirty[k] = now; seen[k] = null; }
    saveState();
  }
  let scanTimer = null;
  EXT.onSave.push(() => { if (!st || applying) return; clearTimeout(scanTimer); scanTimer = setTimeout(() => { scan(); schedule(1500); }, 250); });
  EXT.onPhoto.push((id, del) => { if (!st || applying) return; st.photoDirty[id] = { ts: serverNow(), del: !!del }; saveState(); schedule(1500); });
  EXT.onFile.push((id, del) => { if (!st || applying) return; st.fileDirty = st.fileDirty || {}; st.fileDirty[id] = { ts: serverNow(), del: !!del }; saveState(); schedule(1500); });

  // Record currently open in a full-page editor: remote changes to it wait
  // until it closes, so typing is never overwritten mid-sentence.
  function isOpen(k) {
    const p = ui.page; if (!p) return false;
    return (p.type === 'note' && k === 'n:' + p.id) || (p.type === 'task' && ui.editId && k === 't:' + ui.editId);
  }

  // ---------- One sync cycle: pull + merge, then push ----------
  let running = false, again = false, applying = false, timer = null;
  // 5.8.3: at most one sync every 15 s while you keep editing (typing a long
  // note used to send it every ~2 s, several database writes each time).
  // Leaving the app or switching away still sends right away.
  const MIN_GAP = 15000; let lastRun = 0;
  function schedule(ms) { if (!st) return; clearTimeout(timer); timer = setTimeout(run, Math.max(ms, lastRun + MIN_GAP - Date.now())); }
  let pulledAt = 0; // 5.11.2: the reminders list waits for this, so a device never sends a list built from stale data
  async function run() {
    if (!st || !url()) return;
    if (running) { again = true; return; }
    running = true; again = false; lastRun = Date.now(); setStatus('syncing');
    try {
      if (!key) key = (await keysFor(st.code)).key;
      clearTimeout(scanTimer); scan();
      conflicts = 0;
      let changed = applyDeferred();
      changed = (await pull()) || changed;
      pulledAt = Date.now();
      if (changed) commit();
      if (conflicts) A.toast('اتعدّلت نفس الملاحظة على جهازين: آخر تعديل اتحفظ، والنسخة التانية محفوظة في «سجل التعديلات».');
      softError = null;
      await push();
      st.lastSync = Date.now(); saveState();
      if (softError) throw softError;           // the rest synced; show why one did not
      lastError = ''; setStatus('idle');
    } catch (e) {
      lastError = e.status === 507 ? 'full' : (e.status ? 'server' : 'offline');
      lastDetail = e.status ? e.status + (e.message && !/^HTTP/.test(e.message) ? ' · ' + e.message : '') : '';
      setStatus('error');
    } finally {
      running = false;
      if (again) schedule(300);
    }
  }
  function applyOne(k, value) {
    const did = Sync.apply(A.db, k, value);
    if (value === null) { delete st.hashes[k]; seen[k] = null; }
    else { const h = Sync.hash(JSON.stringify(value)); st.hashes[k] = h; seen[k] = h; }
    delete st.dirty[k];
    return did;
  }
  // ---------- Note conflicts: the losing side is kept, not lost ----------
  // When the same note was edited on two devices, last write still wins,
  // but the other text is saved in the note's history (سجل التعديلات).
  const noteOf = k => k.startsWith('n:') ? (A.db.notes || []).find(n => n.id === k.slice(2)) : null;
  const sameContent = (a, b) => (a.title || '') === (b.title || '') && (a.html || '') === (b.html || '');
  let conflicts = 0;
  function keepVersion(target, from) {
    if (!target || !from || target.locked || from.locked || sameContent(target, from)) return false;
    if ((target.versions || []).some(v => sameContent(v, from))) return false;
    target.versions = [{ at: from.updatedAt || new Date().toISOString(), title: from.title || '', html: from.html || '', conflict: true }, ...(target.versions || [])].slice(0, 25);
    conflicts++;
    return true;
  }
  // Apply a remote record; for a note that also has unsent local edits, the
  // local text goes into its history and the merged note is sent back.
  function applyRemote(k, value) {
    const loc = noteOf(k);
    const merged = value && loc && (k in st.dirty) && keepVersion(value, loc);
    const did = applyOne(k, value);
    if (merged) st.dirty[k] = serverNow();
    return did;
  }
  function applyDeferred() {
    let changed = false;
    for (const k of Object.keys(deferred)) {
      if (isOpen(k)) continue;
      const d = deferred[k]; delete deferred[k];
      if (Sync.remoteWins(st.dirty[k], d.ts)) changed = applyRemote(k, d.value) || changed;
      else if (d.value && keepVersion(noteOf(k), d.value)) changed = true;
    }
    return changed;
  }
  async function pull() {
    let changed = false;
    for (let guard = 0; guard < 200; guard++) {
      const p = await post('/sync/pull', { since: st.cursor || 0 });
      for (const it of p.items) {
        try {
          if (it.k.startsWith('p:')) { changed = (await pullPhoto(it)) || changed; continue; }
          if (it.k.startsWith('fc:')) { changed = (await pullFileChunk(it)) || changed; continue; }
          if (!Sync.remoteWins(st.dirty[it.k], it.ts)) { // newer local edit wins and gets pushed
            if (!it.del && it.k.startsWith('n:') && keepVersion(noteOf(it.k), await open(it.k, it.data))) changed = true;
            continue;
          }
          const value = it.del ? null : await open(it.k, it.data);
          if (value !== null && st.hashes[it.k] === Sync.hash(JSON.stringify(value)) && !(it.k in st.dirty)) continue; // our own echo
          if (value === null && !(it.k in st.hashes) && !Sync.records(A.db).has(it.k)) continue;
          if (isOpen(it.k)) { deferred[it.k] = { ts: it.ts, value }; continue; }
          applying = true; changed = applyRemote(it.k, value) || changed;
        } catch (e) { /* undecryptable (wrong key) or malformed: skip, never crash */ }
        finally { applying = false; }
      }
      st.cursor = p.cursor; saveState();
      if (!p.more) break;
    }
    return changed;
  }
  async function pullPhoto(it) {
    const id = it.k.slice(2), mine = st.photoDirty[id];
    if (mine && mine.ts >= it.ts) return false;
    applying = true;
    try {
      if (it.del) { await A.Photos.del(id, true).catch(() => {}); delete st.hashes[it.k]; }
      else {
        const dataUrl = await open(it.k, it.data);
        if (st.hashes[it.k] === Sync.hash(dataUrl)) return false;
        await A.Photos.put(id, await (await fetch(dataUrl)).blob(), true);
        st.hashes[it.k] = Sync.hash(dataUrl);
      }
      delete st.photoDirty[id];
      return true;
    } finally { applying = false; }
  }
  // ---------- Attachments: files travel in ~600 KB encrypted chunks ----------
  // Keys "fc:<fileId>.<i>"; each chunk carries {i, n, d(base64)}. Chunks are
  // kept on the device until all n have arrived, then the file is rebuilt.
  const CHUNK = 600 * 1024; // 5.7.2: sealed chunk ≈ 1.1 MB, far from D1's 2 MB row limit
  async function pullFileChunk(it) {
    const m = /^fc:(.+)\.(\d+)$/.exec(it.k); if (!m) return false;
    const id = m[1], i = +m[2];
    st.fileChunks = st.fileChunks || {}; st.fileDirty = st.fileDirty || {};
    if (st.fileDirty[id] && st.fileDirty[id].ts >= it.ts) return false;
    applying = true;
    try {
      if (it.del) { if (i === 0) { await A.Files.del(id, true).catch(() => {}); delete st.fileChunks[id]; } await A.Files.chunkDel(id + '.' + i).catch(() => {}); return i === 0; }
      if (await A.Files.get(id).catch(() => null)) return false; // files never change once attached
      const c = await open(it.k, it.data);
      // Chunks are kept per chunk size (5.7.2 changed it), so pieces cut at
      // different sizes are never glued together.
      const cs = c.cs || 921600, ck = k => id + '.' + k + (c.cs ? '@' + cs : '');
      await A.Files.chunkPut(ck(i), c.d);
      const parts = [];
      for (let k = 0; k < c.n; k++) { const p = k === i ? c.d : await A.Files.chunkGet(ck(k)); if (p == null) return false; parts.push(p); }
      const bytes = parts.map(p => unb64(p));
      await A.Files.put(id, new Blob(bytes, { type: c.type || '' }), true);
      for (let k = 0; k < c.n; k++) await A.Files.chunkDel(ck(k)).catch(() => {});
      st.fileChunks[id] = c.n;
      return true;
    } finally { applying = false; }
  }
  async function pushFiles() {
    st.fileDirty = st.fileDirty || {}; st.fileChunks = st.fileChunks || {};
    for (const id of Object.keys(st.fileDirty)) {
      const job = st.fileDirty[id];
      if (!Sync.ID.test(id)) { delete st.fileDirty[id]; continue; }
      if (job.del) {
        const n = st.fileChunks[id] || 0;
        for (let i = 0; i < n; i += 40) await post('/sync/push', { items: Array.from({ length: Math.min(40, n - i) }, (_, k) => ({ k: 'fc:' + id + '.' + (i + k), ts: job.ts, del: true, data: '' })) });
        delete st.fileChunks[id];
      } else {
        const blob = await A.Files.get(id).catch(() => null);
        if (blob) {
          const buf = new Uint8Array(await blob.arrayBuffer()), n = Math.max(1, Math.ceil(buf.length / CHUNK));
          let refused = null;
          for (let i = 0; i < n; i++) {
            const k = 'fc:' + id + '.' + i;
            try { await post('/sync/push', { items: [{ k, ts: job.ts, del: false, data: await seal(k, { i, n, cs: CHUNK, type: blob.type, d: b64(buf.subarray(i * CHUNK, (i + 1) * CHUNK)) }) }] }); }
            catch (e) { if (hard(e)) throw e; refused = e; break; }
          }
          if (refused) { if (!failOne('fc:' + id, refused)) { softError = refused; continue; } }
          else { st.fileChunks[id] = n; passOne('fc:' + id); }
        }
      }
      if (st.fileDirty[id] && st.fileDirty[id].ts === job.ts) delete st.fileDirty[id];
      saveState();
    }
  }

  // Save merged data and refresh. With an editor or dialog open the screen
  // is not re-rendered (that would drop the keyboard); it refreshes when
  // the user closes it.
  function commit() {
    applying = true;
    try { if (ui.page || ui.sheet) { A.save(); A.pushSync(); } else A.persist(); }
    finally { applying = false; }
  }
  async function push() {
    const cur = Sync.records(A.db);
    const keys = Object.keys(st.dirty);
    for (let i = 0; i < keys.length;) {
      const batch = [], sent = [];
      let bytes = 0;
      while (i < keys.length && batch.length < 40 && bytes < 2500000) {
        const k = keys[i++], ts = st.dirty[k];
        if (ts == null) continue;
        const r = cur.get(k), del = r === undefined;
        if (del && !(k in st.hashes)) { delete st.dirty[k]; continue; } // never synced, already gone
        const data = del ? '' : await seal(k, r);
        batch.push({ k, ts, del, data }); sent.push({ k, ts, h: del ? null : Sync.hash(JSON.stringify(r)) }); bytes += data.length;
      }
      if (!batch.length) continue;
      let ok = sent;
      try { await post('/sync/push', { items: batch }); }
      catch (e) {
        // 5.7.1/5.7.2: one bad record used to block every sync. Retry one by
        // one; a record the server keeps refusing stays on this device.
        if (hard(e)) throw e;
        ok = [];
        for (let j = 0; j < batch.length; j++) {
          try { await post('/sync/push', { items: [batch[j]] }); ok.push(sent[j]); }
          catch (e2) {
            if (hard(e2)) throw e2;
            if (failOne(batch[j].k, e2)) { if (st.dirty[batch[j].k] === sent[j].ts) delete st.dirty[batch[j].k]; }
            else softError = e2;
          }
        }
      }
      for (const x of ok) {
        passOne(x.k);
        if (st.dirty[x.k] === x.ts) delete st.dirty[x.k];
        if (x.h === null) delete st.hashes[x.k]; else st.hashes[x.k] = x.h;
        // What was sent is also what we last saw; otherwise the next scan
        // would treat our own record as a fresh edit and keep re-winning.
        if (seen[x.k] === undefined || seen[x.k] === x.h || st.dirty[x.k] === undefined) seen[x.k] = x.h;
      }
      saveState();
    }
    await pushFiles();
    // Photos, a few per request (each can be ~1 MB).
    for (const id of Object.keys(st.photoDirty)) {
      const job = st.photoDirty[id], k = 'p:' + id;
      if (!Sync.ID.test(id)) { delete st.photoDirty[id]; continue; }
      let item;
      if (job.del) {
        if (!(k in st.hashes)) { delete st.photoDirty[id]; continue; }
        item = { k, ts: job.ts, del: true, data: '' };
      } else {
        const blob = await A.Photos.get(id).catch(() => null);
        if (!blob) { delete st.photoDirty[id]; continue; }
        const dataUrl = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(blob); });
        item = { k, ts: job.ts, del: false, data: await seal(k, dataUrl), h: Sync.hash(dataUrl) };
      }
      const h = item.h; delete item.h;
      try { await post('/sync/push', { items: [item] }); }
      catch (e) {
        if (hard(e)) throw e;
        if (failOne(k, e)) { if (st.photoDirty[id] && st.photoDirty[id].ts === job.ts) delete st.photoDirty[id]; }
        else softError = e;
        saveState(); continue;
      }
      passOne(k);
      if (st.photoDirty[id] && st.photoDirty[id].ts === job.ts) delete st.photoDirty[id];
      if (job.del) delete st.hashes[k]; else st.hashes[k] = h;
      saveState();
    }
  }

  // ---------- Turning sync on / off ----------
  async function photoIds() { try { return Object.keys(await A.Photos.all()); } catch (e) { return []; } }
  async function start(code, mode) {
    const ks = await keysFor(code);
    st = { code, space: ks.space, cursor: 0, hashes: {}, dirty: {}, photoDirty: {}, offset: 0, lastSync: 0, since: Date.now() };
    key = ks.key;
    if (mode === 'join') {
      // Probe first: a mistyped code would silently start a new, empty sync.
      const probe = await post('/sync/pull', { since: 0 });
      if (!probe.items.length && !confirm('مفيش بيانات متزامنة على الكود ده. متأكد إنه الكود الصح؟\n\n«موافق» يبدأ مزامنة جديدة بالكود ده.')) { st = null; key = null; return false; }
    }
    const now = serverNow();
    for (const k of Object.keys(seen)) delete seen[k];
    for (const [k, r] of Sync.records(A.db)) { st.dirty[k] = mode === 'join' ? Sync.localTime(k, r) : now; seen[k] = Sync.hash(JSON.stringify(r)); }
    for (const id of await photoIds()) st.photoDirty[id] = { ts: mode === 'join' ? 0 : now, del: false };
    st.fileDirty = {}; st.fileChunks = {};
    for (const id of await A.Files.keys().catch(() => [])) st.fileDirty[id] = { ts: mode === 'join' ? 0 : now, del: false };
    saveState(); status = 'idle';
    await run();
    return true;
  }
  // 5.7.2: a 5xx on one record is retried on the next syncs; after 3 in a
  // row that record is set aside like a refused one so the rest keeps going.
  // Whole-server problems (offline, space full, the database's daily write
  // allowance used up) stop the cycle and are retried later — they are never
  // blamed on one record.
  const QUOTA = /exceeded|limit|overloaded|too many requests|internal error/i;
  const hard = e => !e.status || e.status === 507 || e.status === 429 || e.status === 503 || QUOTA.test(e.message || '');
  function failOne(k, e) {
    st.fails = st.fails || {};
    if (e.status < 500) { st.fails[k] = 3; } else st.fails[k] = (st.fails[k] || 0) + 1;
    if (st.fails[k] >= 3) { st.rejected = st.rejected || {}; if (!st.rejected[k]) refusedNote(k, e.message); st.rejected[k] = { why: e.message, at: Date.now() }; return true; }
    return false;
  }
  const passOne = k => { if (st.fails) delete st.fails[k]; if (st.rejected) delete st.rejected[k]; };
  let softError = null;
  // 5.7.3: put back what 5.7.2 set aside only because the server was down
  // (500 / daily write limit) — it was never the record's fault.
  if (st && st.rejected) {
    let moved = 0;
    for (const [k, r] of Object.entries(st.rejected)) {
      if (!/server error|D1_ERROR|exceeded|limit|HTTP 5/i.test((r && r.why) || '')) continue;
      delete st.rejected[k]; if (st.fails) delete st.fails[k]; moved++;
      if (k.startsWith('p:')) { st.photoDirty = st.photoDirty || {}; st.photoDirty[k.slice(2)] = { ts: Date.now(), del: false }; }
      else if (k.startsWith('fc:')) { st.fileDirty = st.fileDirty || {}; st.fileDirty[k.slice(3)] = { ts: Date.now() }; }
      else st.dirty[k] = Date.now();
    }
    if (moved) saveState();
  }
  // Tell once, in words, what stayed on this device (5.7.1).
  function refusedNote(k, why) {
    const id = k.slice(k.indexOf(':') + 1), db = A.db;
    const what = k.startsWith('n:') ? 'الملاحظة «' + (((db.notes || []).find(n => n.id === id) || {}).title || 'بدون عنوان') + '»'
      : k.startsWith('t:') ? 'المهمة «' + (((db.tasks || []).find(t => t.id === id) || {}).title || '') + '»'
      : k.startsWith('p:') ? 'صورة' : k.startsWith('fc:') ? 'ملف مرفق' : 'عنصر';
    A.toast(what + (/large/.test(why || '') ? ' كبيرة على المزامنة' : ' ما اتقبلتش في المزامنة') + ' — هتفضل على الجهاز ده بس، وباقي المزامنة شغالة.');
  }
  function stop() { st = null; key = null; saveState(); setStatus('off'); }

  // ---------- UI ----------
  function statusText() {
    if (!st) return '';
    if (status === 'syncing') return 'جارٍ المزامنة…';
    if (status === 'error') return lastError === 'full' ? 'مساحة المزامنة امتلأت' : lastError === 'server' ? (/exceeded|limit/i.test(lastDetail) ? 'الخادم وصل لحده اليومي — تغييراتك محفوظة وهتتزامن لوحدها بعد 3 الفجر' : 'الخادم رفض المزامنة (' + (lastDetail || '؟') + ') — هنحاول تاني') : 'مش متصل — هتتزامن لما يرجع النت';
    if (!st.lastSync) return 'في انتظار أول مزامنة';
    const pend = Object.keys(st.dirty).length + Object.keys(st.photoDirty).length + Object.keys(st.fileDirty || {}).length;
    const rej = Object.keys(st.rejected || {}).length;
    return 'متزامن ✓ · ' + A.F.time(new Date(st.lastSync)) + (pend ? ' · ' + pend + ' تغيير منتظر' : '') + (rej ? ' · ' + rej + ' ما اتزامنش' : '');
  }
  function setStatus(s) {
    status = s;
    const el = document.getElementById('syncStatus'); if (el) el.textContent = statusText();
    el && el.classList.toggle('bad', s === 'error');
    const sb = document.getElementById('sbSync'); if (sb) { sb.querySelector('span').textContent = statusText(); sb.classList.toggle('bad', s === 'error'); }
  }
  const pretty = norm => 'EGO-' + norm.match(/.{1,4}/g).join('-');
  const joinLink = () => location.origin + location.pathname + '#sync=' + pretty(st.code);

  EXT.settingsExtra = function () {
    if (!url()) return '';
    if (!st) return `<div class="group-title">المزامنة</div><div class="group">
        <button class="item btn" data-act="syncCreate">${A.icon('repeat')} تشغيل المزامنة على هذا الجهاز</button>
        <button class="item btn" data-act="syncJoinOpen">${A.icon('lock')} عندي كود مزامنة من جهاز تاني</button></div>
      <div class="group-foot">افتح مهامك وملاحظاتك وصورك من أي جهاز: الآيفون، الآيباد، أو الكمبيوتر. كل حاجة بتتشفر على جهازك قبل ما تطلع، من غير حساب ولا إيميل.</div>`;
    return `<div class="group-title">المزامنة</div><div class="group">
        <div class="item"><span>الحالة</span><span class="val sync-status" id="syncStatus">${esc(statusText())}</span></div>
        <button class="item btn" data-act="syncNow">${A.icon('repeat')} مزامنة الآن</button>
        <button class="item btn" data-act="syncAddDevice">${A.icon('plus')} إضافة جهاز تاني</button>
        <button class="item btn red" data-act="syncStop">إيقاف المزامنة على هذا الجهاز</button></div>
      <div class="group-foot">التغييرات بتتزامن لوحدها كل ما تعدّل وكل ما تفتح التطبيق. لو عدّلت نفس الحاجة على جهازين، آخر تعديل هو اللي بيفضل.</div>`;
  };
  EXT.sidebarExtra.push(() => !url() ? '' : `<button class="sb-sync ${status === 'error' ? 'bad' : ''}" id="sbSync" data-act="tab" data-v="settings" title="المزامنة">${A.icon('repeat')}<span>${st ? esc(statusText()) : 'المزامنة متوقفة'}</span></button>`);
  EXT.miniSheets.push('syncAdd', 'syncJoin');
  EXT.sheets.syncAdd = function () {
    if (!st) return '';
    return `<div class="qa"><div class="row"><h3 class="head" style="margin:6px 0 0;font-size:17px">إضافة جهاز تاني</h3><span class="spacer"></span><button class="text-btn" data-act="close">تم</button></div>
      <p class="subtle small" style="line-height:1.8;margin:12px 2px 8px">ده كود المزامنة بتاعك. <b>أي حد معاه الكود يقدر يشوف بياناتك</b>، فما تبعتهوش لحد غيرك.</p>
      <div class="sync-code" id="syncCode" dir="ltr">${pretty(st.code)}</div>
      <div class="qa-row"><button class="btn-main" style="flex:1" data-act="syncCopyCode">نسخ الكود</button><button class="btn-ghost" style="flex:1" data-act="syncCopyLink">نسخ رابط الربط</button></div>
      <div class="group" style="margin-top:14px">
        <div class="item sync-step"><b>آيفون أو آيباد</b><span>افتح EGO FOCUS من أيقونته ← الإعدادات ← «عندي كود مزامنة» والصق الكود.</span></div>
        <div class="item sync-step"><b>كمبيوتر</b><span>ابعت رابط الربط لنفسك وافتحه في المتصفح، أو افتح التطبيق والصق الكود من الإعدادات.</span></div></div>
      <p class="group-foot">على الآيفون، التطبيق اللي على الشاشة الرئيسية ليه بيانات منفصلة عن Safari، فالصق الكود جوه التطبيق نفسه.</p></div>`;
  };
  EXT.sheets.syncJoin = function () {
    return `<div class="qa"><div class="row"><h3 class="head" style="margin:6px 0 0;font-size:17px">ربط بالمزامنة</h3><span class="spacer"></span><button class="text-btn" data-act="close">إلغاء</button></div>
      <p class="subtle small" style="line-height:1.8;margin:12px 2px 8px">من الجهاز اللي عليه المزامنة: الإعدادات ← المزامنة ← «إضافة جهاز تاني» ← نسخ الكود، والصقه هنا.</p>
      <input class="field sync-input" id="syncCodeInput" dir="ltr" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="EGO-XXXX-XXXX-…" value="${esc(ui.syncPrefill || '')}">
      <div class="pin-err" id="syncErr"></div>
      <button class="btn-main wide" data-act="syncJoin">ربط الجهاز ده</button>
      <p class="group-foot">بيانات الجهاز ده هتتدمج مع البيانات المتزامنة، ومفيش حاجة هتتمسح.</p></div>`;
  };
  async function copy(text, msg) {
    try { await navigator.clipboard.writeText(text); A.toast(msg); }
    catch (e) { prompt('انسخ:', text); }
  }
  Object.assign(EXT.acts, {
    syncCreate: async () => {
      if (!confirm('تشغيل المزامنة؟ هيتعمل كود سري تربط بيه أجهزتك، والبيانات هتتشفر على جهازك قبل ما تطلع.')) return;
      const bytes = crypto.getRandomValues(new Uint8Array(20));
      await start(Sync.normCode(Sync.makeCode(bytes)), 'create');
      A.render(); A.openSheet('syncAdd');
    },
    syncJoinOpen: () => { ui.syncPrefill = ''; A.openSheet('syncJoin'); setTimeout(() => document.getElementById('syncCodeInput')?.focus(), 80); },
    syncJoin: async () => {
      const input = document.getElementById('syncCodeInput'), err = document.getElementById('syncErr');
      const code = Sync.normCode(input && input.value);
      if (!code) { err.textContent = 'الكود مش صحيح — لازم يكون زي EGO-XXXX-… (32 حرف ورقم).'; return; }
      if ((A.db.notes || []).some(n => n.locked)) { err.textContent = 'فيه ملاحظات مقفلة على الجهاز ده: افتح قفلها الأول (قائمة الملاحظة ← إزالة القفل)، وبعدين اربط.'; return; }
      err.textContent = 'جارٍ الربط…';
      try {
        if (!(await start(code, 'join'))) { err.textContent = ''; return; }
        ui.sheet = null; ui.syncPrefill = ''; A.applyTheme(); A.render();
        A.toast('اتربط الجهاز ده بالمزامنة ✓');
      } catch (e) { st = null; key = null; saveState(); err.textContent = 'تعذر الاتصال بالخادم — اتأكد من النت وجرّب تاني.'; }
    },
    syncNow: () => runNow(),
    syncAddDevice: () => A.openSheet('syncAdd'),
    syncCopyCode: () => copy(pretty(st.code), 'نُسخ كود المزامنة.'),
    syncCopyLink: () => copy(joinLink(), 'نُسخ رابط الربط — افتحه على الجهاز التاني.'),
    syncStop: () => {
      if (!confirm('إيقاف المزامنة على الجهاز ده؟ بياناتك هتفضل على الجهاز، بس مش هتتزامن تاني إلا لو ربطته بالكود من جديد.')) return;
      stop(); A.render(); A.toast('اتوقفت المزامنة على الجهاز ده.');
    }
  });

  // ---------- Triggers ----------
  EXT.onVisible.push(() => schedule(200));
  EXT.onHidden.push(() => { if (st && (Object.keys(st.dirty).length || Object.keys(st.photoDirty).length)) run(); });
  setInterval(() => { if (st && !document.hidden) run(); }, 30000);
  // Join link: #sync=EGO-… (the fragment never reaches any server).
  const fromLink = Sync.normCode(location.hash);
  if (fromLink) {
    history.replaceState(null, '', location.pathname + location.search);
    if (!st) { ui.tab = 'settings'; ui.syncPrefill = pretty(fromLink); setTimeout(() => A.openSheet('syncJoin'), 300); }
  }
  if (st) schedule(600);

  // Test hook (automated browser tests only).
  // Waits for a sync already in progress, then runs a full cycle.
  async function runNow() { while (running) await new Promise(r => setTimeout(r, 40)); await run(); while (running) await new Promise(r => setTimeout(r, 40)); }
  window.__egoSync = { run: runNow, state: () => st, status: () => status, scan, busy: () => running, space: () => (st ? st.space : null), pulledAt: () => pulledAt };
});
