/* EGO FOCUS — web app (PWA). All data stays in this browser's local storage on the device. */
(function () {
  'use strict';
  const { D, Recurrence, parse, reminderLabel, ALLOWED_OFFSETS, Format } = window.EGOCore;

  // ---------- Constants ----------
  const PRIORITIES = [['low', 'منخفضة'], ['normal', 'عادية'], ['high', 'مرتفعة'], ['urgent', 'عاجلة']];
  const PRANK = { low: 0, normal: 1, high: 2, urgent: 3 };
  const CATEGORIES = [['work', 'العمل', 'briefcase'], ['finance', 'المالية', 'cash'], ['personal', 'شخصي', 'user'],
    ['learning', 'التعلم', 'book'], ['health', 'الصحة', 'heart'], ['other', 'أخرى', 'grid']];
  const RECURRENCES = [['none', 'بدون تكرار'], ['daily', 'يومياً'], ['weekly', 'أسبوعياً'], ['monthly', 'شهرياً']];
  const label = (list, key) => (list.find(x => x[0] === key) || list[0])[1];
  const KEY = 'egofocus.data.v1';
  const EXAMPLES = ['ذكرني بمراجعة الفواتير بكرة الساعة 10 صباحاً', 'أضف مهمة شراء مستلزمات المكتب يوم الأحد',
    'عندي اجتماع غداً الساعة 3 عصراً', 'ذكرني بدفع الإيجار يوم 1 من الشهر'];

  // ---------- Icons ----------
  const P = {
    home: '<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    calendar: '<rect x="3" y="4" width="18" height="17" rx="3"/><path d="M3 9h18M8 2v4M16 2v4"/>',
    chart: '<path d="M5 20V10M12 20V4M19 20v-7"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', plusc: '<circle cx="12" cy="12" r="10"/><path d="M12 8v8M8 12h8"/>',
    mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
    check: '<path d="M5 12l5 5L20 7"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 16.5v.5"/>', bell: '<path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.9 1.9 0 0 0 3.4 0"/>',
    repeat: '<path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>', trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 15h10l1-15"/>',
    prev: '<path d="M9 6l6 6-6 6"/>', next: '<path d="M15 6l-6 6 6 6"/>', sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    briefcase: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5h6v2"/>', cash: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>', book: '<path d="M4 4h6a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H4zM20 4h-6a3 3 0 0 0-1 .2"/><path d="M20 4v14h-7"/>',
    heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8z"/>', grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    hour: '<path d="M6 2h12M6 22h12M7 2c0 6 10 6 10 10S7 16 7 22M17 2c0 6-10 6-10 10s10 4 10 10"/>', lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    share: '<path d="M12 3v13M7 8l5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>', msg: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
    star: '<path d="M12 3l2.7 5.6 6.1.8-4.5 4.2 1.1 6-5.4-3-5.4 3 1.1-6L3.2 9.4l6.1-.8z"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>', expand: '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>',
    bulb: '<path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z"/>', drive: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M7 15h.01M11 15h6"/>'
  };
  const icon = (n) => '<svg class="i" viewBox="0 0 24 24" aria-hidden="true">' + (P[n] || '') + '</svg>';
  const ART = {
    sun: '<svg class="art" viewBox="0 0 120 90" aria-hidden="true"><circle cx="60" cy="46" r="26" fill="var(--gold-soft)"/><circle cx="60" cy="46" r="14" fill="var(--gold)"/><path d="M60 8v8M60 76v8M22 46h8M90 46h8M33 19l6 6M81 67l6 6M33 73l6-6M81 25l6-6" stroke="var(--gold)" stroke-width="3" stroke-linecap="round"/></svg>',
    cal: '<svg class="art" viewBox="0 0 120 90" aria-hidden="true"><rect x="26" y="18" width="68" height="58" rx="14" fill="var(--primary-soft)"/><rect x="26" y="18" width="68" height="16" rx="8" fill="var(--primary)"/><circle cx="46" cy="52" r="5" fill="var(--primary)"/><circle cx="60" cy="52" r="5" fill="var(--gold)"/><circle cx="74" cy="52" r="5" fill="var(--primary-soft)" stroke="var(--primary)" stroke-width="2"/></svg>',
    done: '<svg class="art" viewBox="0 0 120 90" aria-hidden="true"><circle cx="60" cy="45" r="32" fill="var(--primary-soft)"/><circle cx="60" cy="45" r="20" fill="var(--primary)"/><path d="M51 45l6 6 12-13" stroke="var(--on-primary)" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/><circle cx="96" cy="22" r="4" fill="var(--gold)"/><circle cx="24" cy="66" r="3" fill="var(--coral)"/></svg>',
    list: '<svg class="art" viewBox="0 0 120 90" aria-hidden="true"><rect x="22" y="18" width="76" height="16" rx="8" fill="var(--primary-soft)"/><rect x="22" y="40" width="76" height="16" rx="8" fill="var(--gold-soft)"/><rect x="22" y="62" width="50" height="12" rx="6" fill="var(--primary-soft)"/><circle cx="34" cy="26" r="4" fill="var(--primary)"/><circle cx="34" cy="48" r="4" fill="var(--gold)"/></svg>'
  };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------- Formatting ----------
  const LOC = 'ar-u-nu-latn-ca-gregory';
  const fmt = (opts) => new Intl.DateTimeFormat(LOC, opts);
  const F = {
    time: d => fmt({ hour: 'numeric', minute: '2-digit' }).format(d),
    dayMonth: d => fmt({ weekday: 'long', day: 'numeric', month: 'long' }).format(d),
    fullDate: d => fmt({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(d),
    short: d => fmt({ day: 'numeric', month: 'short' }).format(d),
    monthYear: d => fmt({ month: 'long', year: 'numeric' }).format(d),
    wdShort: d => fmt({ weekday: 'short' }).format(d),
    dateTime: d => fmt({ weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(d),
    full: d => fmt({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(d),
    pct: v => Math.round(v * 100) + '٪'
  };
  const toLocalInput = d => { const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
  const fromLocalInput = s => { const d = new Date(s); return isNaN(d) ? null : d; };

  // ---------- Store ----------
  const defaults = { tasks: [], events: [], fired: [], focusSessions: [], settings: { appearance: 'system', remindersEnabled: true, defaultReminder: 0, briefEnabled: false, briefTime: '08:00', lastBrief: '',
    deviceId: '', pushEnabled: false, pushShowTitles: true, top3: null, briefDismissed: '', lastBackupAt: '', backupRemindDismissedAt: '' } };
  let db;
  function load() {
    try { db = JSON.parse(localStorage.getItem(KEY)) || null; } catch (e) { db = null; }
    if (!db) db = JSON.parse(JSON.stringify(defaults));
    db.settings = Object.assign({}, defaults.settings, db.settings || {});
    db.fired = db.fired || [];
    db.focusSessions = window.EGOCore.Focus.sanitize(db.focusSessions);
    db.settings.top3 = window.EGOCore.Home.sanitizeTop3(db.settings.top3, now());
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(db)); }
    catch (e) { toast('تعذر الحفظ على الجهاز — المساحة ممتلئة؟'); }
  }
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
  const due = t => new Date(t.due);
  const now = () => new Date();
  const cleanMinute = d => { const x = new Date(d); x.setSeconds(0, 0); return x; };

  const S = {
    pending() { return db.tasks.filter(t => !t.completed).sort((a, b) => (due(a) - due(b)) || (PRANK[b.priority] - PRANK[a.priority])); },
    overdue() { const n = now(); return S.pending().filter(t => due(t) < n); },
    todayOpen() { const n = now(); return S.pending().filter(t => due(t) >= n && D.sameDay(due(t), n)); },
    upcoming() { const end = D.addDays(D.startOfDay(now()), 1); return S.pending().filter(t => due(t) >= end); },
    completed() { return db.tasks.filter(t => t.completed).sort((a, b) => new Date(b.completedAt || b.updatedAt) - new Date(a.completedAt || a.updatedAt)); },
    get(id) { return db.tasks.find(t => t.id === id); },
    add(draft) {
      const title = (draft.title || '').trim(); if (!title) return null;
      const d = cleanMinute(draft.due), ts = now().toISOString();
      const t = { id: uid(), title, details: (draft.details || '').trim(), notes: (draft.notes || '').trim(), due: d.toISOString(),
        priority: draft.priority || 'normal', category: draft.category || 'personal', recurrence: draft.recurrence || 'none',
        anchorDay: draft.recurrence === 'monthly' ? d.getDate() : 0, offsets: [...new Set(draft.offsets || [])].sort((a, b) => a - b),
        completed: false, completedAt: null, createdAt: ts, updatedAt: ts, noteId: draft.noteId || null };
      db.tasks.push(t); persist(); return t;
    },
    update(t, draft) {
      const title = (draft.title || '').trim(); if (!title) return;
      const d = cleanMinute(draft.due); const changed = d.getTime() !== due(t).getTime() || draft.recurrence !== t.recurrence;
      Object.assign(t, { title, details: (draft.details || '').trim(), notes: (draft.notes || '').trim(), due: d.toISOString(),
        priority: draft.priority, category: draft.category, recurrence: draft.recurrence, offsets: [...new Set(draft.offsets)].sort((a, b) => a - b), updatedAt: now().toISOString() });
      if (draft.recurrence !== 'monthly') t.anchorDay = 0; else if (changed || !t.anchorDay) t.anchorDay = d.getDate();
      persist();
    },
    toggle(t) {
      const n = now();
      if (t.completed) {
        t.completed = false; t.completedAt = null;
        const mine = db.events.filter(e => e.taskId === t.id).sort((a, b) => new Date(b.completedAt) - new Date(a.completedAt));
        if (mine[0]) db.events = db.events.filter(e => e !== mine[0]);
      } else {
        db.events.push({ id: uid(), taskId: t.id, category: t.category, completedAt: n.toISOString(), scheduledFor: t.due });
        if (t.recurrence === 'none') { t.completed = true; t.completedAt = n.toISOString(); }
        else t.due = Recurrence.nextOccurrence(due(t), n, t.recurrence, t.anchorDay).toISOString();
      }
      t.updatedAt = n.toISOString(); buzz(t.completed || t.recurrence !== 'none' ? 30 : 15); persist();
    },
    remove(t) {
      const idx = db.tasks.indexOf(t), events = db.events.filter(e => e.taskId === t.id);
      db.tasks = db.tasks.filter(x => x !== t); db.events = db.events.filter(e => e.taskId !== t.id); persist();
      undoBar('حُذفت «' + t.title + '»', () => { db.tasks.splice(Math.min(idx, db.tasks.length), 0, t); db.events.push(...events); persist(); });
    },
    postpone(t) {
      const from = t.due, to = window.EGOCore.Swipe.postponeDate(due(t), now());
      t.due = to.toISOString(); t.updatedAt = now().toISOString(); persist();
      undoBar('أُجّلت «' + t.title + '» لبكرة', () => { t.due = from; persist(); });
    },
    toggleUndo(t) {
      const snap = { completed: t.completed, completedAt: t.completedAt, due: t.due };
      const wasRecurring = t.recurrence !== 'none' && !t.completed;
      S.toggle(t);
      undoBar(wasRecurring ? 'أُنجزت «' + t.title + '» وانتقلت للموعد التالي' : (snap.completed ? 'أُعيد فتح «' + t.title + '»' : 'أُنجزت «' + t.title + '»'), () => {
        const mine = db.events.filter(e => e.taskId === t.id).sort((a, b) => new Date(b.completedAt) - new Date(a.completedAt));
        if (!snap.completed && mine[0]) db.events = db.events.filter(e => e !== mine[0]);
        Object.assign(t, snap); persist();
      });
    },
    itemsOn(day) {
      const out = [];
      for (const t of db.tasks) {
        if (D.sameDay(due(t), day)) out.push({ t, date: due(t), proj: false });
        else if (!t.completed && t.recurrence !== 'none' && Recurrence.occursOn(day, due(t), t.recurrence, t.anchorDay))
          out.push({ t, date: D.atTime(day, due(t).getHours(), due(t).getMinutes()), proj: true });
      }
      return out.sort((a, b) => a.date - b.date);
    },
    interval(period) {
      const n = now();
      if (period === 'day') { const s = D.startOfDay(n); return [s, D.addDays(s, 1)]; }
      if (period === 'week') { const s = D.startOfWeek(n); return [s, D.addDays(s, 7)]; }
      const s = D.startOfMonth(n); return [s, D.addMonths(s, 1)];
    },
    stats(period) {
      const [s, e] = S.interval(period), n = now();
      const completed = db.events.filter(x => { const d = new Date(x.completedAt); return d >= s && d < e; }).length;
      const open = S.pending().filter(t => due(t) >= s && due(t) < e);
      const overdue = open.filter(t => due(t) < n).length;
      const pending = open.length - overdue, total = completed + pending + overdue;
      return { s, e, completed, pending, overdue, total, rate: total ? completed / total : 0 };
    }
  };
  function persist() { save(); render(); Push.sync(); updateBadge(); }
  const buzz = p => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) { /* iOS Safari: unsupported */ } };
  function updateBadge() {
    try {
      if (!navigator.setAppBadge) return;
      const c = S.overdue().length + S.todayOpen().length;
      if (c > 0) navigator.setAppBadge(c); else navigator.clearAppBadge && navigator.clearAppBadge();
    } catch (e) { /* badge unsupported */ }
  }
  function streak() {
    const days = new Set(db.events.map(e => D.startOfDay(new Date(e.completedAt)).getTime()));
    let d = D.startOfDay(now()); if (!days.has(d.getTime())) d = D.addDays(d, -1);
    let n = 0; while (days.has(d.getTime())) { n++; d = D.addDays(d, -1); }
    return n;
  }

  // ---------- Reminders (while the app is open) ----------
  function plannedReminders() {
    if (!db.settings.remindersEnabled) return [];
    const n = now(), out = [];
    for (const t of db.tasks) {
      if (t.completed || !t.offsets.length) continue;
      let occ = due(t);
      if (t.recurrence !== 'none' && occ <= n) occ = Recurrence.nextOccurrence(occ, n, t.recurrence, t.anchorDay);
      for (const o of t.offsets) out.push({ id: `${t.id}|${o}|${occ.getTime()}`, t, offset: o, occ, fire: D.addMinutes(occ, -o) });
    }
    return out;
  }
  async function notify(title, body, toastOnly) {
    toast(body);
    if (toastOnly) return; // the server push delivers the system notification
    try {
      if ('Notification' in window && Notification.permission === 'granted') {
        const reg = await navigator.serviceWorker?.getRegistration();
        if (reg) reg.showNotification(title, { body, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', lang: 'ar', dir: 'rtl' });
        else new Notification(title, { body, icon: 'icons/icon-192.png' });
      }
    } catch (e) { /* toast already shown */ }
  }
  function checkReminders() {
    const n = now(), windowStart = D.addMinutes(n, -10); // catch up on anything missed in the last 10 min
    let changed = false;
    for (const r of plannedReminders()) {
      if (r.fire <= n && r.fire >= windowStart && !db.fired.includes(r.id)) {
        db.fired.push(r.id); changed = true;
        notify('EGO FOCUS', reminderText(r.t, r.offset, r.occ), db.settings.pushEnabled);
      }
    }
    const s = db.settings;
    if (s.briefEnabled) {
      const [h, m] = s.briefTime.split(':').map(Number), at = D.atTime(n, h, m), key = D.startOfDay(n).toDateString();
      if (n >= at && n - at < 30 * 60000 && s.lastBrief !== key) {
        s.lastBrief = key; changed = true;
        const c = S.todayOpen().length + S.overdue().length;
        if (!db.settings.pushEnabled) notify('صباحك منظّم مع EGO FOCUS', c ? `لديك ${c} مهمة تنتظرك اليوم. ركّز على ما يهمك.` : 'لا مهام متبقية اليوم. ركّز على ما يهمك.');
      }
    }
    if (db.fired.length > 400) { db.fired = db.fired.slice(-200); changed = true; }
    if (changed) save();
  }

  // ---------- Server push (reminders while the app is closed) ----------
  const Push = {
    url: () => (window.EGO_PUSH_URL || '').replace(/\/$/, ''),
    available: () => !!(Push.url() && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window),
    deviceId() { if (!db.settings.deviceId) { db.settings.deviceId = uid(); save(); } return db.settings.deviceId; },
    async post(path, body) {
      const r = await fetch(Push.url() + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ deviceId: Push.deviceId() }, body)) });
      if (!r.ok) throw new Error('HTTP ' + r.status); return r.json();
    },
    async enable() {
      const perm = await Notification.requestPermission(); // must run directly from the tap
      if (perm !== 'granted') { toast('لم يتم السماح بالإشعارات. فعّلها من إعدادات الآيفون ← الإشعارات ← EGO FOCUS.'); render(); return; }
      try {
        const reg = await navigator.serviceWorker.ready;
        const { publicKey } = await (await fetch(Push.url() + '/vapid')).json();
        const key = Uint8Array.from(atob(publicKey.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((publicKey.length + 3) % 4)), c => c.charCodeAt(0));
        let sub = await reg.pushManager.getSubscription();
        if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
        await Push.post('/subscribe', { subscription: sub.toJSON() });
        db.settings.pushEnabled = true; save(); await Push.sync(true); render();
        toast('تم التفعيل: ستصلك التذكيرات حتى والتطبيق مغلق.');
      } catch (e) { toast('تعذر تفعيل الإشعارات: ' + e.message); render(); }
    },
    async disable() {
      db.settings.pushEnabled = false; save(); render();
      try { await Push.post('/unsubscribe', {}); const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription(); await sub?.unsubscribe(); } catch (e) { /* offline: server drops it later */ }
    },
    reminders() {
      const n = now(), horizon = D.addDays(n, 30), out = [], s = db.settings;
      if (s.remindersEnabled) for (const t of db.tasks) {
        if (t.completed || !t.offsets.length) continue;
        let occ = due(t); if (t.recurrence !== 'none' && occ <= n) occ = Recurrence.nextOccurrence(occ, n, t.recurrence, t.anchorDay);
        for (let k = 0; k < 40 && occ <= horizon; k++) {
          for (const o of t.offsets) {
            const at = D.addMinutes(occ, -o);
            if (at > n) out.push({ id: `${t.id}|${o}|${occ.getTime()}`, at: at.getTime(), title: 'EGO FOCUS', body: s.pushShowTitles ? reminderText(t, o, occ) : 'لديك تذكير بمهمة — افتح EGO FOCUS' });
          }
          if (t.recurrence === 'none') break;
          occ = Recurrence.next(occ, t.recurrence, t.anchorDay);
        }
      }
      if (s.briefEnabled) {
        const [h, m] = s.briefTime.split(':').map(Number);
        for (let i = 0; i < 14; i++) {
          const at = D.atTime(D.addDays(n, i), h, m); if (at <= n) continue;
          const c = S.itemsOn(at).filter(x => !x.t.completed).length;
          out.push({ id: 'brief|' + at.getTime(), at: at.getTime(), title: 'صباحك منظّم مع EGO FOCUS', body: c ? `لديك ${c} مهمة اليوم. ركّز على ما يهمك.` : 'ركّز على ما يهمك. افتح التطبيق لتخطيط يومك.' });
        }
      }
      const fs = window.EGOCore.Focus.active(db.focusSessions || []);
      const fEnd = fs && window.EGOCore.Focus.endsAt(fs);
      if (fEnd && fEnd > n) out.push({ id: 'focus|' + fs.id + '|' + fEnd.getTime(), at: fEnd.getTime(), title: 'EGO FOCUS — انتهى التركيز', body: s.pushShowTitles ? 'انتهت جلسة التركيز «' + fs.title + '». أحسنت!' : 'انتهت جلسة التركيز. أحسنت!' });
      return out.sort((a, b) => a.at - b.at).slice(0, 300);
    },
    _timer: null,
    sync(immediate) {
      if (!db.settings.pushEnabled || !Push.available()) return Promise.resolve();
      clearTimeout(Push._timer);
      return new Promise(res => { Push._timer = setTimeout(() => Push.post('/sync', { reminders: Push.reminders() }).catch(() => {}).finally(res), immediate ? 0 : 1200); });
    },
    async test() { try { const r = await Push.post('/test', {}); toast(r.ok ? 'أُرسل تنبيه من الخادم — اقفل التطبيق وانتظر ثوانٍ.' : 'لم يُقبل التنبيه (رمز ' + r.status + ').'); } catch (e) { toast('تعذر الاتصال بالخادم.'); } }
  };
  function reminderText(t, o, occ) {
    const span = { 15: '15 دقيقة', 30: '30 دقيقة', 60: 'ساعة' }[o] || (o + ' دقيقة');
    return o === 0 ? 'حان الآن موعد: ' + t.title : o === 1440 ? 'غداً الساعة ' + F.time(occ) + ': ' + t.title : 'بعد ' + span + ' (' + F.time(occ) + '): ' + t.title;
  }

  // ---------- Extension hooks (used by notes.js) ----------
  const EXT = { views: {}, sheets: {}, acts: {}, tabs: [], swipe: {}, page: null, calendarExtra: null, editorExtra: null, onVisible: [], onHidden: [], miniSheets: [] };

  // ---------- UI state ----------
  const ui = { tab: 'home', sheet: null, editId: null, editDraft: null, calMonth: D.startOfMonth(new Date()), calSel: D.startOfDay(new Date()),
    period: 'week', showAllDone: false, homeSearchOpen: false, homeSearch: '', filter: 'open', search: '', taskFilter: 'all', taskSearch: '', assistant: null };
  const $app = () => document.getElementById('app');

  function applyTheme() {
    const a = db.settings.appearance;
    const dark = a === 'dark' || (a === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#0F1012' : '#F6F4EF');
  }

  // ---------- Components ----------
  function taskRow(t, opt = {}) {
    const d = opt.date || due(t), n = now();
    const late = !opt.proj && !t.completed && d < n;
    const when = (opt.timeOnly || D.sameDay(d, n)) ? F.time(d) : F.dateTime(d);
    const cat = CATEGORIES.find(c => c[0] === t.category) || CATEGORIES[2];
    const badge = !t.completed && (t.priority === 'high' || t.priority === 'urgent') ? `<span class="badge">${label(PRIORITIES, t.priority)}</span>` : '';
    const inTop3 = db.settings.top3 && db.settings.top3.ids.includes(t.id);
    const star = opt.star && !opt.proj && (inTop3 || (!t.completed && due(t) < D.addDays(D.startOfDay(n), 1)))
      ? `<button class="star-btn ${inTop3 ? 'on' : ''}" data-act="top3" data-id="${t.id}" aria-label="${inTop3 ? 'إزالة من أهم 3' : 'إضافة لأهم 3 اليوم'}">${icon('star')}</button>` : '';
    const row = `<div class="task p-${t.priority} ${t.completed ? 'done' : ''}" data-act="edit" data-id="${t.id}">
      <button class="check" data-act="toggle" data-id="${t.id}" ${opt.proj ? 'disabled' : ''} aria-label="${t.completed ? 'إعادة فتح' : 'إكمال'} ${esc(t.title)}">${icon('check')}</button>
      <div class="body"><div class="title">${esc(t.title)}</div>
        ${t.details ? `<div class="details">${esc(t.details)}</div>` : ''}
        <div class="meta"><span class="${late ? 'late' : ''}">${icon(late ? 'alert' : 'clock')} ${when}</span><span>${icon(cat[2])} ${cat[1]}</span>
        ${t.recurrence !== 'none' ? `<span>${icon('repeat')} ${label(RECURRENCES, t.recurrence)}</span>` : ''}
        ${t.offsets.length && !t.completed ? `<span>${icon('bell')}</span>` : ''}</div></div>${badge}${star}</div>`;
    if (opt.proj) return `<div class="swipe">${row}</div>`;
    return `<div class="swipe ${t.completed ? '' : 'can-postpone'}" data-swipe="${t.id}"><div class="swipe-bg"><span class="done">${icon('check')} ${t.completed ? 'إعادة فتح' : 'تم'}</span><span class="del">${t.completed ? icon('trash') + ' حذف' : icon('clock') + ' تأجيل لبكرة'}</span></div>${row}</div>`;
  }
  const empty = (art, title, msg) => `<div class="empty">${ART[art] || ART.list}<b>${title}</b><p>${msg}</p></div>`;
  const secHead = (title, count, cls = '') => `<div class="sec-head ${cls}"><h2>${title}</h2>${count != null ? `<span class="count">${count}</span>` : ''}</div>`;
  function ring(v, size = 84, stroke = 9, color = 'var(--gold)', track = 'var(--ring-track)') {
    const r = (100 - stroke) / 2, c = 2 * Math.PI * r;
    return `<div class="ring" style="width:${size}px;height:${size}px"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="${r}" fill="none" stroke="${track}" stroke-width="${stroke}"/><circle class="prog" cx="50" cy="50" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${c * Math.min(Math.max(v, 0), 1)} ${c}"/></svg><div class="val">${F.pct(v)}</div></div>`;
  }
  const isStandalone = () => window.navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;

  // ---------- Views ----------
  function noteTitle(n) {
    if ((n.title || '').trim()) return n.title.trim();
    if (n.locked) return 'ملاحظة مقفلة';
    const text = (n.html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    return text.slice(0, 60) || 'ملاحظة بدون عنوان';
  }

  // One calm status line under the greeting (replaces the brief card and
  // the productivity hero): done/total plus what matters right now.
  function statusLineHtml(n) {
    const b = window.EGOCore.Home.brief(db.tasks, n, '', db.events);
    const st = S.stats('day');
    const done = `أنجزت <b class="num">${st.completed}</b> من <b class="num">${st.total}</b>`;
    let line, action = '';
    if (b.mode === 'morning') {
      const parts = [];
      if (b.todayCount) parts.push(`عندك <b class="num">${b.todayCount}</b> ${b.todayCount === 1 ? 'مهمة' : 'مهام'} اليوم`);
      if (b.overdue) parts.push(`<b class="num">${b.overdue}</b> متأخرة`);
      line = st.total ? done + (parts.length ? ' · ' + parts.join(' و') : ' · يومك مكتمل — أحسنت.')
        : (parts.length ? parts.join(' و') + '.' : 'لا مهام اليوم — يومك خفيف.');
    } else {
      line = st.total ? done + (b.remaining ? ` · متبقي <b class="num">${b.remaining}</b>.` : ' · لا شيء متبقٍ — أحسنت.')
        : 'لا مهام اليوم — يومك خفيف.';
      if (b.remaining) action = `<button class="status-act" data-act="rollRemaining">رحّل المتبقي لبكرة</button>`;
    }
    return `<div class="status-line"><span>${line}</span>${action}</div>`;
  }
  function top3Html(n) {
    const ids = db.settings.top3 ? db.settings.top3.ids : [];
    const items = ids.map(id => S.get(id)).filter(Boolean);
    if (!items.length) {
      const any = S.overdue().length + S.todayOpen().length;
      return any ? `<div class="top3-hint">${icon('star')} نجّم أي مهمة من قائمة اليوم لتختار <b>أهم 3</b> لليوم.</div>` : '';
    }
    return secHead('أهم 3 اليوم', items.filter(t => t.completed).length + '/' + items.length)
      + items.map(t => taskRow(t, { star: true })).join('');
  }
  function searchResultsHtml() {
    const q = ui.homeSearch.trim(); if (!q) return '';
    const notes = (db.notes || []).map(x => ({ id: x.id, title: noteTitle(x), locked: !!x.locked,
      text: x.locked ? '' : (x.html || '').replace(/<[^>]+>/g, ' '), updatedAt: x.updatedAt, raw: x }));
    const r = window.EGOCore.Home.search(db.tasks, notes, q);
    if (!r.tasks.length && !r.notes.length)
      return `<div class="search-results">${empty('list', 'لا نتائج', 'لا مهمة ولا ملاحظة تطابق «' + esc(q) + '».')}</div>`;
    let html = '<div class="search-results">';
    if (r.tasks.length) html += secHead('مهام', r.tasks.length) + r.tasks.map(t => taskRow(t, { star: true })).join('');
    if (r.notes.length) html += secHead('ملاحظات', r.notes.length) + r.notes.map(x =>
      `<button class="search-note" data-act="noteOpen" data-id="${x.id}">${icon('book')}<span><b>${esc(x.title)}</b><small>${x.locked ? 'ملاحظة مقفلة' : esc(x.text.replace(/\s+/g, ' ').trim().slice(0, 90))}</small></span></button>`).join('');
    return html + '</div>';
  }
  function timelineHtml(n) {
    const entries = S.itemsOn(n);
    const tl = window.EGOCore.Home.timeline(entries, n);
    const marker = `<div class="now-marker"><span>الآن · ${F.time(n)}</span></div>`;
    const row = x => `<div class="tl-row"><span class="tl-time">${x.date.getHours() === 0 && x.date.getMinutes() === 0 ? '—' : F.time(x.date)}</span><div class="tl-body">${taskRow(x.t, { date: x.date, proj: x.proj, timeOnly: true, star: true })}</div></div>`;
    let html = '<div class="timeline">';
    tl.timed.forEach((x, i) => { if (i === tl.nowIndex) html += marker; html += row(x); });
    if (tl.nowIndex >= tl.timed.length) html += marker;
    if (tl.untimed.length) html += `<div class="tl-untimed">بدون وقت محدد</div>` + tl.untimed.map(row).join('');
    return html + '</div>';
  }
  // One unified capture bar for tasks and notes: identical shape, mic,
  // details and add buttons — only the placeholder and the result differ.
  function captureBar(kind) {
    const note = kind === 'note';
    const id = note ? 'noteQuickInput' : 'quickInput';
    return `<form class="quick" data-form="${note ? 'noteQuick' : 'quick'}"><span class="lead">${icon('plusc')}</span><input id="${id}" placeholder="${note ? 'ملاحظة جديدة… اكتب العنوان' : 'مهمة جديدة… جرّب: اتصال بأحمد بكرة 9 الصبح'}" autocomplete="off" enterkeyhint="done">
        <button type="button" class="mic-btn" data-act="dictate" data-for="${id}" aria-label="${note ? 'إملاء صوتي لعنوان الملاحظة' : 'إملاء صوتي للمهمة'}">${icon('mic')}</button><button type="button" class="details-btn" data-act="captureDetails" data-kind="${kind}" aria-label="${note ? 'فتح محرر الملاحظة' : 'تفاصيل المهمة'}">${icon('expand')}</button><button type="submit" class="add-btn">إضافة</button></form><div id="${note ? 'noteQuickHint' : 'quickHint'}"></div>`;
  }
  function viewHome() {
    const n = now(), h = n.getHours();
    const greet = h >= 4 && h < 12 ? 'صباح الخير' : h < 17 && h >= 12 ? 'نهارك سعيد' : 'مساء الخير';
    const over = S.overdue();
    const dayEntries = S.itemsOn(n);
    const openToday = dayEntries.filter(x => !x.t.completed).length;
    const pinnedNotes = (db.notes || []).filter(x => x.pinned)
      .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt)).slice(0, 8);
    let html = `<div class="view">
      <div class="home-head"><div><div class="date">${F.dayMonth(n)}</div><h1>${greet}</h1>${statusLineHtml(n)}</div>
      <button class="circle-btn" data-act="homeSearchToggle" aria-label="بحث في المهام والملاحظات" aria-expanded="${ui.homeSearchOpen}">${icon('search')}</button></div>
      ${!isStandalone() ? `<div class="install">${icon('share')}<div>لتثبيت التطبيق على الآيفون: اضغط زر <b>المشاركة</b> في Safari ثم <b>«إضافة إلى الشاشة الرئيسية»</b>.</div></div>` : ''}
      ${ui.homeSearchOpen ? `<div class="home-search"><span class="lead">${icon('search')}</span><input id="homeSearch" type="search" placeholder="ابحث في المهام والملاحظات" value="${esc(ui.homeSearch)}" autocomplete="off" enterkeyhint="search">
        <button type="button" class="mic-btn" data-act="dictate" data-for="homeSearch" aria-label="إملاء صوتي للبحث">${icon('mic')}</button></div>
      <div id="homeSearchResults">${searchResultsHtml()}</div>` : ''}
      ${captureBar('task')}`;
    if (window.EGOCore.Backup.needsReminder(db.settings.lastBackupAt, db.settings.backupRemindDismissedAt, n, db.tasks.length + (db.notes || []).length > 0))
      html += `<div class="overdue-banner backup-banner">${icon('lock')}<div><b>نسخة احتياطية؟</b><span>بياناتك على الجهاز فقط — احفظ نسخة مشفرة بضغطة.</span></div>
        <button class="add-btn" data-act="exportEnc">حفظ نسخة</button><button class="text-btn" data-act="backupLater">لاحقاً</button></div>`;
    html += top3Html(n);
    if (over.length) html += `<div class="overdue-banner">${icon('alert')}<div><b>${over.length} ${over.length === 1 ? 'مهمة متأخرة' : 'مهام متأخرة'}</b><span>رحّلها كلها لليوم بضغطة واحدة</span></div>
      <button class="add-btn" data-act="rescheduleOverdue">رحّلها لليوم</button></div>`;
    html += secHead('خط يومك', openToday)
      + (dayEntries.length ? timelineHtml(n)
        : empty('sun', 'يومك صفحة بيضاء', 'اكتب مهمة في الأعلى أو اضغط الميكروفون وقلها بصوتك.'));
    if (pinnedNotes.length) html += secHead('ملاحظاتك المثبتة', null) + `<div class="notes-strip">${pinnedNotes.map(x =>
      `<button class="note-chip" data-act="noteOpen" data-id="${x.id}"><b>📌 ${esc(noteTitle(x))}</b><span>${F.short(new Date(x.updatedAt))}</span></button>`).join('')}</div>`;
    return html + '</div>';
  }

  function viewTasks() {
    const g = window.EGOCore.Tasks.group(db.tasks, now());
    const groups = [['overdue', 'متأخرة', 'red'], ['today', 'اليوم', ''], ['upcoming', 'قادمة', '']];
    let html = `<div class="view"><div class="home-head"><div><div class="large-title" style="padding:0">المهام</div>
      <div class="slogan">${g.overdue.length + g.today.length ? (g.overdue.length + g.today.length) + ' تنتظرك اليوم' + (g.overdue.length ? ' · ' + g.overdue.length + ' متأخرة' : '') : 'يومك خفيف، لا مهام اليوم'}</div></div>
      <button class="circle-btn" data-act="goCalendar" aria-label="التقويم">${icon('calendar')}</button></div>
      ${captureBar('task')}`;
    let shown = 0;
    for (const [key, title, cls] of groups) {
      const items = g[key]; if (!items.length) continue; shown += items.length;
      html += secHead(title, items.length, cls) + items.map(t => taskRow(t)).join('');
    }
    if (!shown) html += empty('list', 'لا مهام', 'اكتب مهمة في الأعلى واضغط إضافة، أو اضغط الميكروفون وقلها بصوتك.');
    if (g.completed.length) {
      html += secHead('المكتملة', g.completed.length) + g.completed.slice(0, ui.showAllDone ? 30 : 3).map(t => taskRow(t)).join('');
      if (g.completed.length > 3) html += `<button class="link-btn" data-act="moreDone">${ui.showAllDone ? 'عرض أقل' : 'عرض المزيد'}</button>`;
    }
    return html + '</div>';
  }

  function viewCalendar() {
    const m = ui.calMonth, first = D.startOfMonth(m), count = D.daysInMonth(m.getFullYear(), m.getMonth()), n = now();
    const wds = Array.from({ length: 7 }, (_, i) => F.wdShort(new Date(2026, 10, 1 + i))); // 1 Nov 2026 is a Sunday
    let cells = '';
    for (let i = 0; i < first.getDay(); i++) cells += '<div></div>';
    for (let d = 1; d <= count; d++) {
      const day = new Date(m.getFullYear(), m.getMonth(), d), items = S.itemsOn(day);
      const open = items.filter(x => !x.t.completed);
      const top = open.length ? open.reduce((a, b) => (PRANK[b.t.priority] > PRANK[a.t.priority] ? b : a)).t.priority : (items.length ? 'low' : null);
      const cls = ['day', D.sameDay(day, n) ? 'today' : '', D.sameDay(day, ui.calSel) ? 'sel' : ''].join(' ');
      cells += `<button class="${cls}" data-act="pick" data-day="${day.getTime()}" aria-label="${F.fullDate(day)}">${d}<span class="dot ${top ? 'p-' + top : ''}" style="${top ? '' : 'visibility:hidden'}"></span></button>`;
    }
    const items = S.itemsOn(ui.calSel), isToday = D.sameDay(ui.calSel, n);
    return `<div class="view"><div class="top-actions"><button class="text-btn" data-act="goTasks">${icon('prev')} المهام</button><span class="spacer"></span><button class="text-btn" data-act="calToday">اليوم</button></div>
      <div class="large-title">التقويم</div>
      <div class="cal-head"><button class="circle-btn" data-act="calPrev" aria-label="الشهر السابق">${icon('prev')}</button><h2>${F.monthYear(m)}</h2><button class="circle-btn" data-act="calNext" aria-label="الشهر التالي">${icon('next')}</button></div>
      <div class="card" style="padding:12px" id="calGrid"><div class="grid7">${wds.map(x => `<div class="wd">${x}</div>`).join('')}${cells}</div></div>
      ${secHead(isToday ? 'مهام اليوم' : F.dayMonth(ui.calSel), items.length)}
      ${items.length ? items.map(x => taskRow(x.t, { date: x.date, proj: x.proj, timeOnly: true })).join('') + (items.some(x => x.proj) ? `<div class="subtle small">${icon('repeat')} المهام المتكررة تظهر في مواعيدها القادمة؛ يمكن إنجاز الموعد الحالي فقط.</div>` : '')
        : empty('cal', 'يوم بلا مهام', 'اضغط + لإضافة مهمة في ' + F.dayMonth(ui.calSel) + '.')}
      ${EXT.calendarExtra ? EXT.calendarExtra(ui.calSel) : ''}
      </div><button class="fab" data-act="quickAddDay" aria-label="إضافة مهمة">${icon('plus')}</button>`;
  }

  function viewReports() {
    const st = S.stats(ui.period), [s, e] = [st.s, st.e];
    const range = ui.period === 'day' ? F.fullDate(s) : `من ${F.short(s)} إلى ${F.short(D.addDays(e, -1))}`;
    const pname = { day: 'اليوم', week: 'الأسبوع', month: 'الشهر' }[ui.period];
    const days = []; for (let d = new Date(s); d < e; d = D.addDays(d, 1)) days.push(d);
    const counts = days.map(d => db.events.filter(x => D.sameDay(new Date(x.completedAt), d)).length), max = Math.max(1, ...counts);
    const cats = {}; db.events.forEach(x => { const d = new Date(x.completedAt); if (d >= s && d < e) cats[x.category] = (cats[x.category] || 0) + 1; });
    const catRows = CATEGORIES.filter(c => cats[c[0]]).sort((a, b) => cats[b[0]] - cats[a[0]]); const cmax = Math.max(1, ...Object.values(cats));
    const total = db.events.length + S.pending().length;
    return `<div class="view"><div class="large-title">التقارير</div>
      <div class="seg">${[['day', 'اليوم'], ['week', 'الأسبوع'], ['month', 'الشهر']].map(p => `<button class="${ui.period === p[0] ? 'on' : ''}" data-act="period" data-p="${p[0]}">${p[1]}</button>`).join('')}</div>
      <p class="subtle small" style="margin:10px 2px">${range}</p>
      <div class="card row" style="gap:18px">${ring(st.rate, 92, 10, 'var(--primary)', 'var(--primary-soft)')}
        <div><b style="font-size:17px">نسبة الإنجاز</b><div class="subtle small">${st.total ? `أنجزت ${st.completed} من أصل ${st.total} مهمة مستحقة أو منجزة خلال ${pname}.` : 'لا توجد مهام مستحقة أو منجزة في هذه الفترة.'}</div></div></div>
      <div class="tiles">
        <div class="card tile" style="--tc:var(--primary)"><div class="ic">${icon('check')}</div><b>${st.completed}</b><span>مهام مكتملة</span></div>
        <div class="card tile" style="--tc:var(--blue)"><div class="ic">${icon('hour')}</div><b>${st.pending}</b><span>قيد الانتظار</span></div>
        <div class="card tile" style="--tc:var(--coral)"><div class="ic">${icon('alert')}</div><b>${st.overdue}</b><span>متأخرة</span></div>
        <div class="card tile" style="--tc:var(--gold)"><div class="ic">${icon('list')}</div><b>${st.total}</b><span>إجمالي مهام الفترة</span></div></div>
      ${ui.period !== 'day' ? `<div class="card" style="margin-top:12px"><b>الإنجاز اليومي</b><div class="bars">${days.map((d, i) => `<div class="b"><i class="${counts[i] === max && max > 0 ? 'top' : ''}" style="height:${Math.round(counts[i] / max * 100)}%;animation-delay:${i * 30}ms"></i><small>${ui.period === 'week' ? F.wdShort(d) : (i % 5 === 0 ? d.getDate() : '')}</small></div>`).join('')}</div></div>` : ''}
      <div class="card" style="margin-top:12px"><b>الإنجاز حسب التصنيف</b>${catRows.length ? catRows.map(c => `<div class="hbar"><span class="name">${c[1]}</span><span class="track"><i style="width:${Math.max(6, cats[c[0]] / cmax * 100)}%"></i></span><b>${cats[c[0]]}</b></div>`).join('') : '<p class="subtle small">لم تُنجز مهام في هذه الفترة بعد.</p>'}</div>
      <div class="card" style="margin-top:12px"><b>نظرة عامة</b>
        <div class="kv"><span>كل المهام المسجلة</span><b>${db.tasks.length}</b></div><div class="kv"><span>المهام المفتوحة</span><b>${S.pending().length}</b></div>
        <div class="kv"><span>المتأخرة حالياً</span><b>${S.overdue().length}</b></div><div class="kv"><span>مرات الإنجاز المسجلة</span><b>${db.events.length}</b></div>
        <div class="kv"><span>نسبة الإنجاز الإجمالية</span><b>${F.pct(total ? db.events.length / total : 0)}</b></div></div></div>`;
  }

  function viewSettings() {
    const s = db.settings, perm = 'Notification' in window ? Notification.permission : 'unsupported';
    const permText = { granted: 'مفعّلة', denied: 'مرفوضة', default: 'لم يُطلب الإذن', unsupported: isStandalone() ? 'غير مدعومة' : 'متاحة بعد التثبيت على الشاشة الرئيسية' }[perm];
    const base = location.origin + location.pathname;
    const linkRow = (action, label) => `<div class="item"><span>${label}</span><button class="text-btn" data-act="copyLink" data-v="${base}?action=${action}">نسخ الرابط</button></div>`;
    return `<div class="view"><div class="large-title">الإعدادات</div>
      <div class="group-title">المظهر</div><div class="seg">${[['system', 'حسب النظام'], ['light', 'فاتح'], ['dark', 'داكن']].map(a => `<button class="${s.appearance === a[0] ? 'on' : ''}" data-act="theme" data-v="${a[0]}">${a[1]}</button>`).join('')}</div>
      <div class="group-title">التنبيهات</div><div class="group">
        <div class="item"><span>حالة الإشعارات</span><span class="val">${permText}</span></div>
        ${perm === 'default' ? `<button class="item btn" data-act="askNotif">${icon('bell')} السماح بالإشعارات</button>` : ''}
        <label class="item"><span>تذكيرات المهام</span><span class="switch"><input type="checkbox" data-set="remindersEnabled" ${s.remindersEnabled ? 'checked' : ''}><span></span></span></label>
        <div class="item"><span>التذكير الافتراضي</span><select data-set="defaultReminder">${[[-1, 'بدون تذكير'], ...ALLOWED_OFFSETS.map(o => [o, reminderLabel(o)])].map(o => `<option value="${o[0]}" ${+s.defaultReminder === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select></div>
        ${pushSection()}</div>
      <div class="group-title">النسخة الاحتياطية</div><div class="group">
        <button class="item btn" data-act="exportEnc">${icon('lock')} نسخة احتياطية مشفرة بكلمة سر</button>
        <button class="item btn" data-act="export">${icon('share')} نسخة احتياطية عادية</button>
        <button class="item btn" data-act="import">${icon('drive')} استعادة من نسخة احتياطية</button>
        <div class="item"><span>آخر نسخة</span><span class="val">${s.lastBackupAt ? F.dateTime(new Date(s.lastBackupAt)) : 'لا توجد بعد'}</span></div></div>
      <div class="group-foot">بياناتك على هذا الجهاز فقط. النسخة المشفرة محمية بكلمة سر تختارها ولا تُحفظ عندنا؛ لو نسيتها لا يمكن فتح النسخة.</div>
      <div class="group-title">Siri والاختصارات</div><div class="group">
        ${linkRow('add-task', 'إضافة مهمة')}${linkRow('add-note', 'ملاحظة جديدة')}${linkRow('today', 'مهام اليوم')}</div>
      <div class="group-foot">في تطبيق «الاختصارات» على الآيفون: اختصار جديد ← «فتح URL» ← الصق الرابط، وسمّه مثلاً «ضيف مهمة». بعدها قول: «يا Siri، ضيف مهمة» فيفتح التطبيق جاهزاً للكتابة أو الإملاء. تطبيق المتصفح لا يستطيع تسجيل أوامر Siri أصلية، فهذا هو الطريق المدعوم.</div>
      <div class="group-title">حول التطبيق</div><div class="group"><div class="item about"><img src="icons/icon-180.png" alt=""><div><b>EGO FOCUS</b><div class="subtle">إيجو فوكس</div><div class="slogan">ركّز على ما يهمك.</div></div></div>
        <div class="item"><span>الإصدار</span><span class="val">${WEB_VERSION} (ويب)</span></div>
        <div class="item"><span>الإملاء الصوتي</span><span class="val">${dictationModeLabel()}</span></div></div>
      <details class="advanced"><summary>متقدم</summary>
      <div class="group-title">التذكير الصباحي</div><div class="group">
        <label class="item"><span>الملخص الصباحي اليومي</span><span class="switch"><input type="checkbox" data-set="briefEnabled" ${s.briefEnabled ? 'checked' : ''}><span></span></span></label>
        ${s.briefEnabled ? `<div class="item"><span>الوقت</span><input type="time" data-set="briefTime" value="${s.briefTime}"></div>` : ''}</div>
      <div class="group-foot">يظهر عند فتح التطبيق خلال نصف ساعة من الوقت المختار. ${s.pushEnabled ? 'إشعارات التطبيق المغلق ترسلها خدمة Apple عبر خادم EGO FOCUS، ويُحفظ على الخادم موعد كل تذكير' + (s.pushShowTitles ? ' ونصّه.' : ' فقط، بدون أسماء المهام.') : ''}</div>
      <div class="group-title">البيانات والخصوصية</div><div class="group">
        <button class="item btn" data-act="privacy">${icon('lock')} بيان الخصوصية</button>
        <button class="item btn" data-act="testNotif">${icon('bell')} تجربة تنبيه داخل التطبيق</button>
        <div class="item"><span>مكان التخزين</span><span class="val">على هذا الجهاز فقط</span></div>
        <div class="item"><span>المهام المحفوظة</span><span class="val">${db.tasks.length}</span></div>
        <div class="item"><span>التشغيل</span><span class="val">${isStandalone() ? 'من الشاشة الرئيسية' : 'داخل المتصفح'}</span></div>
        ${(() => { const d = lastDictDiag(); return d ? `<div class="item"><span>آخر حدث إملاء</span><span class="val">${esc(d.event)}${d.detail ? ' · ' + esc(d.detail) : ''}</span></div>` : ''; })()}</div>
      </details>
      <input type="file" id="importFile" accept="application/json,.json" hidden></div>`;
  }

  function pushSection() {
    const s = db.settings;
    if (!Push.url()) return '<div class="item"><span class="subtle">خادم الإشعارات لم يُفعَّل بعد.</span></div>';
    if (!isStandalone()) return `<div class="item"><span class="subtle">${icon('share')} ثبّت التطبيق على الشاشة الرئيسية أولاً من Safari، ثم افتحه من الأيقونة.</span></div>`;
    if (!Push.available()) return '<div class="item"><span class="subtle">يحتاج iOS 16.4 أو أحدث.</span></div>';
    if (!s.pushEnabled) return `<button class="item btn" data-act="pushOn">${icon('bell')} تفعيل الإشعارات والتطبيق مغلق</button>`;
    return `<div class="item"><span>الحالة</span><span class="val" style="color:var(--primary)">مفعّلة ✓</span></div>
      <label class="item"><span>إظهار اسم المهمة في الإشعار</span><span class="switch"><input type="checkbox" data-set="pushShowTitles" ${s.pushShowTitles ? 'checked' : ''}><span></span></span></label>
      <button class="item btn" data-act="pushTest">${icon('bell')} إرسال تنبيه تجريبي من الخادم</button>
      <button class="item btn red" data-act="pushOff">إيقاف الإشعارات والتطبيق مغلق</button>`;
  }

  const micBtn = (forId, label) => `<button type="button" class="mic-mini" data-act="dictate" data-for="${forId}" aria-label="${label}">${icon('mic')}</button>`;

  // ---------- Sheets ----------
  function sheetEditor() {
    const t = ui.editId ? S.get(ui.editId) : null, d = ui.editDraft;
    const recNote = { none: '', daily: 'عند إنجازها تنتقل إلى اليوم التالي في نفس الوقت.', weekly: 'تتكرر كل ' + F.wdShort(d.due) + ' في نفس الوقت.',
      monthly: d.due.getDate() > 28 ? `تتكرر يوم ${d.due.getDate()} من كل شهر؛ وفي الأشهر الأقصر تكون في آخر يوم من الشهر.` : `تتكرر يوم ${d.due.getDate()} من كل شهر.` }[d.recurrence];
    return `<div class="sheet-bar"><button data-act="close">إلغاء</button><h3>${t ? 'تعديل المهمة' : 'مهمة جديدة'}</h3><button class="bold" data-act="saveTask" id="saveBtn" ${d.title.trim() ? '' : 'disabled'}>حفظ</button></div>
    <div class="sheet-body">
      <div class="group-title">المهمة</div><div class="group">
        <div class="item"><input type="text" id="editTitle" data-f="title" placeholder="عنوان المهمة" value="${esc(d.title)}" style="font-weight:650">${micBtn('editTitle', 'إملاء عنوان المهمة')}</div>
        <div class="item"><input type="text" id="editDetails" data-f="details" placeholder="الوصف" value="${esc(d.details)}">${micBtn('editDetails', 'إملاء وصف المهمة')}</div></div>
      <div class="group-title">الموعد</div><div class="group">
        <label class="item qa-date editor-date">${icon('calendar')}<span>${Format.arabicDateTime(d.due)}</span>${icon('next')}<input type="datetime-local" data-f="due" value="${toLocalInput(d.due)}" aria-label="التاريخ والوقت"></label>
        <div class="item chips"><button class="chip" data-act="quickDate" data-d="0">اليوم</button><button class="chip" data-act="quickDate" data-d="1">غداً</button><button class="chip" data-act="quickDate" data-d="7">بعد أسبوع</button></div></div>
      <div class="group-title">التصنيف والأولوية</div><div class="group">
        <div class="item"><span>التصنيف</span><select data-f="category">${CATEGORIES.map(c => `<option value="${c[0]}" ${d.category === c[0] ? 'selected' : ''}>${c[1]}</option>`).join('')}</select></div>
        <div class="item"><div class="seg" style="flex:1">${PRIORITIES.map(p => `<button class="${d.priority === p[0] ? 'on' : ''}" data-act="prio" data-v="${p[0]}">${p[1]}</button>`).join('')}</div></div></div>
      <div class="group-title">التكرار</div><div class="group"><div class="item"><span>التكرار</span><select data-f="recurrence">${RECURRENCES.map(r => `<option value="${r[0]}" ${d.recurrence === r[0] ? 'selected' : ''}>${r[1]}</option>`).join('')}</select></div></div>
      ${recNote ? `<div class="group-foot">${recNote}</div>` : ''}
      <div class="group-title">التذكير</div><div class="group">
        <label class="item"><span>تفعيل التذكير</span><span class="switch"><input type="checkbox" data-f="remOn" ${d.remOn ? 'checked' : ''}><span></span></span></label>
        ${d.remOn ? ALLOWED_OFFSETS.map(o => `<label class="item"><span>${reminderLabel(o)}</span><span class="switch"><input type="checkbox" data-off="${o}" ${d.offsets.includes(o) ? 'checked' : ''}><span></span></span></label>`).join('') : ''}</div>
      <div class="group-title">ملاحظات</div><div class="group"><div class="item" style="align-items:flex-start"><textarea id="editNotes" data-f="notes" placeholder="أضف ملاحظات أو املِها بصوتك">${esc(d.notes)}</textarea>${micBtn('editNotes', 'إملاء ملاحظات المهمة')}</div></div>
      ${t && EXT.editorExtra ? EXT.editorExtra(t) : ''}
      ${t && ((db.settings.top3 && db.settings.top3.ids.includes(t.id)) || (!t.completed && due(t) < D.addDays(D.startOfDay(now()), 1)))
        ? `<div class="group" style="margin-top:22px"><button class="item btn" data-act="top3" data-id="${t.id}">${icon('star')} ${db.settings.top3 && db.settings.top3.ids.includes(t.id) ? 'إزالة من أهم 3 اليوم' : 'إضافة لأهم 3 اليوم'}</button></div>` : ''}
      ${t ? `<div class="group" style="margin-top:22px"><button class="item btn" data-act="sheetToggle">${icon('check')} ${t.completed ? 'إعادة فتح المهمة' : (t.recurrence === 'none' ? 'تم التنفيذ' : 'تم التنفيذ (الانتقال للموعد التالي)')}</button>
        <button class="item btn red" data-act="delete">${icon('trash')} حذف المهمة</button></div>` : ''}
    </div>`;
  }

  function sheetQuick() {
    const q = ui.quick, d = q.due, n = now();
    const tomorrow = D.addDays(D.startOfDay(n), 1), nextWeek = D.addDays(D.startOfDay(n), 7);
    const which = D.sameDay(d, n) ? 0 : D.sameDay(d, tomorrow) ? 1 : D.sameDay(d, nextWeek) ? 7 : -1;
    return `<div class="qa">
      <div class="qa-head"><h3>مهمة جديدة</h3><button class="text-btn" data-act="close">إلغاء</button></div>
      <div class="qa-title"><input class="qa-input" id="qaTitle" placeholder="ماذا تريد أن تنجز؟" value="${esc(q.title)}" autocomplete="off" enterkeyhint="done">${micBtn('qaTitle', 'إملاء صوتي للمهمة')}</div>
      <div id="qaHint">${q.hint || ''}</div>
      <div class="qa-row qa-days">${[[0, 'اليوم'], [1, 'غداً'], [7, 'الأسبوع القادم']].map(o => `<button class="chip ${which === o[0] ? 'on' : ''}" data-act="qaDay" data-d="${o[0]}">${o[1]}</button>`).join('')}</div>
      <label class="qa-date">${icon('calendar')}<span>${Format.arabicDateTime(d)}</span>${icon('next')}<input type="datetime-local" data-q="due" value="${toLocalInput(d)}" aria-label="التاريخ والوقت"></label>
      <div class="qa-label">الأولوية</div>
      <div class="qa-prio" role="group" aria-label="الأولوية">${PRIORITIES.map(p => `<button class="p-${p[0]} ${q.priority === p[0] ? 'on' : ''}" data-act="qaPrio" data-v="${p[0]}" aria-pressed="${q.priority === p[0]}"><i></i>${p[1]}</button>`).join('')}</div>
      <button class="qa-remind ${q.remind ? 'on' : ''}" data-act="qaRemind" aria-pressed="${q.remind}">${icon('bell')}<span>${q.remind ? 'التذكير مفعّل' : 'بدون تذكير'}</span><span class="qa-switch" aria-hidden="true"></span></button>
      <div class="qa-label">التكرار</div>
      <div class="qa-row qa-days">${RECURRENCES.map(r => `<button class="chip ${(q.recurrence != null ? q.recurrence : (q.parsed ? q.parsed.recurrence : 'none')) === r[0] ? 'on' : ''}" data-act="qaRec" data-v="${r[0]}">${r[1]}</button>`).join('')}</div>
      <div class="qa-actions"><button class="btn-ghost" data-act="qaMore">تفاصيل أكثر</button><button class="btn-main" data-act="qaSave" id="qaSave" ${q.title.trim() ? '' : 'disabled'}>${icon('plus')} إضافة</button></div></div>`;
  }

  function sheetAll() {
    const base = ui.filter === 'open' ? S.pending() : ui.filter === 'done' ? S.completed() : [...S.pending(), ...S.completed()];
    const q = ui.search.trim(), items = q ? base.filter(t => [t.title, t.details, t.notes].some(x => (x || '').includes(q))) : base;
    return `<div class="sheet-bar"><button data-act="close">إغلاق</button><h3>كل المهام</h3><span style="min-width:56px"></span></div><div class="sheet-body">
      <input class="search" type="search" placeholder="ابحث في المهام" value="${esc(ui.search)}" data-act-input="search">
      <div class="seg" style="margin-bottom:12px">${[['open', 'قيد التنفيذ'], ['done', 'المكتملة'], ['all', 'الكل']].map(f => `<button class="${ui.filter === f[0] ? 'on' : ''}" data-act="filter" data-v="${f[0]}">${f[1]}</button>`).join('')}</div>
      <div id="allList">${items.length ? items.map(t => taskRow(t)).join('') : empty('list', 'لا توجد مهام', 'جرّب كلمة أخرى أو غيّر التصفية.')}</div></div>`;
  }

  function sheetPrivacy() {
    const pts = [['drive', 'تخزين محلي فقط', 'المهام والإعدادات وسجل الإنجاز محفوظة في ذاكرة هذا المتصفح على جهازك. لا خادم، لا حساب، لا مزامنة سحابية.'],
      ['user', 'بدون حساب', 'لا تسجيل ولا تسجيل دخول، ولا نجمع اسمك أو بريدك أو أي بيانات شخصية.'],
      ['chart', 'بدون تتبع', 'لا أدوات تحليلات أو إعلانات. الصفحة لا ترسل بياناتك إلى أي مكان.'],
      ['msg', 'المساعد الذكي محلي', 'تحليل الأوامر العربية يتم داخل جهازك بقواعد محلية دون أي خدمة ذكاء اصطناعي خارجية.'],
      ['mic', 'الإملاء الصوتي', 'على الآيفون يتم عبر ميكروفون لوحة المفاتيح (إملاء Apple الأصلي)، وعلى الأجهزة الأخرى عبر خدمة التعرف على الكلام في المتصفح؛ وقد تُعالَج عبر خوادم Apple أو المتصفح. لا نحتفظ بأي تسجيل.'],
      ['trash', 'الحذف', 'حذف مهمة يزيلها مع سجلها. مسح بيانات Safari أو حذف التطبيق يمسح كل شيء من الجهاز؛ احتفظ بنسخة احتياطية.']];
    return `<div class="sheet-bar"><button data-act="close">إغلاق</button><h3>الخصوصية</h3><span style="min-width:56px"></span></div><div class="sheet-body">
      <h2 style="text-align:center;margin:10px 0">بياناتك على جهازك</h2>${pts.map(p => `<div class="privacy-pt"><div class="ic">${icon(p[0])}</div><div><b>${p[1]}</b><p>${p[2]}</p></div></div>`).join('')}</div>`;
  }

  function sheetAssistant() {
    const a = ui.assistant, r = a.result;
    let preview = '';
    if (r) {
      const canSave = a.draft.title.trim() && (!r.needsClarification || a.confirmed);
      preview = `<div class="card stack" style="margin-top:12px">
        <div class="row"><b style="font-size:17px">معاينة المهمة</b><span class="spacer"></span><span class="small" style="color:${r.needsClarification ? 'var(--gold)' : 'var(--primary)'};font-weight:700">${r.needsClarification ? 'تحتاج تأكيد' : 'مفهومة ✓'}</span></div>
        ${r.issues.length ? `<div class="warn">${r.issues.map(x => `<div>⚠︎ ${esc(x)}</div>`).join('')}</div>` : ''}
        <div><div class="field-lbl">العنوان</div><input class="field" data-af="title" value="${esc(a.draft.title)}"></div>
        <div class="prev-row"><span>الموعد</span><input type="datetime-local" data-af="due" value="${toLocalInput(a.draft.due)}"></div>
        <div class="prev-row"><span>التكرار</span><select data-af="recurrence">${RECURRENCES.map(x => `<option value="${x[0]}" ${a.draft.recurrence === x[0] ? 'selected' : ''}>${x[1]}</option>`).join('')}</select></div>
        <div class="prev-row"><span>التذكير</span><select data-af="reminder">${[[-1, 'بدون تذكير'], ...ALLOWED_OFFSETS.map(o => [o, reminderLabel(o)])].map(o => `<option value="${o[0]}" ${(a.draft.offsets[0] ?? -1) === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select></div>
        ${r.hints.map(h => `<div class="subtle small">${icon('bulb')} ${esc(h)}</div>`).join('')}
        ${r.needsClarification ? `<label class="confirm"><input type="checkbox" data-af="confirmed" ${a.confirmed ? 'checked' : ''}> راجعتُ الموعد والعنوان وهما صحيحان</label>` : ''}
        <button class="btn-main wide" data-act="assistSave" ${canSave ? '' : 'disabled'}>${icon('plusc')} إضافة المهمة</button></div>`;
    }
    const sr = speechSupported();
    return `<div class="sheet-bar"><button data-act="close">إغلاق</button><h3>المساعد الذكي</h3><span style="min-width:56px"></span></div><div class="sheet-body">
      <p class="subtle small">اكتب المهمة أو قلها كما تفكر بها، وسأجهزها لك للمراجعة قبل الحفظ.</p>
      <div class="card stack"><textarea class="cmd" id="cmd" placeholder="مثال: ذكرني بالاجتماع بكرة الساعة 9 صباحاً">${esc(a.command)}</textarea>
        <div class="row"><button class="btn-tint ${a.listening ? 'rec' : ''}" data-act="mic">${icon(a.listening ? 'stop' : 'mic')} ${a.listening ? 'إيقاف' : 'تحدّث'}</button>
          ${a.listening ? '<span class="listening">جارٍ الاستماع…</span>' : ''}<span class="spacer"></span>
          <button class="btn-main" data-act="analyze" id="analyzeBtn" ${a.command.trim() ? '' : 'disabled'}>تحليل الأمر</button></div>
        ${a.error ? `<div class="warn">${esc(a.error)}</div>` : ''}
        ${isIOS() ? '<div class="subtle small">على الآيفون: اضغط «تحدّث» ثم زر الميكروفون في لوحة المفاتيح أسفل الشاشة وابدأ الإملاء.</div>' : (!sr ? '<div class="subtle small">الإملاء المباشر غير مدعوم في هذا المتصفح؛ استخدم زر الميكروفون في لوحة المفاتيح.</div>' : '')}</div>
      ${!r ? `<div class="card" style="margin-top:12px"><b>جرّب مثلاً</b>${EXAMPLES.map(e => `<button class="example" data-act="example" data-v="${esc(e)}">${icon('msg')} ${esc(e)}</button>`).join('')}</div>` : preview}
      <p class="subtle small" style="margin-top:14px">${icon('lock')} تحليل النص يتم على جهازك دون أي خدمة خارجية.</p></div>`;
  }

  // ---------- Render ----------
  function render() {
    applyTheme();
    const scrollY = window.scrollY;
    const views = Object.assign({ home: viewHome, tasks: viewTasks, calendar: viewCalendar, reports: viewReports, settings: viewSettings }, EXT.views);
    const tabs = [['home', 'الرئيسية', 'home'], ['tasks', 'المهام', 'list'], ['settings', 'الإعدادات', 'gear']]; // notes inserts via EXT.tabs; calendar opens from the tasks header
    EXT.tabs.forEach(t => tabs.splice(t.at, 0, [t.id, t.title, t.icon]));
    const tabIcon = n => P[n] ? icon(n) : (EXT.icon ? EXT.icon(n) : '');
    const taskBadge = S.overdue().length + S.todayOpen().length;
    let html = views[ui.tab]() + `<nav class="tabbar">${tabs.map(t => `<button class="${ui.tab === t[0] ? 'on' : ''}" data-act="tab" data-v="${t[0]}">${tabIcon(t[2])}<span>${t[1]}</span>${t[0] === 'tasks' && taskBadge ? `<i class="tab-badge">${taskBadge}</i>` : ''}</button>`).join('')}</nav>`;
    const pageScroll = document.querySelector('.page-body')?.scrollTop || 0;
    if (ui.page && EXT.page) html += EXT.page();
    if (ui.sheet) {
      const sheets = Object.assign({ editor: sheetEditor, all: sheetAll, privacy: sheetPrivacy, assistant: sheetAssistant, quick: sheetQuick }, EXT.sheets);
      const prevScroll = document.querySelector('.sheet-body')?.scrollTop || 0;
      const mini = ui.sheet === 'quick' || EXT.miniSheets.includes(ui.sheet);
      html += `<div class="sheet-back" data-act="close"></div><div class="sheet ${mini ? 'mini' : ''}" role="dialog">${sheets[ui.sheet]()}</div>`;
      $app().innerHTML = html;
      const sb = document.querySelector('.sheet-body'); if (sb) sb.scrollTop = prevScroll;
      if (ui.sheet === 'quick') { placeSheet(); setTimeout(placeSheet, 350); if (ui.quick.focus) { ui.quick.focus = false; const el = document.getElementById('qaTitle'); el && el.focus({ preventScroll: true }); } }
      document.body.style.overflow = 'hidden';
    } else {
      $app().innerHTML = html; document.body.style.overflow = ui.page ? 'hidden' : '';
      window.scrollTo(0, scrollY);
    }
    const pb = document.querySelector('.page-body'); if (pb) pb.scrollTop = pageScroll;
    if (EXT.afterRender) EXT.afterRender();
    if (!db.settings.onboarded) { $app().insertAdjacentHTML('beforeend', onboarding()); document.body.style.overflow = 'hidden'; }
  }

  const ONB = [
    ['done', 'ركّز على ما يهمك', 'كل مهامك ومواعيدك في مكان واحد، بتصميم هادئ يساعدك تنجز بدون تشتيت.'],
    ['list', 'اكتب أو تكلّم بالعربي', 'اكتب «اجتماع بكرة 10 الصبح» وسيفهم EGO FOCUS الموعد ويجهّز المهمة لتراجعها.'],
    ['cal', 'خاص بك تماماً', 'بياناتك تبقى على جهازك. ثبّت التطبيق على الشاشة الرئيسية لتصلك التذكيرات.']
  ];
  function onboarding() {
    const i = ui.onb || 0, s = ONB[i];
    return `<div class="onb" role="dialog" aria-label="مرحباً"><button class="skip" data-act="onbSkip">تخطي</button>
      <div class="art">${ART[s[0]].replace('class="art" ', '')}</div><h2>${s[1]}</h2><p>${s[2]}</p>
      <div class="dots">${ONB.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</div>
      <button class="btn-main wide" data-act="onbNext">${i < ONB.length - 1 ? 'التالي' : 'ابدأ الآن'}</button></div>`;
  }
  function openSheet(name) { ui.sheet = name; render(); }
  function closeSheet() { stopDictation(); stopListening(); ui.sheet = null; ui.editId = null; render(); }

  function parseQuick(text) {
    const def = +db.settings.defaultReminder;
    const r = parse(text, now(), def >= 0 ? [def] : []);
    return window.EGOCore.QuickNL.accept(r);
  }
  function openQuick(day, preset) {
    let d = D.suggestedDue(now()); if (day) d = D.atTime(day, d.getHours(), d.getMinutes());
    ui.quick = { title: '', due: d, priority: 'normal', recurrence: null, remind: +db.settings.defaultReminder >= 0, hint: '', parsed: null, focus: true, noteId: null };
    if (preset) { Object.assign(ui.quick, preset); ui.quick.parsed = preset.title && preset.title.trim().length > 3 ? parseQuick(preset.title) : null; ui.quick.hint = hintHtml(ui.quick.parsed); }
    openSheet('quick');
  }
  function hintHtml(r) { return r ? `<div class="qhint">${icon('calendar')}<span>سيُضاف: <b>${esc(r.title)}</b> · ${Format.arabicDateTime(r.date)}${r.recurrence !== 'none' ? ' · ' + label(RECURRENCES, r.recurrence) : ''}</span></div>` : ''; }

  function openEditor(t, dayDefault) {
    ui.editId = t ? t.id : null;
    if (t) ui.editDraft = { title: t.title, details: t.details, notes: t.notes, due: due(t), priority: t.priority, category: t.category, recurrence: t.recurrence, offsets: [...t.offsets], remOn: t.offsets.length > 0 };
    else {
      let d = D.suggestedDue(now());
      if (dayDefault) d = D.atTime(dayDefault, d.getHours(), d.getMinutes());
      const def = +db.settings.defaultReminder;
      ui.editDraft = { title: '', details: '', notes: '', due: d, priority: 'normal', category: 'personal', recurrence: 'none', offsets: def >= 0 ? [def] : [], remOn: def >= 0 };
    }
    openSheet('editor');
  }

  let undoTimer = null;
  function undoBar(text, onUndo) {
    document.querySelector('.undo')?.remove(); clearTimeout(undoTimer);
    const el = document.createElement('div'); el.className = 'undo';
    el.innerHTML = `<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(text)}</span><button>تراجع</button>`;
    el.querySelector('button').onclick = () => { el.remove(); clearTimeout(undoTimer); onUndo(); };
    document.body.appendChild(el); undoTimer = setTimeout(() => el.remove(), 5000);
  }
  function toast(text) {
    document.querySelector('.toast')?.remove();
    const el = document.createElement('div'); el.className = 'toast';
    el.innerHTML = `<img src="icons/icon-180.png" alt=""><div><b>EGO FOCUS</b><div class="small">${esc(text)}</div></div>`;
    document.body.appendChild(el); setTimeout(() => el.remove(), 5000);
  }

  // ---------- Speech / dictation ----------
  // Manager (core.js) owns the recognition lifecycle: fresh instance per
  // segment, non-continuous segments auto-restarted while listening,
  // abort + hard settle timeout on stop, watchdog on start, late events
  // from dead sessions ignored. This layer only renders state and inserts
  // text, re-resolving the target element by id on EVERY result so a
  // re-render mid-session cannot strand dictation in a detached node.
  // Where SpeechRecognition is absent, mic buttons focus the field and
  // point at the iOS keyboard microphone. Never a dead button.
  const WEB_VERSION = '2.6';
  const speechSupported = () => !!(window.SpeechRecognition || window.webkitSpeechRecognition);
  // iOS direct Web Speech dictation is one-shot (writes first time, dead
  // after stop — verified on device). On iOS/iPadOS mic buttons therefore
  // NEVER start SpeechRecognition: they focus the field and point at the
  // keyboard microphone (Apple's own dictation, works every time).
  const isIOS = () => window.EGOCore.Dictation.isIOS({ userAgent: navigator.userAgent, platform: navigator.platform, maxTouchPoints: navigator.maxTouchPoints });
  const dictationRoute = targetId => window.EGOCore.Dictation.route(
    { userAgent: navigator.userAgent, platform: navigator.platform, maxTouchPoints: navigator.maxTouchPoints },
    speechSupported(), targetId);
  const dictationModeLabel = () => isIOS() ? 'ميكروفون لوحة المفاتيح (آيفون)'
    : (speechSupported() ? 'مباشر متاح في هذا المتصفح' : 'عبر ميكروفون لوحة المفاتيح');
  // Persistent keyboard-mic hint: stays until typing/dictation starts in
  // the target field (input/composition), so it cannot vanish before the
  // user finds the keyboard microphone. Re-tapping replaces it; no state.
  let kbHintFor = null;
  function placeKbHint() {
    const bar = document.querySelector('.kb-mic-hint'); if (!bar) return;
    const vv = window.visualViewport;
    const kb = vv ? Math.max(0, window.innerHeight - (vv.height + vv.offsetTop)) : 0;
    bar.style.bottom = (kb + (kbHintFor === 'noteBody' ? 76 : 14)) + 'px';
  }
  function hideKbHint() { document.querySelector('.kb-mic-hint')?.remove(); kbHintFor = null; }
  function showKbHint(forId) {
    hideKbHint(); kbHintFor = forId;
    const el = document.createElement('div');
    el.className = 'kb-mic-hint'; el.setAttribute('role', 'status');
    el.innerHTML = `<span class="kb-mic-ic">${icon('mic')}</span><span>${KEYBOARD_MIC_HINT}</span><button type="button" aria-label="إغلاق التنبيه">✕</button>`;
    el.querySelector('button').addEventListener('pointerdown', e => e.preventDefault());
    el.querySelector('button').addEventListener('click', hideKbHint);
    document.body.appendChild(el); placeKbHint();
    setTimeout(placeKbHint, 350); // after the keyboard finishes opening
  }
  // Keep the quick-add sheet hugging the keyboard: iOS shrinks the visual
  // viewport but fixed bottom:0 stays under the keyboard, leaving a dead gap.
  function placeSheet() {
    const sheet = document.querySelector('.sheet.mini'); if (!sheet) return;
    const vv = window.visualViewport;
    const kb = vv ? Math.max(0, window.innerHeight - (vv.height + vv.offsetTop)) : 0;
    sheet.style.bottom = kb + 'px';
    sheet.style.maxHeight = vv ? Math.max(280, vv.height - 12) + 'px' : '';
  }
  window.visualViewport?.addEventListener('resize', () => { placeKbHint(); placeSheet(); });
  window.visualViewport?.addEventListener('scroll', () => { placeKbHint(); placeSheet(); });
  ['input', 'compositionstart'].forEach(type => document.addEventListener(type, e => {
    if (!kbHintFor) return;
    const t = e.target;
    if (t.id === kbHintFor || t.closest?.('#' + kbHintFor)) hideKbHint();
  }));
  const KEYBOARD_MIC_HINT = 'اضغط ميكروفون لوحة المفاتيح أسفل الشاشة وابدأ الإملاء — سيُكتب كلامك هنا.';
  const DIAG_KEY = 'egofocus.dictation.diag';
  function dictDiag(event, detail) {
    try { localStorage.setItem(DIAG_KEY, JSON.stringify({ event, detail: detail || '', at: new Date().toISOString(), version: WEB_VERSION })); } catch (e) {}
  }
  function lastDictDiag() {
    try { const d = JSON.parse(localStorage.getItem(DIAG_KEY) || 'null'); return d && d.event ? d : null; } catch (e) { return null; }
  }
  // Last caret inside a contenteditable, tracked continuously: tapping a mic
  // button can blur the editor and collapse the selection on iOS.
  let savedRange = null, savedRangeFor = null;
  document.addEventListener('selectionchange', () => {
    const sel = getSelection();
    if (!sel.rangeCount) return;
    const node = sel.anchorNode;
    const host = node && (node.nodeType === 1 ? node : node.parentElement)?.closest?.('[contenteditable="true"]');
    if (host && host.id) { savedRange = sel.getRangeAt(0).cloneRange(); savedRangeFor = host.id; }
  });
  function caretRange(el) {
    if (savedRange && savedRangeFor === el.id && el.contains(savedRange.startContainer)) return savedRange.cloneRange();
    const sel = getSelection();
    if (sel.rangeCount && el.contains(sel.anchorNode)) return sel.getRangeAt(0).cloneRange();
    const r = document.createRange(); r.selectNodeContents(el); r.collapse(false); return r;
  }
  function focusField(el) {
    el.focus();
    if (el.isContentEditable) {
      const sel = getSelection(), r = caretRange(el);
      sel.removeAllRanges(); sel.addRange(r);
    } else if (el.setSelectionRange) { const n = el.value.length; try { el.setSelectionRange(n, n); } catch (e) {} }
  }
  // Keep focus (and the iOS keyboard) when a mic is tapped.
  document.addEventListener('pointerdown', e => {
    if (e.target.closest?.('[data-act="dictate"]')) e.preventDefault();
  });
  // Insertion context per target, recaptured if the element is replaced.
  let insertCtx = null;
  function applyDictation(forId, said) {
    if (forId === '__assistant') {
      const a = ui.assistant; a.command = said; a.result = null;
      const c = document.getElementById('cmd'); if (c) c.value = said;
      const b = document.getElementById('analyzeBtn'); if (b) b.disabled = !said.trim();
      return;
    }
    const el = document.getElementById(forId);
    if (!el || !said) return;
    if (!insertCtx || insertCtx.forId !== forId || insertCtx.el !== el) {
      insertCtx = { forId, el, node: null,
        base: el.isContentEditable ? null : el.value,
        start: el.isContentEditable ? null : (el.selectionStart ?? el.value.length),
        end: el.isContentEditable ? null : (el.selectionEnd ?? el.value.length) };
    }
    if (el.isContentEditable) {
      if (!insertCtx.node || !el.contains(insertCtx.node)) {
        const r = caretRange(el); r.deleteContents();
        insertCtx.node = document.createTextNode('');
        r.insertNode(insertCtx.node);
      }
      const prev = insertCtx.node.previousSibling;
      const lead = prev && prev.textContent && !/\s$/.test(prev.textContent) && !/^[،.!؟؛:]/.test(said) ? ' ' : '';
      insertCtx.node.nodeValue = lead + said + ' ';
      const sel = getSelection(), r = document.createRange();
      r.setStartAfter(insertCtx.node); r.collapse(true);
      sel.removeAllRanges(); sel.addRange(r);
      savedRange = r.cloneRange(); savedRangeFor = el.id;
    } else {
      const out = window.EGOCore.Dictation.insert(insertCtx.base, said, insertCtx.start, insertCtx.end);
      el.value = out.text; try { el.setSelectionRange(out.cursor, out.cursor); } catch (err) {}
    }
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }
  function paintRecBtns(state) {
    document.querySelectorAll('[data-act="dictate"]').forEach(b => {
      const active = (state.phase === 'listening' || state.phase === 'starting') && b.dataset.for === state.target;
      const queued = state.phase === 'stopping' && b.dataset.for === state.pending;
      b.classList.toggle('rec', !!(active || queued));
    });
    const fmtMic = document.querySelector('#fmtBar [data-fmt="mic"]');
    if (fmtMic) fmtMic.classList.toggle('rec', state.target === 'noteBody' && state.phase !== 'idle' && state.phase !== 'stopping');
  }
  const dictation = window.EGOCore.Dictation.Manager.create({
    createRecognition: () => new (window.SpeechRecognition || window.webkitSpeechRecognition)(),
    onText: applyDictation,
    onState: state => {
      paintRecBtns(state);
      if (ui.assistant) ui.assistant.listening = state.target === '__assistant' && (state.phase === 'listening' || state.phase === 'starting');
      if (state.event) dictDiag(state.event, (state.target || state.phase || '') + ' · ' + new Date(state.at || Date.now()).toLocaleTimeString('ar-EG'));
      if (state.error && !state.transient) {
        dictDiag('error', state.error);
        if (state.target === '__assistant' && ui.assistant) {
          ui.assistant.error = state.error === 'not-allowed' || state.error === 'service-not-allowed'
            ? 'تم رفض إذن الميكروفون أو التعرف على الكلام. فعّله من إعدادات Safari ثم حاول مجدداً.'
            : 'تعذر بدء الإملاء الصوتي. جرّب ميكروفون لوحة المفاتيح.';
          if (ui.sheet === 'assistant') render();
        } else {
          toast(state.error === 'not-allowed' || state.error === 'service-not-allowed'
            ? 'تم رفض إذن الميكروفون. فعّله من إعدادات Safari، أو استخدم ميكروفون لوحة المفاتيح.'
            : 'تعذر بدء الإملاء المباشر.');
          const el = state.target && document.getElementById(state.target);
          if (el) { focusField(el); showKbHint(state.target); }
        }
      }
      if (state.phase === 'idle') { insertCtx = null; paintRecBtns(state); }
    }
  });
  function dictate(forId, btn) {
    const el = document.getElementById(forId);
    if (!el) return;
    focusField(el); // inside the tap gesture: keyboard opens, caret restored
    if (dictationRoute(forId).mode === 'keyboard') {
      dictation.stopAll(); // never leave a direct session running on iOS
      dictDiag('keyboard-mic', forId);
      showKbHint(forId);
      return;
    }
    hideKbHint();
    const action = dictation.tap(forId);
    if (action === 'start') { insertCtx = null; toast('جارٍ الاستماع… تكلّم، واضغط الميكروفون مرة أخرى للإيقاف.'); }
    else if (action === 'queued' || action === 'switch') toast('لحظة… إعادة تشغيل الميكروفون.');
    paintRecBtns(dictation.state());
  }
  function stopDictation() { dictation.stopAll(); hideKbHint(); }
  function startListening() {
    const a = ui.assistant; a.error = null;
    if (dictationRoute('cmd').mode === 'keyboard') {
      const c = document.getElementById('cmd'); if (c) focusField(c);
      dictDiag('keyboard-mic', 'cmd'); showKbHint('cmd'); return;
    }
    hideKbHint();
    dictation.tap('__assistant');
    render();
  }
  function stopListening() {
    if (dictation.state().target === '__assistant') dictation.stopAll();
    if (ui.assistant) ui.assistant.listening = false;
  }
  function analyze() {
    const a = ui.assistant; stopListening();
    const def = +db.settings.defaultReminder;
    const r = parse(a.command, now(), def >= 0 ? [def] : []);
    a.result = r; a.confirmed = false;
    a.draft = { title: r.title, due: r.date, recurrence: r.recurrence, offsets: r.reminderOffsets.slice(0, 1) };
    render();
  }

  // ---------- Events ----------
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-act]'); if (!el) return;
    const act = el.dataset.act, id = el.dataset.id;
    switch (act) {
      case 'tab': stopDictation(); ui.tab = el.dataset.v; window.scrollTo(0, 0); render(); break;
      case 'goTasks': stopDictation(); ui.tab = 'tasks'; window.scrollTo(0, 0); render(); break;
      case 'goCalendar': stopDictation(); ui.tab = 'calendar'; window.scrollTo(0, 0); render(); break;
      case 'rescheduleOverdue': {
        const plan = window.EGOCore.Home.rescheduleOverdue(db.tasks, now());
        if (!plan.length) break;
        plan.forEach(x => { const t = S.get(x.id); if (t) { t.due = x.to; t.updatedAt = now().toISOString(); } });
        persist();
        undoBar('رُحّلت ' + plan.length + ' مهمة متأخرة لليوم', () => { plan.forEach(x => { const t = S.get(x.id); if (t) t.due = x.from; }); persist(); });
      } break;
      case 'top3': {
        const r = window.EGOCore.Home.toggleTop3(db.settings.top3, id, now());
        if (!r.ok) { toast('اخترت أهم 3 بالفعل — شيل نجمة من واحدة الأول.'); break; }
        db.settings.top3 = r.state; save(); render();
      } break;
      case 'homeSearchToggle': ui.homeSearchOpen = !ui.homeSearchOpen; if (!ui.homeSearchOpen) ui.homeSearch = ''; render();
        if (ui.homeSearchOpen) document.getElementById('homeSearch')?.focus(); break;
      case 'rollRemaining': {
        const plan = window.EGOCore.Home.rollRemaining(db.tasks, now());
        if (!plan.length) break;
        plan.forEach(x => { const t = S.get(x.id); if (t) { t.due = x.to; t.updatedAt = now().toISOString(); } });
        persist();
        undoBar('رُحّلت ' + plan.length + ' مهمة متبقية لبكرة', () => { plan.forEach(x => { const t = S.get(x.id); if (t) t.due = x.from; }); persist(); });
      } break;
      case 'taskFilter': ui.taskFilter = el.dataset.v; render(); break;
      case 'dictate': dictate(el.dataset.for, el); break;
      case 'toggle': {
        const t = S.get(id); if (!t) break;
        const rowEl = el.closest('.task');
        if (!t.completed && rowEl) { rowEl.classList.add('completing'); setTimeout(() => S.toggle(t), 280); } else S.toggle(t);
      } break;
      case 'quickAdd': openQuick(); break;
      case 'captureDetails': {
        if (el.dataset.kind === 'note') { const v = document.getElementById('noteQuickInput')?.value.trim() || ''; if (EXT.acts.noteCapture) EXT.acts.noteCapture(v); }
        else openQuick(null, { title: document.getElementById('quickInput')?.value.trim() || '' });
      } break;
      case 'quickAddDay': openQuick(ui.calSel); break;
      case 'qaDay': { const q = ui.quick, day = D.addDays(D.startOfDay(now()), +el.dataset.d); q.due = D.atTime(day, q.due.getHours(), q.due.getMinutes()); q.parsed = null; q.hint = ''; render(); } break;
      case 'qaPrio': ui.quick.priority = el.dataset.v; render(); break;
      case 'qaRemind': ui.quick.remind = !ui.quick.remind; render(); break;
      case 'qaRec': ui.quick.recurrence = el.dataset.v; render(); break;
      case 'qaMore': {
        const q = ui.quick, def = +db.settings.defaultReminder, r = q.parsed;
        ui.sheet = null; openEditor(null);
        Object.assign(ui.editDraft, { title: r ? r.title : q.title, due: r ? r.date : q.due, priority: q.priority, recurrence: q.recurrence != null ? q.recurrence : (r ? r.recurrence : 'none'),
          offsets: q.remind ? (r ? r.reminderOffsets : [Math.max(def, 0)]) : [], remOn: q.remind });
        render();
      } break;
      case 'qaSave': quickSave(); break;
      case 'onbNext': if ((ui.onb || 0) < ONB.length - 1) { ui.onb = (ui.onb || 0) + 1; render(); } else { db.settings.onboarded = true; save(); render(); } break;
      case 'onbSkip': db.settings.onboarded = true; save(); render(); break;
      case 'edit': { const t = S.get(id); if (t) openEditor(t); } break;
      case 'new': openEditor(null); break;
      case 'newOnDay': openEditor(null, ui.calSel); break;
      case 'assistant': ui.assistant = { command: '', result: null, draft: null, confirmed: false, listening: false, error: null }; openSheet('assistant'); break;
      case 'all': openSheet('all'); break;
      case 'privacy': openSheet('privacy'); break;
      case 'close': closeSheet(); break;
      case 'moreDone': ui.showAllDone = !ui.showAllDone; render(); break;
      case 'calPrev': ui.calMonth = D.addMonths(ui.calMonth, -1); render(); break;
      case 'calNext': ui.calMonth = D.addMonths(ui.calMonth, 1); render(); break;
      case 'calToday': ui.calMonth = D.startOfMonth(now()); ui.calSel = D.startOfDay(now()); render(); break;
      case 'pick': ui.calSel = new Date(+el.dataset.day); render(); break;
      case 'period': ui.period = el.dataset.p; render(); break;
      case 'filter': ui.filter = el.dataset.v; render(); break;
      case 'theme': db.settings.appearance = el.dataset.v; save(); render(); break;
      case 'askNotif': if ('Notification' in window) Notification.requestPermission().then(() => render()); break;
      case 'testNotif': notify('EGO FOCUS', 'هذا تنبيه تجريبي — التنبيهات تعمل.'); break;
      case 'pushOn': Push.enable(); break;
      case 'pushOff': Push.disable(); break;
      case 'pushTest': Push.test(); break;
      case 'export': exportData(); break;
      case 'exportEnc': exportEncrypted(); break;
      case 'backupLater': db.settings.backupRemindDismissedAt = now().toISOString(); save(); render(); break;
      case 'copyLink': { const v = el.dataset.v; if (navigator.clipboard) navigator.clipboard.writeText(v).then(() => toast('نُسخ الرابط.')).catch(() => prompt('انسخ الرابط:', v)); else prompt('انسخ الرابط:', v); } break;
      case 'import': document.getElementById('importFile')?.click(); break;
      case 'prio': ui.editDraft.priority = el.dataset.v; render(); break;
      case 'quickDate': { const d = ui.editDraft.due, day = D.addDays(D.startOfDay(now()), +el.dataset.d); ui.editDraft.due = D.atTime(day, d.getHours(), d.getMinutes()); render(); } break;
      case 'saveTask': {
        const d = ui.editDraft; const draft = Object.assign({}, d, { offsets: d.remOn ? d.offsets : [] });
        if (!draft.title.trim()) return;
        const t = ui.editId && S.get(ui.editId);
        if (t) S.update(t, draft); else S.add(draft);
        closeSheet();
        if (!t) maybeAskNotifications(draft);
      } break;
      case 'sheetToggle': { const t = S.get(ui.editId); if (t) { ui.sheet = null; S.toggle(t); ui.editId = null; } } break;
      case 'delete': { const t = S.get(ui.editId); if (t) { ui.sheet = null; ui.editId = null; S.remove(t); } } break;
      case 'mic': ui.assistant.listening ? (stopListening(), render()) : startListening(); break;
      case 'analyze': analyze(); break;
      case 'example': ui.assistant.command = el.dataset.v; analyze(); break;
      case 'assistSave': {
        const a = ui.assistant; if (!a.draft.title.trim()) return;
        S.add({ title: a.draft.title, due: a.draft.due, recurrence: a.draft.recurrence, offsets: a.draft.offsets, priority: 'normal', category: 'personal' });
        closeSheet(); toast('تمت إضافة المهمة.'); maybeAskNotifications(a.draft);
      } break;
      default: if (EXT.acts[act]) EXT.acts[act](el, e);
    }
  });

  function quickSave() {
    const q = ui.quick, r = q.parsed, def = +db.settings.defaultReminder;
    if (!q.title.trim()) return;
    ui.sheet = null;
    S.add({ title: r ? r.title : q.title, due: r ? r.date : q.due, priority: q.priority, category: 'personal', recurrence: q.recurrence != null ? q.recurrence : (r ? r.recurrence : 'none'),
      offsets: q.remind ? (r ? r.reminderOffsets : [Math.max(def, 0)]) : [], noteId: q.noteId || null });
    if (q.noteId) toast('أُضيفت المهمة وربطت بالملاحظة.');
    maybeAskNotifications({ offsets: q.remind ? [0] : [] });
  }
  document.addEventListener('submit', e => {
    if (e.target.dataset.form === 'noteQuick') {
      e.preventDefault();
      const title = e.target.querySelector('input').value.trim();
      if (EXT.acts.noteCapture) EXT.acts.noteCapture(title); // empty = blank editor, same as tasks
    }
    if (e.target.dataset.form === 'quick') {
      e.preventDefault();
      const inp = e.target.querySelector('input'), title = inp.value.trim(); if (!title) { openQuick(); return; }
      const def = +db.settings.defaultReminder, r = parseQuick(title);
      S.add(r ? { title: r.title, due: r.date, recurrence: r.recurrence, offsets: r.reminderOffsets } : { title, due: D.suggestedDue(now()), offsets: def >= 0 ? [def] : [] });
    }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'qaTitle') { e.preventDefault(); quickSave(); } });

  document.addEventListener('input', e => {
    const el = e.target;
    if (el.id === 'homeSearch') { ui.homeSearch = el.value; const r = document.getElementById('homeSearchResults'); if (r) r.innerHTML = searchResultsHtml(); return; }
    if (el.id === 'quickInput') { const h = document.getElementById('quickHint'); if (h) h.innerHTML = el.value.trim().length > 3 ? hintHtml(parseQuick(el.value)) : ''; return; }
    if (el.id === 'qaTitle') {
      const q = ui.quick; q.title = el.value; q.parsed = el.value.trim().length > 3 ? parseQuick(el.value) : null; q.hint = hintHtml(q.parsed);
      document.getElementById('qaHint').innerHTML = q.hint; document.getElementById('qaSave').disabled = !el.value.trim();
      document.querySelector('.qa-row')?.classList.toggle('dim', !!q.parsed); return;
    }
    if (el.id === 'cmd') { ui.assistant.command = el.value; const b = document.getElementById('analyzeBtn'); if (b) b.disabled = !el.value.trim(); if (ui.assistant.result) { ui.assistant.result = null; render(); document.getElementById('cmd')?.focus(); } return; }
    if (el.dataset.actInput === 'taskSearch') { ui.taskSearch = el.value; const pos = el.selectionStart; render(); const n = document.querySelector('[data-act-input="taskSearch"]'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (err) {} } return; }
    if (el.dataset.actInput === 'search') { ui.search = el.value; const list = document.getElementById('allList'); if (list) { const html = sheetAll(); const tmp = document.createElement('div'); tmp.innerHTML = html; list.innerHTML = tmp.querySelector('#allList').innerHTML; } return; }
    if (el.dataset.f && ui.editDraft) {
      const f = el.dataset.f;
      if (f === 'title' || f === 'details' || f === 'notes') { ui.editDraft[f] = el.value; if (f === 'title') document.getElementById('saveBtn').disabled = !el.value.trim(); }
      return;
    }
    if (el.dataset.af === 'title' && ui.assistant) { ui.assistant.draft.title = el.value; const btn = document.querySelector('[data-act=assistSave]'); if (btn) btn.disabled = !(el.value.trim() && (!ui.assistant.result.needsClarification || ui.assistant.confirmed)); }
  });

  document.addEventListener('change', e => {
    const el = e.target;
    if (el.dataset.set) {
      const k = el.dataset.set, s = db.settings;
      s[k] = el.type === 'checkbox' ? el.checked : (k === 'defaultReminder' ? +el.value : el.value);
      save(); render(); Push.sync();
      if (k === 'remindersEnabled' && el.checked && !s.pushEnabled) maybeAskNotifications({ offsets: [0] });
      return;
    }
    if (el.id === 'importFile') { importData(el.files[0]); el.value = ''; return; }
    if (el.dataset.q === 'due' && ui.quick) { const v = fromLocalInput(el.value); if (v) { ui.quick.due = v; ui.quick.parsed = null; ui.quick.hint = ''; } render(); return; }
    if (el.dataset.f && ui.editDraft) {
      const f = el.dataset.f, d = ui.editDraft;
      if (f === 'due') { const v = fromLocalInput(el.value); if (v) d.due = v; render(); }
      else if (f === 'category' || f === 'recurrence') { d[f] = el.value; render(); }
      else if (f === 'remOn') { d.remOn = el.checked; if (d.remOn && !d.offsets.length) d.offsets = [0]; render(); }
      return;
    }
    if (el.dataset.off != null && ui.editDraft) {
      const o = +el.dataset.off, set = new Set(ui.editDraft.offsets);
      el.checked ? set.add(o) : set.delete(o); ui.editDraft.offsets = [...set].sort((a, b) => a - b); return;
    }
    if (el.dataset.af && ui.assistant) {
      const a = ui.assistant, f = el.dataset.af;
      if (f === 'due') { const v = fromLocalInput(el.value); if (v) a.draft.due = v; }
      else if (f === 'recurrence') a.draft.recurrence = el.value;
      else if (f === 'reminder') a.draft.offsets = +el.value < 0 ? [] : [+el.value];
      else if (f === 'confirmed') a.confirmed = el.checked;
      render();
    }
  });

  function maybeAskNotifications(draft) {
    if ((draft.offsets || []).length && 'Notification' in window && Notification.permission === 'default') Notification.requestPermission().then(() => render());
  }

  function shareBackup(text, name) {
    const blob = new Blob([text], { type: 'application/json' });
    const file = new File([blob], name, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) navigator.share({ files: [file], title: 'EGO FOCUS' }).catch(() => {});
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
    db.settings.lastBackupAt = now().toISOString(); save();
  }
  function plainBackupText() {
    return JSON.stringify({ app: 'EGO FOCUS', version: 1, exportedAt: new Date().toISOString(), data: db }, null, 2);
  }
  function exportData() {
    shareBackup(plainBackupText(), 'EGO-FOCUS-backup-' + toLocalInput(now()).slice(0, 10) + '.json');
  }
  async function exportEncrypted() {
    const pw = prompt('اختر كلمة سر للنسخة الاحتياطية المشفرة (لن تُحفظ عندنا):');
    if (!pw) return;
    if (pw.length < 6) { toast('كلمة السر قصيرة — 6 أحرف على الأقل.'); return; }
    if (prompt('أعد كتابة كلمة السر للتأكيد:') !== pw) { toast('كلمتا السر غير متطابقتين.'); return; }
    try {
      const enc = await window.EGOCore.Backup.encrypt(plainBackupText(), pw);
      shareBackup(JSON.stringify(enc, null, 2), 'EGO-FOCUS-backup-encrypted-' + toLocalInput(now()).slice(0, 10) + '.json');
      toast('حُفظت النسخة المشفرة. احتفظ بكلمة السر في مكان آمن.');
    } catch (e) { toast('تعذر التشفير في هذا المتصفح.'); }
  }
  function restoreBackup(j) {
    const d = j.data || j;
    if (!Array.isArray(d.tasks)) throw new Error('bad');
    const nFocus = window.EGOCore.Focus.sanitize(d.focusSessions).length;
    if (!confirm(`استبدال البيانات الحالية بـ ${d.tasks.length} مهمة${nFocus ? ' و' + nFocus + ' جلسة تركيز' : ''} من النسخة الاحتياطية؟`)) return;
    db = Object.assign(JSON.parse(JSON.stringify(defaults)), d); db.settings = Object.assign({}, defaults.settings, d.settings || {});
    db.focusSessions = window.EGOCore.Focus.sanitize(d.focusSessions);
    save(); render(); toast('تمت استعادة البيانات.');
  }
  function importData(file) {
    if (!file) return;
    const r = new FileReader();
    r.onload = async () => {
      try {
        const j = JSON.parse(r.result);
        if (window.EGOCore.Backup.isEncrypted(j)) {
          const pw = prompt('هذه النسخة مشفرة — أدخل كلمة السر:');
          if (!pw) return;
          let text;
          try { text = await window.EGOCore.Backup.decrypt(j, pw); }
          catch (e) { toast('كلمة السر غير صحيحة.'); return; }
          restoreBackup(JSON.parse(text));
        } else restoreBackup(j);
      } catch (e) { toast('الملف غير صالح.'); }
    };
    r.readAsText(file);
  }

  // ---------- Swipe: right = complete / reopen, left = postpone to tomorrow (delete if done), all with undo ----------
  let sw = null, swallowClick = false;
  document.addEventListener('touchstart', e => {
    const wrap = e.target.closest('[data-swipe],[data-swipe-note]'); if (!wrap || e.target.closest('.check')) return;
    const t = e.touches[0]; sw = { wrap, row: wrap.querySelector('.task, .note-row'), x: t.clientX, y: t.clientY, dx: 0, active: false };
  }, { passive: true });
  document.addEventListener('touchmove', e => {
    if (!sw) return; const t = e.touches[0], dx = t.clientX - sw.x, dy = t.clientY - sw.y;
    if (!sw.active) { if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.3) { sw.active = true; sw.row.classList.add('dragging'); } else if (Math.abs(dy) > 10) { sw = null; return; } else return; }
    sw.dx = Math.max(-160, Math.min(160, dx));
    sw.row.style.transform = `translateX(${sw.dx}px)`;
    sw.wrap.classList.toggle('right', sw.dx > 0); sw.wrap.classList.toggle('left', sw.dx < 0);
  }, { passive: true });
  document.addEventListener('touchend', () => {
    if (!sw) return; const { wrap, row, dx, active } = sw; sw = null;
    if (!active) return; swallowClick = true; setTimeout(() => { swallowClick = false; }, 350);
    row.classList.remove('dragging');
    if (wrap.dataset.swipeNote && EXT.swipe.note) {
      if (Math.abs(dx) > 90) { row.style.transform = `translateX(${dx > 0 ? 110 : -110}%)`; row.style.opacity = '0'; setTimeout(() => EXT.swipe.note(wrap.dataset.swipeNote, dx > 0 ? 'right' : 'left'), 220); }
      else { row.style.transform = ''; setTimeout(() => wrap.classList.remove('left', 'right'), 300); }
      return;
    }
    const t = S.get(wrap.dataset.swipe);
    const act = t && window.EGOCore.Swipe.action(dx, t.completed);
    if (act === 'complete' || act === 'reopen') { row.style.transform = 'translateX(110%)'; setTimeout(() => S.toggleUndo(t), 220); }
    else if (act === 'postpone') { row.style.transform = 'translateX(-110%)'; row.style.opacity = '0'; setTimeout(() => S.postpone(t), 220); }
    else if (act === 'delete') { row.style.transform = 'translateX(-110%)'; row.style.opacity = '0'; setTimeout(() => S.remove(t), 220); }
    else { row.style.transform = ''; setTimeout(() => wrap.classList.remove('left', 'right'), 300); }
  });
  document.addEventListener('click', e => { if (swallowClick) { e.stopPropagation(); e.preventDefault(); } }, true);

  // ---------- Boot ----------
  load();
  window.EGO_API = { get db() { return db; }, save, persist, render, ui, icon, esc, F, D, S, toast, undoBar, openSheet, closeSheet, openQuick, captureBar, ART, EXT, now, uid, CATEGORIES, label, isStandalone, empty, secHead, taskRow, notify, dictate, stopDictation, micBtn };
  (window.EGO_PLUGINS || []).forEach(fn => fn(window.EGO_API));
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', render);
  render();
  checkReminders();
  setInterval(checkReminders, 20000);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { stopDictation(); EXT.onHidden.forEach(f => f()); return; }
    EXT.onVisible.forEach(f => f()); render(); checkReminders(); Push.sync();
  });
  Push.sync(); updateBadge();
  const startTab = new URLSearchParams(location.search).get('tab');
  if (startTab) { ui.tab = ['home', 'tasks', 'calendar', 'notes', 'settings'].includes(startTab) ? startTab : 'tasks'; render(); } // old ?tab=focus/reports links land on tasks
  const startAction = window.EGOCore.DeepLink.parse(location.search);
  if (startAction === 'today') { ui.tab = 'home'; render(); }
  else if (startAction === 'add-task') { ui.tab = 'home'; render(); openQuick(); }
  else if (startAction === 'add-note') { ui.tab = 'notes'; render(); if (EXT.acts.noteNew) EXT.acts.noteNew(); }
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (!refreshing) { refreshing = true; location.reload(); } });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
      const offer = worker => {
        if (!worker || !navigator.serviceWorker.controller) return;
        const el = document.createElement('div'); el.className = 'undo update-bar';
        el.innerHTML = '<span>يتوفر تحديث جديد لـ EGO FOCUS</span><button>تحديث الآن</button>';
        el.querySelector('button').onclick = () => { el.remove(); worker.postMessage({ type: 'SKIP_WAITING' }); };
        document.body.appendChild(el);
      };
      if (reg.waiting) offer(reg.waiting);
      reg.update().catch(() => {});
      reg.addEventListener('updatefound', () => {
        const w = reg.installing;
        w && w.addEventListener('statechange', () => { if (w.state === 'installed') offer(w); });
      });
      setInterval(() => reg.update().catch(() => {}), 60 * 60000);
      document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
    }).catch(() => {});
  }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
})();
