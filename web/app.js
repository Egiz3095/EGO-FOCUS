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
    copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>',
    share: '<path d="M12 3v13M7 8l5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>', msg: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
    star: '<path d="M12 3l2.7 5.6 6.1.8-4.5 4.2 1.1 6-5.4-3-5.4 3 1.1-6L3.2 9.4l6.1-.8z"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
    camera: '<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.5"/>',
    image: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M3 17l5-4 4 3 3-2 6 4"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>', clip: '<path d="M21 11l-8.5 8.5a5 5 0 0 1-7-7L14 4a3.5 3.5 0 0 1 5 5l-8.5 8.5a2 2 0 0 1-3-3L15 7"/>', expand: '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>',
    bulb: '<path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z"/>', drive: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M7 15h.01M11 15h6"/>'
  };
  const icon = (n) => '<svg class="i" viewBox="0 0 24 24" aria-hidden="true">' + (P[n] || '') + '</svg>';
  const ART = {
    sun: '<svg class="art" viewBox="0 0 120 90" aria-hidden="true"><circle cx="60" cy="46" r="26" fill="var(--primary-soft)"/><circle cx="60" cy="46" r="14" fill="var(--primary)"/><path d="M60 8v8M60 76v8M22 46h8M90 46h8M33 19l6 6M81 67l6 6M33 73l6-6M81 25l6-6" stroke="var(--primary)" stroke-width="3" opacity=".55" stroke-linecap="round"/></svg>',
    cal: '<svg class="art" viewBox="0 0 120 90" aria-hidden="true"><rect x="26" y="18" width="68" height="58" rx="14" fill="var(--primary-soft)"/><rect x="26" y="18" width="68" height="16" rx="8" fill="var(--primary)"/><circle cx="46" cy="52" r="5" fill="var(--primary)"/><circle cx="60" cy="52" r="5" fill="var(--primary)"/><circle cx="74" cy="52" r="5" fill="var(--primary-soft)" stroke="var(--primary)" stroke-width="2"/></svg>',
    done: '<svg class="art" viewBox="0 0 120 90" aria-hidden="true"><circle cx="60" cy="45" r="32" fill="var(--primary-soft)"/><circle cx="60" cy="45" r="20" fill="var(--primary)"/><path d="M51 45l6 6 12-13" stroke="var(--on-primary)" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/><circle cx="96" cy="22" r="4" fill="var(--primary)"/><circle cx="24" cy="66" r="3" fill="var(--coral)"/></svg>',
    list: '<svg class="art" viewBox="0 0 120 90" aria-hidden="true"><rect x="22" y="18" width="76" height="16" rx="8" fill="var(--primary-soft)"/><rect x="22" y="40" width="76" height="16" rx="8" fill="var(--card-2)"/><rect x="22" y="62" width="50" height="12" rx="6" fill="var(--primary-soft)"/><circle cx="34" cy="26" r="4" fill="var(--primary)"/><circle cx="34" cy="48" r="4" fill="var(--primary)"/></svg>'
  };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------- Formatting ----------
  const LOC = 'ar-u-nu-latn-ca-gregory';
  // 5.10: building an Intl formatter is costly — make each one once.
  const FMT = new Map();
  const fmt = (opts) => { const k = JSON.stringify(opts); let f = FMT.get(k); if (!f) { f = new Intl.DateTimeFormat(LOC, opts); FMT.set(k, f); } return f; };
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
  const defaults = { tasks: [], events: [], fired: [], focusSessions: [], templates: [], taskTrash: [], projects: [], settings: { ghUser: 'Egiz3095', morningPlan: true, lastPlan: '', textSize: 'm', tipsSeen: [], appearance: 'system', colorTheme: 'pure', remindersEnabled: true, overdueReminders: true, autoAddAfterDictation: true, autoAddDelay: 8, defaultReminder: 0, briefEnabled: false, briefTime: '08:00', lastBrief: '', summaryEnabled: true, morningTime: '08:00', eveningTime: '21:00', weeklyReview: true, reviewDay: 5, reviewTime: '16:00', lastReview: '', lastReviewNotice: '', lastMorningSummary: '', lastEveningSummary: '',
    deviceId: '', pushEnabled: false, pushShowTitles: true, top3: null, briefDismissed: '', lastBackupAt: '', backupRemindDismissedAt: '' } };
  let db;
  function load() {
    try { db = JSON.parse(localStorage.getItem(KEY)) || null; } catch (e) { db = null; }
    if (!db) db = JSON.parse(JSON.stringify(defaults));
    db.settings = Object.assign({}, defaults.settings, db.settings || {});
    db.fired = db.fired || [];
    db.focusSessions = window.EGOCore.Focus.sanitize(db.focusSessions);
    db.templates = window.EGOCore.Ideas.sanitizeTemplates(db.templates);
    // Deleted tasks stay 30 days (5.6).
    const cut = Date.now() - 30 * 86400000;
    db.taskTrash = (Array.isArray(db.taskTrash) ? db.taskTrash : []).filter(x => x && x.task && new Date(x.deletedAt).getTime() > cut);
    if (!Array.isArray(db.settings.tipsSeen)) db.settings.tipsSeen = [];
    db.tasks.forEach(t => { t.subtasks = window.EGOCore.Ideas.sanitizeSubtasks(t.subtasks); });
    if (db.settings.briefEnabled && !db.settings.morningTime) db.settings.morningTime = db.settings.briefTime || '08:00';
    db.settings.top3 = window.EGOCore.Home.sanitizeTop3(db.settings.top3, now());
    // 5.4: «أبيض نقي» is the app's look; installs still on the old default move to it once.
    if (!db.settings.paletteV54) { if (db.settings.colorTheme === 'calm' || !db.settings.colorTheme) db.settings.colorTheme = 'pure'; db.settings.paletteV54 = true; }
    db.settings.colorTheme = window.EGOCore.Themes.sanitize(db.settings.colorTheme);
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(db)); }
    catch (e) { toast('تعذر الحفظ على الجهاز — المساحة ممتلئة؟'); return; }
    EXT.onSave.forEach(f => { try { f(); } catch (e) { /* sync must never break saving */ } });
  }
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
  // 5.10: parse each due string once (sorting compares it hundreds of times).
  const DUE = new Map();
  const due = t => { const v = t.due; if (v instanceof Date) return new Date(v.getTime()); let ms = DUE.get(v); if (ms === undefined) { ms = new Date(v).getTime(); if (DUE.size > 5000) DUE.clear(); DUE.set(v, ms); } return new Date(ms); };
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
      const rec = draft.recurrence || 'none', rx = Recurrence.clean(rec, Recurrence.of(draft));
      const d = Recurrence.align(cleanMinute(draft.due), rec, Recurrence.of(rx)), ts = now().toISOString();
      const t = { id: uid(), title, ...rx, details: (draft.details || '').trim(), notes: (draft.notes || '').trim(), due: d.toISOString(),
        priority: draft.priority || 'normal', category: draft.category || 'work', recurrence: draft.recurrence || 'none',
        anchorDay: draft.recurrence === 'monthly' ? d.getDate() : 0, offsets: [...new Set(draft.offsets || [])].sort((a, b) => a - b),
        completed: false, completedAt: null, createdAt: ts, updatedAt: ts, noteId: draft.noteId || null, projectId: draft.projectId || null,
        subtasks: window.EGOCore.Ideas.sanitizeSubtasks(draft.subtasks), photoId: draft.photoId || null, files: (draft.files || []).slice() };
      db.tasks.push(t); persist(); return t;
    },
    update(t, draft) {
      const title = (draft.title || '').trim(); if (!title) return;
      const rx = Recurrence.clean(draft.recurrence, Recurrence.of(draft));
      const d = Recurrence.align(cleanMinute(draft.due), draft.recurrence, Recurrence.of(rx)); const changed = d.getTime() !== due(t).getTime() || draft.recurrence !== t.recurrence;
      Object.assign(t, { title, ...rx, details: (draft.details || '').trim(), notes: (draft.notes || '').trim(), due: d.toISOString(),
        priority: draft.priority, category: draft.category, recurrence: draft.recurrence, offsets: [...new Set(draft.offsets)].sort((a, b) => a - b), updatedAt: now().toISOString(),
        subtasks: window.EGOCore.Ideas.sanitizeSubtasks(draft.subtasks), photoId: draft.photoId ?? t.photoId ?? null, files: (draft.files || t.files || []).slice(),
        projectId: draft.projectId !== undefined ? (draft.projectId || null) : (t.projectId || null) });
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
        else { t.due = Recurrence.nextOccurrence(due(t), n, t.recurrence, t.anchorDay, Recurrence.of(t)).toISOString(); (t.subtasks || []).forEach(x => { x.done = false; }); }
      }
      t.updatedAt = n.toISOString(); buzz(t.completed || t.recurrence !== 'none' ? 30 : 15); persist();
    },
    remove(t) {
      const idx = db.tasks.indexOf(t), events = db.events.filter(e => e.taskId === t.id);
      const entry = { id: t.id, deletedAt: now().toISOString(), task: t, events };
      db.tasks = db.tasks.filter(x => x !== t); db.events = db.events.filter(e => e.taskId !== t.id);
      db.taskTrash = [entry, ...(db.taskTrash || []).filter(x => x.id !== t.id)].slice(0, 300); persist();
      undoBar('اتنقلت «' + t.title + '» للمحذوفات', () => { db.taskTrash = db.taskTrash.filter(x => x !== entry); db.tasks.splice(Math.min(idx, db.tasks.length), 0, t); db.events.push(...events); persist(); });
    },
    postpone(t) {
      const from = t.due, to = window.EGOCore.Swipe.postponeDate(due(t), now()), count = t.postponeCount || 0;
      t.due = to.toISOString(); t.postponeCount = count + 1; t.updatedAt = now().toISOString(); persist();
      undoBar('أُجّلت «' + t.title + '» لبكرة', () => { t.due = from; t.postponeCount = count; persist(); });
    },
    // Move to a chosen date (sheet / long-press / voice); later = postponed.
    postponeTo(t, to, label) {
      const from = t.due, count = t.postponeCount || 0, cdone = t.completed, cat = t.completedAt;
      if (to > due(t)) t.postponeCount = count + 1;
      if (t.completed) { t.completed = false; t.completedAt = null; }
      t.due = to.toISOString(); t.updatedAt = now().toISOString(); persist();
      undoBar('«' + t.title + '» ← ' + (label || Format.arabicDateTime(to)), () => { t.due = from; t.postponeCount = count; t.completed = cdone; t.completedAt = cat; persist(); });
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
        else if (!t.completed && t.recurrence !== 'none' && Recurrence.occursOn(day, due(t), t.recurrence, t.anchorDay, Recurrence.of(t)))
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

  // ---------- Photos (3.8): IndexedDB, local only ----------
  // Compressed client-side (max 1280px JPEG) and stored as blobs in
  // IndexedDB so localStorage never blows up. Included in backups as
  // data URLs. Nothing leaves the device except inside a backup the
  // user exports themselves.
  const Photos = {
    _db: null, _urls: {},
    open() {
      if (Photos._db) return Photos._db;
      Photos._db = new Promise((res, rej) => {
        const req = indexedDB.open('egofocus-photos', 1);
        req.onupgradeneeded = () => req.result.createObjectStore('photos');
        req.onsuccess = () => res(req.result);
        req.onerror = () => rej(req.error);
      });
      return Photos._db;
    },
    async _tx(mode, fn) {
      const db = await Photos.open();
      return new Promise((res, rej) => {
        const tx = db.transaction('photos', mode);
        const req = fn(tx.objectStore('photos'));
        tx.oncomplete = () => res(req && req.result);
        tx.onerror = () => rej(tx.error);
      });
    },
    put(id, blob, quiet) { delete Photos._urls[id]; return Photos._tx('readwrite', s => s.put(blob, id)).then(r => { if (!quiet) EXT.onPhoto.forEach(f => f(id, false)); return r; }); },
    get(id) { return Photos._tx('readonly', s => s.get(id)); },
    del(id, quiet) { delete Photos._urls[id]; return Photos._tx('readwrite', s => s.delete(id)).then(r => { if (!quiet) EXT.onPhoto.forEach(f => f(id, true)); return r; }); },
    async all() {
      const db = await Photos.open();
      return new Promise((res, rej) => {
        const out = {}, tx = db.transaction('photos', 'readonly');
        const cur = tx.objectStore('photos').openCursor();
        cur.onsuccess = () => { const c = cur.result; if (c) { out[c.key] = c.value; c.continue(); } else res(out); };
        cur.onerror = () => rej(cur.error);
      });
    },
    async url(id) {
      if (!id) return null;
      if (Photos._urls[id]) return Photos._urls[id];
      const blob = await Photos.get(id).catch(() => null);
      if (!blob) return null;
      return (Photos._urls[id] = URL.createObjectURL(blob));
    },
    async compress(file) {
      const bmp = await createImageBitmap(file).catch(() => null);
      if (!bmp) return file;
      const scale = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
      if (scale === 1 && file.size < 600000) return file;
      const cv = document.createElement('canvas');
      cv.width = Math.round(bmp.width * scale); cv.height = Math.round(bmp.height * scale);
      cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
      return new Promise(res => cv.toBlob(b => res(b || file), 'image/jpeg', 0.82));
    },
    blobToDataUrl(blob) {
      return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob); });
    },
    async dataUrlToBlob(u) { return (await fetch(u)).blob(); }
  };
  // ---------- File attachments (5.0): any file, several per task ----------
  // Stored as blobs in their own IndexedDB on the device; task.files keeps
  // only {id, name, type, size, at}. Synced (encrypted, in chunks) and
  // included in backups.
  const Files = {
    MAX: 20 * 1024 * 1024,
    _db: null,
    open() {
      if (Files._db) return Files._db;
      Files._db = new Promise((res, rej) => {
        const req = indexedDB.open('egofocus-files', 1);
        req.onupgradeneeded = () => { req.result.createObjectStore('files'); req.result.createObjectStore('chunks'); };
        req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error);
      });
      return Files._db;
    },
    async _tx(store, mode, fn) {
      const db = await Files.open();
      return new Promise((res, rej) => { const tx = db.transaction(store, mode); const req = fn(tx.objectStore(store)); tx.oncomplete = () => res(req && req.result); tx.onerror = () => rej(tx.error); });
    },
    put(id, blob, quiet) { return Files._tx('files', 'readwrite', s => s.put(blob, id)).then(r => { if (!quiet) EXT.onFile.forEach(f => f(id, false)); return r; }); },
    get(id) { return Files._tx('files', 'readonly', s => s.get(id)); },
    del(id, quiet) { return Files._tx('files', 'readwrite', s => s.delete(id)).then(r => { if (!quiet) EXT.onFile.forEach(f => f(id, true)); return r; }); },
    async keys() { return (await Files._tx('files', 'readonly', s => s.getAllKeys())) || []; },
    chunkPut(key, val) { return Files._tx('chunks', 'readwrite', s => s.put(val, key)); },
    chunkGet(key) { return Files._tx('chunks', 'readonly', s => s.get(key)); },
    chunkDel(key) { return Files._tx('chunks', 'readwrite', s => s.delete(key)); },
    size: n => n < 1024 ? n + ' بايت' : n < 1048576 ? Math.round(n / 1024) + ' ك.ب' : (n / 1048576).toFixed(1) + ' م.ب',
    kind: f => /^image\//.test(f.type) ? 'image' : (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) ? 'pdf' : 'file',
    referenced() { const ids = new Set(); [...db.tasks, ...(db.templates || []), ...(db.taskTrash || []).map(x => x.task), ui.editDraft || {}].forEach(t => (t.files || []).forEach(f => ids.add(f.id))); return ids; },
    // Delete stored files that no task points to any more (after deletes).
    async gc() { try { const keep = Files.referenced(); for (const id of await Files.keys()) if (!keep.has(id)) await Files.del(id); } catch (e) { /* storage unavailable */ } }
  };
  async function openFile(meta) {
    const blob = await Files.get(meta.id).catch(() => null);
    if (!blob) { toast('الملف لسه ما وصلش على الجهاز ده — هيوصل مع المزامنة.'); return; }
    const url = URL.createObjectURL(blob);
    if (Files.kind(meta) === 'image') {
      document.querySelector('.photo-view')?.remove();
      const el = document.createElement('div'); el.className = 'photo-view';
      el.innerHTML = `<img src="${url}" alt="${esc(meta.name)}"><button aria-label="إغلاق">✕</button>`;
      el.onclick = () => el.remove(); document.body.appendChild(el); return;
    }
    const file = new File([blob], meta.name, { type: meta.type || blob.type });
    if (!matchMedia('(pointer: fine)').matches && navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: meta.name }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
    }
    const w = window.open(url, '_blank');
    if (!w) { const a = document.createElement('a'); a.href = url; a.download = meta.name; a.click(); }
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  const fileIcon = f => icon(Files.kind(f) === 'image' ? 'image' : Files.kind(f) === 'pdf' ? 'book' : 'clip');
  // Attachments as cards (5.6.3): image previews, a coloured type label for
  // documents, the name kept left-to-right safe, size, and a small ✕.
  const EXT_COLORS = [[/^pdf$/, '#D1343A'], [/^(xlsx?|csv|ods)$/, '#1E7B45'], [/^(docx?|odt|rtf|txt)$/, '#2B5CB8'], [/^(pptx?|key|odp)$/, '#C4561E'], [/^(zip|rar|7z)$/, '#6B5B95']];
  function splitName(name) { const m = /^(.*?)(?:\.([A-Za-z0-9]{1,5}))?$/.exec(String(name || '')); return { base: m[1] || name, ext: (m[2] || '').toLowerCase() }; }
  function fileCards(files, editable) {
    const card = f => {
      const { base, ext } = splitName(f.name), img = Files.kind(f) === 'image';
      const color = (EXT_COLORS.find(c => c[0].test(ext)) || [0, '#6B6B6B'])[1];
      const x = editable ? `<button class="att-x" data-act="fileDel" data-id="${f.id}" aria-label="حذف ${esc(f.name)}">${icon('x')}</button>` : '';
      return `<div class="att-card ${img ? 'is-img' : ''}"><button class="att-hit" data-act="fileOpen" data-id="${f.id}" aria-label="فتح ${esc(f.name)}">
        ${img ? `<img data-file-thumb="${f.id}" alt="">` : `<span class="att-type" style="--c:${color}">${esc((ext || 'ملف').toUpperCase().slice(0, 4))}</span>`}
        <span class="att-meta"><bdi class="att-name">${esc(base)}</bdi><small>${img ? 'صورة · ' : ''}<bdi>${Files.size(f.size)}</bdi></small></span></button>${x}</div>`;
    };
    return `<div class="att-grid">${files.map(card).join('')}${editable ? `<button class="att-card att-add" data-act="fileAdd">${icon('plus')}<span>إرفاق</span></button>` : ''}</div>`;
  }
  const thumbCache = new Map();

  // Fill every <img data-photo="id"> after render (thumbnails in pages).
  // 5.10: partial redraw — only what changed is touched (see morph.js).
  // The first paint and a switch of section/page use a plain replace.
  let lastShape = '';
  function paint(html) {
    const shape = [layout(), ui.tab, ui.page ? ui.page.type + ':' + (ui.page.id || '') : '', ui.sheet || ''].join('/');
    const el = $app();
    if (window.EGOMorph && el.firstChild && shape === lastShape) window.EGOMorph(el, html);
    else el.innerHTML = html;
    lastShape = shape;
  }
  function hydratePhotos() {
    document.querySelectorAll('img[data-photo]').forEach(async img => {
      const u = await Photos.url(img.dataset.photo);
      if (u && img.isConnected) img.src = u;
    });
    document.querySelectorAll('img[data-file-thumb]').forEach(async img => {
      const id = img.dataset.fileThumb;
      if (!thumbCache.has(id)) { const b = await Files.get(id).catch(() => null); if (!b) { img.closest('.att-card')?.classList.add('missing'); return; } thumbCache.set(id, URL.createObjectURL(b)); }
      if (img.isConnected) img.src = thumbCache.get(id);
    });
  }
  async function viewPhoto(id) {
    const u = await Photos.url(id);
    if (!u) { toast('الصورة غير موجودة على هذا الجهاز.'); return; }
    document.querySelector('.photo-view')?.remove();
    const el = document.createElement('div'); el.className = 'photo-view';
    el.innerHTML = `<img src="${u}" alt="صورة مرفقة"><button aria-label="إغلاق">✕</button>`;
    el.onclick = () => el.remove();
    document.body.appendChild(el);
  }
  // Quick share (3.8): formatted Arabic text via the system share sheet
  // (WhatsApp etc.), clipboard fallback.
  async function shareText(title, text) {
    try {
      if (navigator.share) await navigator.share({ title, text });
      else { await navigator.clipboard.writeText(text); toast('نُسخ النص — الصقه في أي مكان.'); }
    } catch (e) { /* cancelled */ }
  }
  function taskShareText(x) {
    const lines = ['📌 ' + x.title, '🗓 ' + Format.arabicDateTime(x.due instanceof Date ? x.due : new Date(x.due))];
    if (x.priority && x.priority !== 'normal') lines.push('الأولوية: ' + label(PRIORITIES, x.priority));
    if (x.recurrence && x.recurrence !== 'none') lines.push('التكرار: ' + Recurrence.label(x.recurrence, Recurrence.of(x)));
    const subs = window.EGOCore.Ideas.sanitizeSubtasks(x.subtasks);
    if (subs.length) lines.push('', ...subs.map(s2 => (s2.done ? '☑ ' : '☐ ') + s2.title));
    if ((x.details || '').trim()) lines.push('', x.details.trim());
    if ((x.notes || '').trim()) lines.push(x.notes.trim());
    lines.push('', '— من EGO FOCUS');
    return lines.join('\n');
  }

  // ---------- Reminders (while the app is open) ----------
  function plannedReminders() {
    if (!db.settings.remindersEnabled) return [];
    const n = now(), out = [];
    for (const t of db.tasks) {
      if (t.completed || !t.offsets.length) continue;
      let occ = due(t);
      if (t.recurrence !== 'none' && occ <= n) occ = Recurrence.nextOccurrence(occ, n, t.recurrence, t.anchorDay, Recurrence.of(t));
      for (const o of t.offsets) out.push({ id: `${t.id}|${o}|${occ.getTime()}`, t, offset: o, occ, fire: D.addMinutes(occ, -o) });
      // Overdue chain (3.5): +1h after the due time, then daily at the
      // original time until done. Anchored on the current occurrence;
      // for recurring tasks it stops at the next occurrence.
      if (db.settings.overdueReminders) {
        const stopAt = t.recurrence !== 'none' ? Recurrence.next(due(t), t.recurrence, t.anchorDay, Recurrence.of(t)) : null;
        for (const c of window.EGOCore.Overdue.chain(due(t), D.addMinutes(n, -10), D.addDays(n, 1), stopAt))
          out.push({ id: `${t.id}|overdue|${c.kind}|${c.fire.getTime()}`, t, offset: null, kind: c.kind, occ: due(t), fire: c.fire });
      }
    }
    return out;
  }
  async function notify(title, body, toastOnly) {
    toast(body);
    if (toastOnly) return; // the server push delivers the system notification
    try {
      if ('Notification' in window && Notification.permission === 'granted') {
        const reg = await navigator.serviceWorker?.getRegistration();
        if (reg) reg.showNotification(title, { body, icon: 'icons/ego-192-v2.png', badge: 'icons/ego-192-v2.png', lang: 'ar', dir: 'rtl' });
        else new Notification(title, { body, icon: 'icons/ego-192-v2.png' });
      }
    } catch (e) { /* toast already shown */ }
  }
  function checkReminders() {
    const n = now(), windowStart = D.addMinutes(n, -10); // catch up on anything missed in the last 10 min
    let changed = false;
    for (const r of plannedReminders()) {
      if (r.fire <= n && r.fire >= windowStart && !db.fired.includes(r.id)) {
        db.fired.push(r.id); changed = true;
        notify('EGO FOCUS', r.kind ? window.EGOCore.Overdue.text(r.kind, r.t.title) : reminderText(r.t, r.offset, r.occ), db.settings.pushEnabled);
      }
    }
    const s = db.settings;
    // Morning/evening summaries (3.8), in-app when push is off; with push
    // on the server delivers them (scheduled 30 days ahead, refreshed on
    // every app open — content is a snapshot from the last sync).
    if (s.summaryEnabled) {
      const key = D.startOfDay(n).toDateString();
      for (const [kind, time, lastKey, title] of [
        ['morning', s.morningTime || '08:00', 'lastMorningSummary', 'صباحك منظّم مع EGO FOCUS'],
        ['evening', s.eveningTime || '21:00', 'lastEveningSummary', 'ملخص يومك — EGO FOCUS']]) {
        const [h, m] = String(time).split(':').map(Number), at = D.atTime(n, h || 0, m || 0);
        if (n >= at && n - at < 30 * 60000 && s[lastKey] !== key) {
          s[lastKey] = key; changed = true;
          if (!s.pushEnabled) notify(title, window.EGOCore.Ideas.summaryText(kind, db.tasks, db.events, n,
            db.settings.top3 && db.settings.top3.date === window.EGOCore.Home.dayKey(n) ? db.settings.top3.ids : []));
        }
      }
    }
    if (s.weeklyReview !== false && n.getDay() === +(s.reviewDay ?? 5) && s.lastReview !== window.EGOCore.Review.weekKey(n)) {
      const [h, m] = String(s.reviewTime || '16:00').split(':').map(Number), at = D.atTime(n, h || 0, m || 0), key = window.EGOCore.Review.weekKey(n);
      if (n >= at && n - at < 30 * 60000 && s.lastReviewNotice !== key) {
        s.lastReviewNotice = key; changed = true;
        if (!s.pushEnabled) notify('EGO FOCUS', 'وقت مراجعة الأسبوع — افتح التطبيق وقرر في المهام المتأجلة.');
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
      const payload = JSON.stringify(Object.assign({ deviceId: Push.deviceId() }, body));
      // 5.11.2: when the app is being closed, keepalive lets the request finish.
      const r = await fetch(Push.url() + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: payload, keepalive: document.hidden && payload.length < 60000 });
      if (!r.ok) throw new Error('HTTP ' + r.status); return r.json();
    },
    async enable() {
      const perm = await Notification.requestPermission(); // must run directly from the tap
      if (perm !== 'granted') { toast('لم يتم السماح بالإشعارات. فعّلها من إعدادات الآيفون ← الإشعارات ← EGO FOCUS.'); render(); return; }
      try {
        const reg = await navigator.serviceWorker.ready;
        const { publicKey } = await (await fetch(Push.url() + '/vapid')).json();
        const key = Uint8Array.from(atob(publicKey.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((publicKey.length + 3) % 4)), c => c.charCodeAt(0));
        // A fresh id per enable: a backup restored from another device used to
        // carry that device's id, so both shared one row on the server (5.6.1).
        db.settings.deviceId = uid(); save();
        let sub = await reg.pushManager.getSubscription();
        if (sub) { try { await sub.unsubscribe(); } catch (e) {} }
        sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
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
      const n = now(), horizon = D.addDays(n, Push.DAYS), out = [], s = db.settings;
      // 5.7.6: reminders that came due in the last 3 minutes stay in the list,
      // so a save right at the due time can't remove one before the server
      // sends it (the server keeps such a row but never re-adds a sent one).
      const since = new Date(n.getTime() - 3 * 60000);
      if (s.remindersEnabled) for (const t of db.tasks) {
        if (t.completed || !t.offsets.length) continue;
        let occ = due(t); if (t.recurrence !== 'none' && occ <= n) occ = Recurrence.nextOccurrence(occ, n, t.recurrence, t.anchorDay, Recurrence.of(t));
        for (let k = 0; k < 40 && occ <= horizon; k++) {
          for (const o of t.offsets) {
            const at = D.addMinutes(occ, -o);
            if (at > since) out.push({ id: `${t.id}|${o}|${occ.getTime()}`, at: at.getTime(), title: 'EGO FOCUS', body: s.pushShowTitles ? reminderText(t, o, occ) : 'لديك تذكير بمهمة — افتح EGO FOCUS' });
          }
          if (t.recurrence === 'none') break;
          occ = Recurrence.next(occ, t.recurrence, t.anchorDay, Recurrence.of(t));
        }
        // Overdue chain scheduled 30 days ahead on the server; every sync
        // replaces the server list, so completing/deleting/postponing the
        // task (or turning this off) cancels the rest of the chain.
        if (s.overdueReminders) {
          const stopAt = t.recurrence !== 'none' ? Recurrence.next(due(t), t.recurrence, t.anchorDay, Recurrence.of(t)) : null;
          for (const c of window.EGOCore.Overdue.chain(due(t), since, horizon, stopAt))
            out.push({ id: `${t.id}|overdue|${c.kind}|${c.fire.getTime()}`, at: c.fire.getTime(), title: 'EGO FOCUS',
              body: s.pushShowTitles ? window.EGOCore.Overdue.text(c.kind, t.title)
                : (c.kind === 'daily' ? 'لم يتم إنجاز مهمة — افتح EGO FOCUS' : 'لسه ما اتعملتش مهمة — افتح EGO FOCUS') });
        }
      }
      // Morning/evening summaries scheduled 30 days ahead; every sync
      // replaces the server list, so content refreshes on app open and
      // reflects the tasks known at sync time (honest snapshot limit).
      if (s.summaryEnabled) {
        for (let i = 0; i < Push.DAYS; i++) {
          const day = D.addDays(n, i);
          for (const [kind, time, title] of [
            ['morning', s.morningTime || '08:00', 'صباحك منظّم مع EGO FOCUS'],
            ['evening', s.eveningTime || '21:00', 'ملخص يومك — EGO FOCUS']]) {
            const [h, m] = String(time).split(':').map(Number);
            const at = D.atTime(day, h || 0, m || 0); if (at <= n) continue;
            const dayTasks = S.itemsOn(day).map(x => x.t);
            const body = s.pushShowTitles
              ? window.EGOCore.Ideas.summaryText(kind, dayTasks, db.events, day,
                  db.settings.top3 && db.settings.top3.date === window.EGOCore.Home.dayKey(day) ? db.settings.top3.ids : [])
              : (kind === 'morning' ? 'افتح EGO FOCUS لتشوف مهام اليوم.' : 'افتح EGO FOCUS لملخص يومك وترحيل الباقي لبكرة.');
            out.push({ id: 'summary|' + kind + '|' + at.getTime(), at: at.getTime(), title, body });
          }
        }
      }
      if (s.weeklyReview !== false) {
        const [h, m] = String(s.reviewTime || '16:00').split(':').map(Number);
        for (let i = 0; i < Push.DAYS; i++) {
          const day = D.addDays(n, i); if (day.getDay() !== +(s.reviewDay ?? 5)) continue;
          const at = D.atTime(day, h || 0, m || 0); if (at <= n || s.lastReview === window.EGOCore.Review.weekKey(day)) continue;
          const r = window.EGOCore.Review.pick(db.tasks, db.events, at), need = r.postponed.length + r.overdue.length;
          out.push({ id: 'review|' + at.getTime(), at: at.getTime(), title: 'مراجعة الأسبوع — EGO FOCUS',
            body: need && s.pushShowTitles ? need + ' مهام محتاجة قرار: ' + [...r.postponed, ...r.overdue].slice(0, 3).map(t => t.title).join('، ') : 'افتح EGO FOCUS وراجع أسبوعك في دقيقتين.' });
        }
      }
      const fs = window.EGOCore.Focus.active(db.focusSessions || []);
      const fEnd = fs && window.EGOCore.Focus.endsAt(fs);
      if (fEnd && fEnd > n) out.push({ id: 'focus|' + fs.id + '|' + fEnd.getTime(), at: fEnd.getTime(), title: 'EGO FOCUS — انتهى التركيز', body: s.pushShowTitles ? 'انتهت جلسة التركيز «' + fs.title + '». أحسنت!' : 'انتهت جلسة التركيز. أحسنت!' });
      // Badge for when the app is closed (5.6.2): each reminder carries the
      // number the icon should show at its time (open tasks due before the
      // end of that day, as known now); the service worker sets it on arrival.
      const open = db.tasks.filter(t => !t.completed).map(t => due(t).getTime()).sort((x, y) => x - y);
      const countAt = ms => { const end = D.addDays(D.startOfDay(new Date(ms)), 1).getTime(); let c = 0; for (const d of open) { if (d < end) c++; else break; } return Math.min(c, 99); };
      const soon = n.getTime() + 36 * 3600000;
      out.forEach(r => { if (r.at <= soon) r.id = String(r.id).slice(0, 110) + '|b' + countAt(r.at); });
      return out.sort((a, b) => a.at - b.at).slice(0, 300);
    },
    // 5.7.3: the free database allows a limited number of writes a day, so
    // reminders are kept 10 days ahead (refreshed whenever the app opens),
    // and the list is only sent when it actually changed.
    DAYS: 10,
    _timer: null, _run: null,
    sync(immediate) {
      if (!db.settings.pushEnabled || !Push.available()) return Promise.resolve();
      clearTimeout(Push._timer);
      return new Promise(res => { Push._run = async () => {
        Push._timer = null; Push._run = null;
        try {
          // 5.11.2: devices that share data (same sync code) now share ONE
          // reminders list on the server. Before building it, wait for this
          // device to have pulled the latest changes, so it never puts back
          // reminders another device already finished or postponed.
          const SY = window.__egoSync, space = SY && SY.space && SY.space();
          if (space) { const t0 = Date.now(); while (!SY.pulledAt() && Date.now() - t0 < 10000) await new Promise(r => setTimeout(r, 150)); }
          const list = Push.reminders(), h = window.EGOCore.Sync.hash(JSON.stringify(list) + '|' + (space || ''));
          let last = {}; try { last = JSON.parse(localStorage.getItem('egofocus.pushSent') || '{}'); } catch (e) {}
          if (!immediate && last.h === h && last.dev === Push.deviceId() && Date.now() - (last.at || 0) < 12 * 3600000) return;
          await Push.post('/sync', space ? { reminders: list, space } : { reminders: list });
          try { localStorage.setItem('egofocus.pushSent', JSON.stringify({ h, at: Date.now(), dev: Push.deviceId() })); } catch (e) {}
        } catch (e) { /* offline or server busy: next change or open retries */ }
        finally { res(); }
      }; Push._timer = setTimeout(() => Push._run && Push._run(), immediate ? 0 : 4000); });
    },
    // 5.11.2: a change made just before closing the app used to wait 4 s and
    // never leave the phone (the app is paused when hidden). Send it now.
    flush() { if (Push._run) { clearTimeout(Push._timer); Push._run(); } },
    async testDelayed() {
      try { await Push.post('/test-delayed', {}); toast('اقفل التطبيق دلوقتي — التنبيه هيوصل بعد 20 ثانية.', 8000); }
      catch (e) { toast('ما قدرتش أبعت التجربة' + (e && e.message ? ': ' + e.message : '') + '.', 9000); }
    },
    async testLater() {
      try { const r = await Push.post('/test-later', {}); toast('هيوصلك تذكير تجريبي حوالي ' + F.time(new Date(r.at)) + ' — اقفل التطبيق واستنى دقيقة.', 9000); }
      catch (e) { toast('ما قدرتش أجدول التجربة' + (e && e.message ? ': ' + e.message : '') + '.', 9000); }
    },
    async test() {
      const via = { apple: 'Apple (آيفون)', google: 'Google (Chrome/أندرويد)', microsoft: 'Microsoft (Edge/ويندوز)', mozilla: 'Mozilla (Firefox)' };
      const here = /iPhone|iPad/.test(navigator.userAgent) ? 'apple' : /Edg\//.test(navigator.userAgent) ? 'microsoft' : /Firefox/.test(navigator.userAgent) ? 'mozilla' : 'google';
      try {
        const r = await Push.post('/test', {});
        if (!r.ok) { toast('لم يُقبل التنبيه (رمز ' + r.status + ') — اضغط «إيقاف» ثم «تفعيل» الإشعارات.'); return; }
        if (r.service && r.service !== 'other' && r.service !== here) { toast('التنبيه راح لجهاز تاني عبر ' + via[r.service] + ' — اضغط «إيقاف» ثم «تفعيل» الإشعارات على الجهاز ده.'); return; }
        // 5.7.5: say what the server holds, so a silent problem shows here.
        let extra = '';
        if (r.write && r.write !== 'ok') extra = /exceeded|limit/i.test(r.write) ? ' — لكن الخادم وصل لحده اليومي، فالتذكيرات مش بتتحدّث لحد 3 الفجر.' : ' — لكن الخادم مش قادر يحفظ التذكيرات: ' + r.write;
        else if (typeof r.reminders === 'number') {
          const mine = Push.reminders().length;
          extra = r.reminders ? ' — على الخادم ' + r.reminders + ' تذكير لجهازك، أقربهم ' + Format.arabicDateTime(new Date(r.next)) + '.'
            : (mine ? ' — مفيش تذكيرات محفوظة لجهازك على الخادم؛ ببعتها دلوقتي.' : ' — مفيش تذكيرات جاية (فعّل «تذكيرات المهام» وحط مواعيد للمهام).');
          if (!r.reminders && mine) { try { localStorage.removeItem('egofocus.pushSent'); } catch (e) {} Push.sync(true); }
        }
        // 5.7.7: what the scheduler last did for this device.
        const tm = ms => Format.arabicDateTime(new Date(ms));
        if (r.last) extra += r.last.status === -1 ? ' آخر تذكير مجدول فشل: ' + String(r.last.rid).replace(/^error: /, '') + '.'
          : ' آخر تذكير مجدول اتبعت ' + tm(r.last.at) + (r.last.status >= 300 ? ' لكن خدمة الإشعارات رفضته (رمز ' + r.last.status + ').' : '.');
        else extra += ' لسه مفيش تذكير مجدول اتبعت لجهازك.';
        if (r.cron && r.cron.err) extra += ' الجدولة عندها خطأ: ' + r.cron.err;
        else if (r.cron && Date.now() - r.cron.at > 45 * 60000) extra += ' الجدولة ما اشتغلتش من ' + tm(r.cron.at) + '!';
        toast('أُرسل تنبيه من الخادم' + (r.service && via[r.service] ? ' عبر ' + via[r.service] : '') + extra, 15000);
      } catch (e) { toast('الخادم مش عارف الجهاز ده — اضغط «إيقاف» ثم «تفعيل» الإشعارات.'); }
    }
  };
  // ---------- Calendar subscription (5.0, opt-in) ----------
  // A secret link (token in settings, shared by all synced devices) serves
  // your tasks as a calendar to Google Calendar / iPhone Calendar. Unlike
  // sync, this feed is readable by the server — it says so in Settings.
  const Cal = {
    HKEY: 'egofocus.ics.lasthash',
    url() { return db.settings.icsToken && Push.url() ? Push.url() + '/ics/' + db.settings.icsToken + '.ics' : ''; },
    body() {
      const off = -now().getTimezoneOffset();
      return window.EGOCore.Calendar.build(db.tasks, now(), { tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Riyadh', offsetMin: off,
        labels: { priority: { high: 'أولوية مرتفعة', urgent: 'عاجلة' }, category: Object.fromEntries(CATEGORIES.map(c => [c[0], c[1]])) } });
    },
    _t: null,
    schedule(ms) { if (!db.settings.icsEnabled || !db.settings.icsToken || !Push.url()) return; clearTimeout(Cal._t); Cal._t = setTimeout(() => Cal.upload(), ms ?? 8000); },
    async upload(force) {
      const body = Cal.body(), h = window.EGOCore.Sync.hash(body.replace(/^DTSTAMP:.*$/gm, ''));
      if (!force && localStorage.getItem(Cal.HKEY) === h) return true;
      try {
        const r = await fetch(Push.url() + '/ics/put', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: db.settings.icsToken, body }) });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        localStorage.setItem(Cal.HKEY, h); db.settings.icsUploadedAt = now().toISOString();
        const el = document.getElementById('icsStatus'); if (el) el.textContent = 'اتحدّث ' + F.time(now());
        return true;
      } catch (e) { const el = document.getElementById('icsStatus'); if (el) el.textContent = 'مش متصل — هيتحدّث لما يرجع النت'; return false; }
    },
    async enable() {
      if (!db.settings.icsToken) { const b = crypto.getRandomValues(new Uint8Array(24)); db.settings.icsToken = btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
      db.settings.icsEnabled = true; save();
      const ok = await Cal.upload(true); render();
      toast(ok ? 'اتعمل رابط التقويم — ضيفه في تقويم الآيفون أو جوجل.' : 'اتعمل الرابط، وهيترفع أول ما النت يرجع.');
    },
    async disable() {
      if (!confirm('إيقاف ربط التقويم؟ الرابط الحالي هيتمسح من الخادم، والتقويم المشترك فيه هيبقى فاضي.')) return;
      const token = db.settings.icsToken;
      db.settings.icsEnabled = false; db.settings.icsToken = ''; save(); localStorage.removeItem(Cal.HKEY); render();
      try { await fetch(Push.url() + '/ics/delete', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }) }); } catch (e) { /* offline: stays until next try */ }
    }
  };
  function calSection() {
    if (!Push.url()) return '';
    const s = db.settings;
    if (!s.icsEnabled || !s.icsToken) return `<div class="group-title">ربط بالتقويم</div><div class="group">
        <button class="item btn" data-act="icsOn">${icon('calendar')} إظهار مهامي في تقويم جوجل أو الآيفون</button></div>
      <div class="group-foot">بيعمل رابط سري لتقويم فيه مهامك بمواعيدها وتكرارها، تضيفه مرة واحدة في تقويم الموبايل أو جوجل ويتحدّث لوحده. للعلم: عشان تطبيق التقويم يقرا الرابط، المهام اللي فيه (العناوين والمواعيد) بتتحفظ على خادم EGO FOCUS من غير تشفير، عكس المزامنة.</div>`;
    const url = Cal.url(), web = url.replace(/^https?:/, 'webcal:');
    return `<div class="group-title">ربط بالتقويم</div><div class="group">
        <div class="item"><span>الحالة</span><span class="val" id="icsStatus">${s.icsUploadedAt ? 'اتحدّث ' + F.time(new Date(s.icsUploadedAt)) : 'شغال'}</span></div>
        <a class="item btn" href="${esc(web)}">${icon('calendar')} إضافة لتقويم الآيفون / الماك</a>
        <button class="item btn" data-act="icsCopy">${icon('share')} نسخ الرابط (لجوجل أو أي تقويم)</button>
        <button class="item btn red" data-act="icsOff">إيقاف وحذف الرابط</button></div>
      <div class="group-foot"><b>الآيفون:</b> اضغط «إضافة لتقويم الآيفون» ← اشتراك. <b>جوجل:</b> من Google Calendar على الكمبيوتر ← بجانب «تقاويم أخرى» اضغط + ← «من عنوان URL» ← الصق الرابط. التقويم بيتحدّث لوحده: الآيفون كل ما يجيب بيانات جديدة، وجوجل كل كام ساعة (دي سرعة جوجل نفسها). الرابط سري: أي حد معاه يقدر يشوف مهامك.</div>`;
  }
  function reminderText(t, o, occ) {
    const span = { 15: '15 دقيقة', 30: '30 دقيقة', 60: 'ساعة' }[o] || (o + ' دقيقة');
    return o === 0 ? window.EGOCore.Overdue.text('due', t.title) : o === 1440 ? 'غداً الساعة ' + F.time(occ) + ': ' + t.title : 'بعد ' + span + ' (' + F.time(occ) + '): ' + t.title;
  }

  // ---------- Layout (4.1): phone / tablet / desktop ----------
  // Phone keeps the original layout untouched. Tablet: icon sidebar.
  // Desktop: full sidebar, list + detail split for tasks/notes, two-column
  // home, big month calendar, keyboard shortcuts, hover + right-click menus.
  const MQ_TAB = matchMedia('(min-width: 768px) and (min-height: 560px)');
  const MQ_DESK = matchMedia('(min-width: 1080px) and (min-height: 560px)');
  const layout = () => MQ_DESK.matches ? 'desk' : MQ_TAB.matches ? 'tab' : 'phone';
  const isDesk = () => layout() === 'desk';
  const SPLIT_TABS = ['tasks', 'notes'];

  // ---------- Extension hooks (used by notes.js) ----------
  const EXT = { views: {}, sheets: {}, acts: {}, tabs: [], homeExtra: [], paletteExtra: [], swipe: {}, page: null, calendarExtra: null, editorExtra: null, settingsExtra: null, sidebarExtra: [], onFile: [], tasksTop: null, calendarDesk: null, reportsExtra: null, onVisible: [], onHidden: [], onSave: [], onPhoto: [], miniSheets: [] };

  // ---------- UI state ----------
  const ui = { tab: 'home', sheet: null, editId: null, editDraft: null, calMonth: D.startOfMonth(new Date()), calSel: D.startOfDay(new Date()),
    period: 'week', showAllDone: false, homeSearchOpen: false, homeSearch: '', filter: 'open', search: '', taskFilter: 'all', taskSearch: '' };
  const $app = () => document.getElementById('app');

  function applyTheme() {
    const a = db.settings.appearance;
    const dark = a === 'dark' || (a === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.documentElement.dataset.palette = window.EGOCore.Themes.sanitize(db.settings.colorTheme);
    document.documentElement.dataset.text = ['l', 'xl'].includes(db.settings.textSize) ? db.settings.textSize : 'm';
    document.querySelectorAll('meta[name=theme-color]').forEach(m =>
      m.setAttribute('content', window.EGOCore.Themes.meta(db.settings.colorTheme, dark)));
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
    const row = `<div class="task p-${t.priority} ${t.completed ? 'done' : ''} ${ui.page && ui.editId === t.id ? 'current' : ''} ${ui.picked && ui.picked.includes(t.id) ? 'picked' : ''}" data-act="edit" data-id="${t.id}"${!opt.proj && isDesk() ? ' draggable="true"' : ''}>
      <button class="check" data-act="toggle" data-id="${t.id}" ${opt.proj ? 'disabled' : ''} aria-label="${t.completed ? 'إعادة فتح' : 'إكمال'} ${esc(t.title)}">${icon('check')}</button>
      <div class="body"><div class="title">${esc(t.title)}</div>
        ${t.details ? `<div class="details">${esc(t.details)}</div>` : ''}
        <div class="meta"><span class="${late ? 'late' : ''}">${icon(late ? 'alert' : 'clock')} ${when}</span><span>${icon(cat[2])} ${cat[1]}</span>
        ${t.recurrence !== 'none' ? `<span>${icon('repeat')} ${Recurrence.label(t.recurrence, Recurrence.of(t))}</span>` : ''}
        ${t.offsets.length && !t.completed ? `<span>${icon('bell')}</span>` : ''}
        ${window.EGOCore.Ideas.subtaskProgress(t.subtasks) ? `<span>${icon('list')} ${window.EGOCore.Ideas.subtaskProgress(t.subtasks).done}/${window.EGOCore.Ideas.subtaskProgress(t.subtasks).total}</span>` : ''}
        ${t.photoId ? `<span>${icon('image')}</span>` : ''}${(t.files || []).length ? `<span>${icon('clip')} ${t.files.length}</span>` : ''}</div></div>${badge}${star}${opt.proj ? '' : `<span class="row-acts">${t.completed ? '' : `<button data-act="rowPostpone" data-id="${t.id}" title="تأجيل لبكرة" aria-label="تأجيل لبكرة">${icon('clock')}</button>`}<button data-act="rowDelete" data-id="${t.id}" title="حذف" aria-label="حذف">${icon('trash')}</button></span>`}</div>`;
    if (opt.proj) return `<div class="swipe">${row}</div>`;
    return `<div class="swipe ${t.completed ? '' : 'can-postpone'}" data-swipe="${t.id}"><div class="swipe-bg task-bg"><span class="done">${icon('trash')} حذف</span><span class="del">${t.completed ? icon('check') + ' إعادة فتح' : icon('clock') + ' تأجيل'}</span></div>${row}</div>`;
  }
  const empty = (art, title, msg) => `<div class="empty">${ART[art] || ART.list}<b>${title}</b><p>${msg}</p></div>`;
  const secHead = (title, count, cls = '') => `<div class="sec-head ${cls}"><h2>${title}</h2>${count != null ? `<span class="count">${count}</span>` : ''}</div>`;
  function ring(v, size = 84, stroke = 9, color = 'var(--primary)', track = 'var(--ring-track)') {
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
  // Personal sentence under the greeting (5.7).
  function personalLineHtml(n) {
    const open = S.pending(), sod = D.startOfDay(n), eod = D.addDays(sod, 1);
    const today = db.tasks.filter(t => { const d = due(t); return d >= sod && d < eod; });
    const nextT = open.find(t => due(t) >= n && due(t) < eod);
    const r = window.EGOCore.Greeting.line({ now: n, name: db.settings.userName, next: nextT ? { title: nextT.title, at: due(nextT) } : null,
      overdue: S.overdue().filter(t => due(t) < sod).length, total: today.length, remaining: today.filter(t => !t.completed).length, streak: streak() });
    const body = typeof r === 'string' ? esc(r) : `${esc(r.pre)}<b>«${esc(r.title)}»</b> <span class="nw">الساعة ${F.time(r.at)}</span>`;
    let ask = '';
    if (!db.settings.userName && !db.settings.nameAsked && db.settings.onboarded)
      ask = `<form class="name-ask" data-form="name"><span>تحب أناديك بإيه؟</span><input id="nameAsk" maxlength="30" placeholder="اسمك" autocomplete="given-name"><button type="submit">حفظ</button><button type="button" class="later" data-act="nameLater">لاحقاً</button></form>`;
    return `<div class="personal-line">${body}</div>${ask}`;
  }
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
  // «المهمة الجاية» (5.5): one card with the next thing to do. Today's
  // missed ones first, then the next one today, else the latest overdue.
  function nextUpTask(n) {
    const open = S.pending(), sod = D.startOfDay(n);
    const missedToday = open.filter(t => due(t) < n && due(t) >= sod);
    if (missedToday.length) return missedToday[0];
    const later = S.todayOpen(); if (later.length) return later[0];
    const old = S.overdue(); return old.length ? old[old.length - 1] : null;
  }
  function nextUpHtml(n) {
    const t = nextUpTask(n); if (!t) return '';
    const late = due(t) < n;
    const when = D.sameDay(due(t), n) ? (late ? 'كانت ' : '') + 'الساعة ' + F.time(due(t)) : Format.arabicDateTime(due(t));
    return `<div class="next-card ${late ? 'late' : ''}"><div class="next-k">${late ? 'متأخرة' : 'المهمة الجاية'}</div>
      <button class="next-title" data-act="edit" data-id="${t.id}">${esc(t.title)}</button>
      <div class="next-when">${icon('clock')} ${esc(when)}</div>
      <div class="next-acts"><button class="next-done" data-act="nextDone" data-id="${t.id}">${icon('check')} تم</button>
        <button class="next-later" data-act="nextLater" data-id="${t.id}">${icon('clock')} أجّل</button></div></div>`;
  }
  function top3Html(n) {
    const ids = db.settings.top3 ? db.settings.top3.ids : [];
    const items = ids.map(id => S.get(id)).filter(Boolean);
    if (!items.length) {
      const any = S.overdue().length + S.todayOpen().length;
      return any >= 4 ? `<div class="top3-hint">${icon('star')} نجّم أي مهمة من قائمة اليوم لتختار <b>أهم 3</b> لليوم.</div>` : '';
    }
    return secHead('أهم 3 اليوم', items.filter(t => t.completed).length + '/' + items.length)
      + items.map(t => taskRow(t, { star: true })).join('');
  }
  function searchResultsHtml() {
    const q = ui.homeSearch.trim(); if (!q) return '';
    const notes = (db.notes || []).map(x => ({ id: x.id, title: noteTitle(x), locked: !!x.locked,
      text: x.locked ? '' : (x.html || '').replace(/<[^>]+>/g, ' '), updatedAt: x.updatedAt, raw: x }));
    const f = window.EGOCore.QSearch.parse(q, now());
    let r, understood = '';
    if (f.active) {
      r = { tasks: window.EGOCore.QSearch.filter(db.tasks, f, now()), notes: f.text && !f.status ? window.EGOCore.Home.search([], notes, f.text).notes : [] };
      const lab = x => CATEGORIES.some(c => c[0] === x) ? label(CATEGORIES, x) : x;
      understood = `<div class="understood">${icon('search')}<span>فهمت:</span>${f.labels.map(x => `<span class="chip on">${esc(lab(x))}</span>`).join('')}${f.text ? `<span class="chip">«${esc(f.text)}»</span>` : ''}</div>`;
    } else r = window.EGOCore.Home.search(db.tasks, notes, q);
    if (!r.tasks.length && !r.notes.length)
      return `<div class="search-results">${understood}${empty('list', 'لا نتائج', 'لا مهمة ولا ملاحظة تطابق «' + esc(q) + '».')}</div>`;
    let html = '<div class="search-results">' + understood;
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
  // One unified add button (2.7): identical shape/position/style on Home,
  // Tasks and Notes. Pressing it opens a FULL PAGE, never a floating sheet.
  function addButton(kind) {
    const note = kind === 'note';
    if (layout() === 'phone') return '';
    return `<button class="add-page-btn" data-act="${note ? 'noteNew' : 'addTask'}">${icon('plus')}<span>${note ? 'ملاحظة جديدة' : 'مهمة جديدة'}</span></button>`;
  }
  function viewHome() {
    const n = now(), h = n.getHours();
    const greet = window.EGOCore.Greeting.title(n, db.settings.userName);
    const over = S.overdue();
    const dayEntries = S.itemsOn(n);
    const openToday = dayEntries.filter(x => !x.t.completed).length;
    const pinnedNotes = (db.notes || []).filter(x => x.pinned)
      .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt)).slice(0, 8);
    let html = `<div class="view">
      <div class="home-head"><div><div class="date">${F.dayMonth(n)}</div><h1>${esc(greet)}</h1>${personalLineHtml(n)}${statusLineHtml(n)}</div>
      <button class="circle-btn" data-act="homeSearchToggle" aria-label="بحث في المهام والملاحظات" aria-expanded="${ui.homeSearchOpen}">${icon('search')}</button></div>
      ${!isStandalone() && layout() === 'phone' ? `<div class="install">${icon('share')}<div>لتثبيت التطبيق على الآيفون: اضغط زر <b>المشاركة</b> في Safari ثم <b>«إضافة إلى الشاشة الرئيسية»</b>.</div></div>` : ''}
      ${ui.homeSearchOpen ? `<div class="home-search"><span class="lead">${icon('search')}</span><input id="homeSearch" type="search" placeholder="ابحث في المهام والملاحظات" value="${esc(ui.homeSearch)}" autocomplete="off" enterkeyhint="search">
        <button type="button" class="mic-btn" data-act="dictate" data-for="homeSearch" aria-label="إملاء صوتي للبحث">${icon('mic')}</button></div>
      ${ui.homeSearch ? '' : tipHtml('search')}<div id="homeSearchResults">${searchResultsHtml()}</div>` : ''}
      ${addButton('task')}`;
    if (window.EGOCore.Backup.needsReminder(db.settings.lastBackupAt, db.settings.backupRemindDismissedAt, n, db.tasks.length + (db.notes || []).length > 0))
      html += `<div class="overdue-banner backup-banner">${icon('lock')}<div><b>نسخة احتياطية؟</b><span>بياناتك على الجهاز فقط — احفظ نسخة مشفرة بضغطة.</span></div>
        <button class="add-btn" data-act="exportEnc">حفظ نسخة</button><button class="text-btn" data-act="backupLater">لاحقاً</button></div>`;
    if (isDesk()) return html + homeDashboard(n, over, dayEntries, openToday, pinnedNotes) + '</div>';
    if (!ui.homeSearchOpen) html += nextUpHtml(n);
    if (!ui.homeSearchOpen && db.tasks.some(t => !t.completed)) html += tipHtml(layout() === 'phone' ? 'lp' : 'ctx');
    html += reviewBanner(n);
    if (!ui.homeSearchOpen) html += EXT.homeExtra.map(f => f()).join('');
    html += top3Html(n);
    if (over.length) html += `<div class="overdue-banner">${icon('alert')}<div><b>${over.length} ${over.length === 1 ? 'مهمة متأخرة' : 'مهام متأخرة'}</b><span>رحّلها كلها بضغطة واحدة</span></div>
      <div class="ob-btns"><button class="add-btn" data-act="rescheduleOverdue">لليوم</button><button class="add-btn soft" data-act="rescheduleOverdue" data-v="1">لبكرة</button></div></div>`;
    html += secHead('خط يومك', openToday)
      + (dayEntries.length ? timelineHtml(n)
        : empty('sun', 'يومك صفحة بيضاء', 'اضغط زر + تحت واكتبها أو املِها بصوتك.'));
    if (pinnedNotes.length) html += secHead('ملاحظاتك المثبتة', null) + `<div class="notes-strip">${pinnedNotes.map(x =>
      `<button class="note-chip" data-act="noteOpen" data-id="${x.id}"><b>📌 ${esc(noteTitle(x))}</b><span>${F.short(new Date(x.updatedAt))}</span></button>`).join('')}</div>`;
    return html + '</div>';
  }

  // ---------- Weekly review (5.0) ----------
  function reviewBanner(n) {
    if (!window.EGOCore.Review.due(n, db.settings)) return '';
    const r = window.EGOCore.Review.pick(db.tasks, db.events, n), need = r.postponed.length + r.overdue.length;
    return `<div class="overdue-banner review-banner">${icon('list')}<div><b>مراجعة الأسبوع جاهزة</b><span>أنجزت ${r.done} مهمة${need ? ' · ' + need + (need === 1 ? ' مهمة محتاجة قرار' : ' مهام محتاجة قرار') : ''}</span></div>
      <button class="add-btn" data-act="reviewOpen">ابدأ</button><button class="text-btn" data-act="reviewLater">لاحقاً</button></div>`;
  }
  function sheetReview() {
    const n = now(), R = window.EGOCore.Review, r = R.pick(db.tasks, db.events, n);
    const row = (t, why) => `<div class="rv-item" data-rv="${t.id}"><div class="rv-top"><b>${esc(t.title)}</b><small>${why} · ${esc(Format.arabicDateTime(due(t)))}</small></div>
      <div class="rv-acts"><button data-act="rvDone" data-id="${t.id}">${icon('check')} تم</button><button data-act="rvNextWeek" data-id="${t.id}">${icon('calendar')} الأسبوع الجاي</button>
        <button data-act="rvSplit" data-id="${t.id}">${icon('list')} تقسيم</button><button class="danger" data-act="rvDelete" data-id="${t.id}">${icon('trash')} حذف</button></div>
      ${ui.rvSplit === t.id ? `<div class="rv-split"><textarea id="rvSplitText" placeholder="اكتب الخطوات، كل خطوة في سطر لوحدها"></textarea><button class="btn-main" data-act="rvSplitGo" data-id="${t.id}">قسّمها</button></div>` : ''}</div>`;
    const empty = !r.postponed.length && !r.overdue.length;
    return `<div class="sheet-bar"><button data-act="close">إغلاق</button><h3>مراجعة الأسبوع</h3><span style="min-width:56px"></span></div><div class="sheet-body">
      <p class="subtle small" style="margin:0 2px 12px">${F.short(r.start)} – ${F.short(r.end)}</p>
      <div class="tiles rv-tiles"><div class="card tile" style="--tc:var(--primary)"><div class="ic">${icon('check')}</div><b>${r.done}</b><span>أنجزتها الأسبوع ده</span></div>
        <div class="card tile" style="--tc:var(--amber)"><div class="ic">${icon('clock')}</div><b>${r.postponed.length}</b><span>اتأجلت مرتين أو أكتر</span></div>
        <div class="card tile" style="--tc:var(--coral)"><div class="ic">${icon('alert')}</div><b>${r.overdue.length}</b><span>متأخرة</span></div></div>
      ${r.postponed.length ? secHead('اتأجلت كتير', r.postponed.length) + r.postponed.map(t => row(t, 'اتأجلت ' + (t.postponeCount || 0) + ' مرات')).join('') : ''}
      ${r.overdue.length ? secHead('متأخرة', r.overdue.length, 'red') + r.overdue.map(t => row(t, 'متأخرة')).join('') : ''}
      ${empty ? empty_('done', 'أسبوعك نضيف', 'مفيش مهام متأخرة ولا متأجلة كتير. أحسنت!') : ''}
      <button class="btn-main wide" style="margin-top:20px" data-act="reviewFinish">خلصت المراجعة</button>
      <p class="group-foot" style="text-align:center">«الأسبوع الجاي» ينقلها لأول يوم في الأسبوع الجاي بنفس الوقت، و«تقسيم» يحوّلها لخطوات صغيرة كل واحدة في يوم.</p></div>`;
  }
  const empty_ = (a, b, c) => empty(a, b, c);
  function reviewAct(act, id) {
    const t = S.get(id); if (!t) return;
    if (act === 'rvDone') { S.toggleUndo(t); }
    else if (act === 'rvDelete') { S.remove(t); }
    else if (act === 'rvNextWeek') {
      const from = t.due, count = t.postponeCount || 0, d = due(t);
      t.due = D.atTime(D.addDays(D.startOfWeek(now()), 7), d.getHours(), d.getMinutes()).toISOString(); t.postponeCount = 0; t.updatedAt = now().toISOString(); persist();
      undoBar('«' + t.title + '» للأسبوع الجاي', () => { t.due = from; t.postponeCount = count; persist(); });
    } else if (act === 'rvSplit') { ui.rvSplit = ui.rvSplit === id ? null : id; render(); document.getElementById('rvSplitText')?.focus(); }
    else if (act === 'rvSplitGo') {
      const steps = (document.getElementById('rvSplitText')?.value || '').split('\n').map(x => x.trim()).filter(Boolean).slice(0, 20);
      if (steps.length < 2) { toast('اكتب خطوتين على الأقل، كل خطوة في سطر.'); return; }
      const dates = window.EGOCore.Review.splitDates(due(t), steps.length, now()), idx = db.tasks.indexOf(t), events = db.events.filter(e => e.taskId === t.id);
      db.tasks = db.tasks.filter(x => x !== t);
      const added = steps.map((title, i) => S.add({ title, due: dates[i], priority: t.priority, category: t.category, offsets: t.offsets, noteId: t.noteId }));
      ui.rvSplit = null; persist();
      undoBar('اتقسمت «' + t.title + '» لـ ' + added.length + ' خطوات', () => {
        const ids = new Set(added.map(x => x.id)); db.tasks = db.tasks.filter(x => !ids.has(x.id)); db.tasks.splice(Math.min(idx, db.tasks.length), 0, t); db.events.push(...events.filter(e => !db.events.includes(e))); persist();
      });
    }
  }

  // Desktop home: day plan on the main column, overview on the side.
  function homeDashboard(n, over, dayEntries, openToday, pinnedNotes) {
    const st = S.stats('day'), wk = S.stats('week');
    const end = D.addDays(D.startOfDay(n), 1);
    const upcoming = S.pending().filter(t => due(t) >= end).slice(0, 6);
    let main = nextUpHtml(n) + (db.tasks.some(t => !t.completed) ? tipHtml('ctx') : '') + reviewBanner(n) + EXT.homeExtra.map(f => f()).join('') + top3Html(n);
    if (over.length) main += `<div class="overdue-banner">${icon('alert')}<div><b>${over.length} ${over.length === 1 ? 'مهمة متأخرة' : 'مهام متأخرة'}</b><span>رحّلها كلها بضغطة واحدة</span></div>
      <div class="ob-btns"><button class="add-btn" data-act="rescheduleOverdue">لليوم</button><button class="add-btn soft" data-act="rescheduleOverdue" data-v="1">لبكرة</button></div></div>`;
    main += secHead('خط يومك', openToday) + (dayEntries.length ? timelineHtml(n) : empty('sun', 'يومك صفحة بيضاء', 'اضغط N أو «مهمة جديدة» واكتبها أو املِها بصوتك.'));
    let side = `<div class="card dash-stats">${ring(st.rate, 84, 9, 'var(--primary)', 'var(--primary-soft)')}
      <div><b>إنجاز اليوم</b><div class="subtle small">${st.completed} من ${st.total} · الأسبوع ${F.pct(wk.rate)}</div>${streak() > 1 ? `<div class="subtle small">${streak()} أيام متتالية من الإنجاز</div>` : ''}</div></div>`;
    side += secHead('القادمة', upcoming.length || null) + (upcoming.length ? upcoming.map(t => taskRow(t)).join('') : `<p class="subtle small">لا مهام قادمة.</p>`);
    if (pinnedNotes.length) side += secHead('ملاحظاتك المثبتة', null) + pinnedNotes.map(x =>
      `<button class="search-note" data-act="noteOpen" data-id="${x.id}">${icon('book')}<span><b>${esc(noteTitle(x))}</b><small>${F.short(new Date(x.updatedAt))}</small></span></button>`).join('');
    return `<div class="dash"><div class="dash-main">${main}</div><div class="dash-side">${side}</div></div>`;
  }

  function viewTasks() {
    const g = window.EGOCore.Tasks.group(db.tasks, now());
    const groups = [['overdue', 'متأخرة', 'red'], ['today', 'اليوم', ''], ['upcoming', 'قادمة', '']];
    let html = `<div class="view"><div class="home-head"><div><div class="large-title" style="padding:0">المهام</div>
      <div class="slogan">${g.overdue.length + g.today.length ? (g.overdue.length + g.today.length) + ' تنتظرك اليوم' + (g.overdue.length ? ' · ' + g.overdue.length + ' متأخرة' : '') : 'يومك خفيف، لا مهام اليوم'}</div></div>
      <button class="circle-btn" data-act="goCalendar" aria-label="التقويم">${icon('calendar')}</button></div>
      ${addButton('task')}${isDesk() && EXT.tasksTop ? EXT.tasksTop() : ''}`;
    let shown = 0;
    for (const [key, title, cls] of groups) {
      const items = g[key]; if (!items.length) continue; shown += items.length;
      // 5.10: long groups draw the first batch; «عرض المزيد» draws the next.
      const lim = (ui.taskLimit && ui.taskLimit[key]) || 40;
      html += secHead(title, items.length, cls) + items.slice(0, lim).map(t => taskRow(t)).join('');
      if (items.length > lim) html += `<button class="link-btn more-tasks" data-act="moreTasks" data-v="${key}">عرض ${Math.min(60, items.length - lim)} كمان · باقي ${items.length - lim}</button>`;
    }
    if (!shown) html += empty('list', 'لا مهام', layout() === 'phone' ? 'اضغط زر + تحت واكتبها أو املِها بصوتك.' : 'اضغط «مهمة جديدة» واكتبها أو املِها بصوتك.');
    if ((db.templates || []).length) {
      html += `<details class="templates-fold"><summary>قوالب جاهزة (${db.templates.length})</summary><div class="group">` +
        db.templates.map(tpl => `<div class="item"><span>${esc(tpl.name)}<small class="tpl-meta"> · ${F.time(D.atTime(now(), tpl.hour, tpl.minute))}${tpl.subtasks && tpl.subtasks.length ? ' · ' + tpl.subtasks.length + ' فرعية' : ''}</small></span>
          <button class="chip" data-act="tplAdd" data-id="${tpl.id}" data-d="0">اليوم</button>
          <button class="chip" data-act="tplAdd" data-id="${tpl.id}" data-d="1">بكرة</button>
          <button class="text-btn sub-del" data-act="tplDel" data-id="${tpl.id}" aria-label="حذف قالب ${esc(tpl.name)}">${icon('trash')}</button></div>`).join('') +
        `</div></details>`;
    }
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
    if (isDesk() && EXT.calendarDesk) return EXT.calendarDesk(wds);
    if (isDesk()) {
      let big = '';
      for (let i = 0; i < first.getDay(); i++) big += '<div class="bday empty-day"></div>';
      for (let d = 1; d <= count; d++) {
        const day = new Date(m.getFullYear(), m.getMonth(), d), its = S.itemsOn(day);
        const cls = ['bday', D.sameDay(day, n) ? 'today' : '', D.sameDay(day, ui.calSel) ? 'sel' : ''].join(' ');
        big += `<button class="${cls}" data-act="pick" data-day="${day.getTime()}" aria-label="${F.fullDate(day)}"><span class="bnum">${d}</span>${its.slice(0, 3).map(x =>
          `<span class="bev p-${x.t.priority} ${x.t.completed ? 'done' : ''}">${esc(x.t.title)}</span>`).join('')}${its.length > 3 ? `<span class="bmore">+${its.length - 3}</span>` : ''}</button>`;
      }
      return `<div class="view cal-view-desk"><div class="cal-head"><div class="large-title" style="margin:0">التقويم</div><span class="spacer"></span>
        <button class="circle-btn" data-act="calPrev" aria-label="الشهر السابق">${icon('prev')}</button><h2>${F.monthYear(m)}</h2><button class="circle-btn" data-act="calNext" aria-label="الشهر التالي">${icon('next')}</button>
        <button class="text-btn" data-act="calToday">اليوم</button></div>
        <div class="cal-desk"><div class="card big-cal"><div class="grid7">${wds.map(x => `<div class="wd">${x}</div>`).join('')}${big}</div></div>
        <div class="cal-day">${secHead(isToday ? 'مهام اليوم' : F.dayMonth(ui.calSel), items.length)}
          <button class="add-page-btn" data-act="quickAddDay">${icon('plus')}<span>مهمة في هذا اليوم</span></button>
          ${items.length ? items.map(x => taskRow(x.t, { date: x.date, proj: x.proj, timeOnly: true })).join('') : empty('cal', 'يوم بلا مهام', 'أضف مهمة في ' + F.dayMonth(ui.calSel) + '.')}
          ${EXT.calendarExtra ? EXT.calendarExtra(ui.calSel) : ''}</div></div></div>`;
    }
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
        <div class="card tile" style="--tc:var(--primary)"><div class="ic">${icon('list')}</div><b>${st.total}</b><span>إجمالي مهام الفترة</span></div></div>
      ${ui.period !== 'day' ? `<div class="card" style="margin-top:12px"><b>الإنجاز اليومي</b><div class="bars">${days.map((d, i) => `<div class="b"><i class="${counts[i] === max && max > 0 ? 'top' : ''}" style="height:${Math.round(counts[i] / max * 100)}%;animation-delay:${i * 30}ms"></i><small>${ui.period === 'week' ? F.wdShort(d) : (i % 5 === 0 ? d.getDate() : '')}</small></div>`).join('')}</div></div>` : ''}
      <div class="card" style="margin-top:12px"><b>الإنجاز حسب التصنيف</b>${catRows.length ? catRows.map(c => `<div class="hbar"><span class="name">${c[1]}</span><span class="track"><i style="width:${Math.max(6, cats[c[0]] / cmax * 100)}%"></i></span><b>${cats[c[0]]}</b></div>`).join('') : '<p class="subtle small">لم تُنجز مهام في هذه الفترة بعد.</p>'}</div>
      <div class="card" style="margin-top:12px"><b>نظرة عامة</b>
        <div class="kv"><span>كل المهام المسجلة</span><b>${db.tasks.length}</b></div><div class="kv"><span>المهام المفتوحة</span><b>${S.pending().length}</b></div>
        <div class="kv"><span>المتأخرة حالياً</span><b>${S.overdue().length}</b></div><div class="kv"><span>مرات الإنجاز المسجلة</span><b>${db.events.length}</b></div>
        <div class="kv"><span>نسبة الإنجاز الإجمالية</span><b>${F.pct(total ? db.events.length / total : 0)}</b></div></div>
      ${layout() !== 'phone' && EXT.reportsExtra ? EXT.reportsExtra() : ''}</div>`;
  }

  function viewSettings() {
    const s = db.settings, perm = 'Notification' in window ? Notification.permission : 'unsupported';
    const permText = { granted: 'مفعّلة', denied: 'مرفوضة', default: 'لم يُطلب الإذن', unsupported: isStandalone() ? 'غير مدعومة' : 'متاحة بعد التثبيت على الشاشة الرئيسية' }[perm];
    const base = location.origin + location.pathname;
    const linkRow = (action, label) => `<div class="item"><span>${label}</span><button class="text-btn" data-act="copyLink" data-v="${base}?action=${action}">نسخ الرابط</button></div>`;
    return `<div class="view"><div class="large-title">الإعدادات</div>
      ${EXT.settingsExtra ? EXT.settingsExtra() : ''}
      <div class="group-title">المظهر</div><div class="seg">${[['system', 'حسب النظام'], ['light', 'فاتح'], ['dark', 'داكن']].map(a => `<button class="${s.appearance === a[0] ? 'on' : ''}" data-act="theme" data-v="${a[0]}">${a[1]}</button>`).join('')}</div>
      <div class="group-title">اسمك</div><div class="group"><div class="item"><input type="text" data-set="userName" value="${esc(s.userName || '')}" placeholder="عشان الترحيب يبقى باسمك" maxlength="30" autocomplete="given-name"></div></div>
      <div class="group-title">حجم الخط</div><div class="seg">${[['m', 'عادي'], ['l', 'كبير'], ['xl', 'أكبر']].map(a => `<button class="${(s.textSize || 'm') === a[0] ? 'on' : ''}" data-act="textSize" data-v="${a[0]}">${a[1]}</button>`).join('')}</div>
      <div class="group" style="margin-top:12px"><button class="item btn" data-act="taskTrash">${icon('trash')} المهام المحذوفة <span class="val">${(db.taskTrash || []).length}</span></button>
        <button class="item btn" data-act="tipsReset">${icon('star')} اعرض التلميحات من الأول</button></div>
      <div class="group-title">ألوان التطبيق</div>
      <div class="theme-grid">${window.EGOCore.Themes.list.map(t => `
        <button class="theme-card ${s.colorTheme === t.id ? 'on' : ''}" data-act="palette" data-v="${t.id}" aria-pressed="${s.colorTheme === t.id}">
          <span class="theme-prev" style="background:${t.bg}">
            <span class="theme-row" style="background:${t.card}"><i style="border-color:${t.primary}"></i><b></b></span>
            <span class="theme-row" style="background:${t.card}"><i style="border-color:${t.primary}"></i><b class="short"></b></span>
            <span class="theme-btn" style="background:${t.primary}"></span>
          </span>
          <span class="theme-name">${t.name}${s.colorTheme === t.id ? ' <span class="theme-check">✓</span>' : ''}</span>
        </button>`).join('')}</div>
      <div class="group-foot">اختر اللون اللي يعجبك، هيتطبق على التطبيق كله على طول في الفاتح والداكن، واختيارك محفوظ ويدخل في النسخة الاحتياطية.</div>
      <div class="group-title">التنبيهات</div><div class="group">
        <div class="item"><span>حالة الإشعارات</span><span class="val">${permText}</span></div>
        ${perm === 'default' ? `<button class="item btn" data-act="askNotif">${icon('bell')} السماح بالإشعارات</button>` : ''}
        <label class="item"><span>تذكيرات المهام</span><span class="switch"><input type="checkbox" data-set="remindersEnabled" ${s.remindersEnabled ? 'checked' : ''}><span></span></span></label>
        <label class="item"><span>تذكير بالمهام الفائتة</span><span class="switch"><input type="checkbox" data-set="overdueReminders" ${s.overdueReminders ? 'checked' : ''}><span></span></span></label>
        <div class="item"><span>إضافة تلقائية بعد الإملاء</span><select data-set="autoAddMode">${[...window.EGOCore.AutoAdd.CHOICES.map(k => [String(k), 'بعد ' + k + (k <= 10 ? ' ثواني' : ' ثانية')]), ['0', 'بدون (أضغط حفظ بنفسي)']].map(([v, l]) =>
          `<option value="${v}" ${String(window.EGOCore.AutoAdd.delayMs(s) / 1000) === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        <label class="item"><span>ملخص الصبح وآخر اليوم</span><span class="switch"><input type="checkbox" data-set="summaryEnabled" ${s.summaryEnabled ? 'checked' : ''}><span></span></span></label>
        ${s.summaryEnabled ? `<div class="item"><span>ملخص الصبح</span><input type="time" data-set="morningTime" value="${s.morningTime || '08:00'}"></div>
        <div class="item"><span>ملخص آخر اليوم</span><input type="time" data-set="eveningTime" value="${s.eveningTime || '21:00'}"></div>` : ''}
        <div class="item"><span>رتّب يومك الصبح (المتأخر من امبارح)</span><label class="switch"><input type="checkbox" data-set="morningPlan" ${s.morningPlan !== false ? 'checked' : ''}><span></span></label></div>
        <div class="item"><span>لما أفتح التطبيق</span><select data-set="startScreen">${[['home', 'الرئيسية'], ['voice', 'مهمة جديدة بالصوت']].map(([v, l]) => `<option value="${v}" ${(s.startScreen || 'home') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        <div class="item"><span>التذكير الافتراضي</span><select data-set="defaultReminder">${[[-1, 'بدون تذكير'], ...ALLOWED_OFFSETS.map(o => [o, reminderLabel(o)])].map(o => `<option value="${o[0]}" ${+s.defaultReminder === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select></div>
        ${pushSection()}</div>
      <div class="group-foot">املِ المهمة كاملة بكلمات مفتاحية: «جرد مصنع بلجرشي 27/12 الساعة 10 الصبح مهمة صعبة تتكرر كل شهر ذكرني قبلها بيوم» — وبعد ما تسكت المدة اللي اخترتها هتتضاف لوحدها (تقدر تلغي من الشريحة، وفيه تراجع بعد الإضافة). وتقدر تأمر على مهمة موجودة: «أجّل اجتماع العملاء لبكرة»، «خلصت جرد المخزن»، «امسح مهمة الكهرباء» — بتظهر معاينة وتضغط «نفّذ» بنفسك.</div>
      <div class="group-foot">«لما أفتح التطبيق ← مهمة جديدة بالصوت» بيفتح صفحة المهمة وزرار الميكروفون جاهز. على الآيفون لازم لمسة واحدة على الميكروفون (Safari مش بيسمح بتشغيله لوحده)، ومفيش اختصارات على أيقونة التطبيق؛ على أندرويد والكمبيوتر اضغط مطوّلاً (أو كليك يمين) على الأيقونة واختار «مهمة بالصوت».</div>
      <div class="group-foot">الكلمات: عاجلة/صعبة/بسيطة/مش مستعجلة، كل يوم/كل أسبوع/كل شهر/مرة واحدة، ذكرني قبلها بساعة/بيوم/بدون تذكير، تصنيف شغل/صحة/مالية، أهم مهمة.</div>
      <div class="group-foot">المهمة اللي يعدي وقتها وما تتعملش: يوصلك تذكير بعد ساعة، ولو لسه ما اتعملتش يوصلك كل يوم في نفس معادها «لم يتم إنجاز هذه المهمة» لحد ما تنجزها أو تأجلها أو تحذفها.</div>
      ${calSection()}
      <div class="group-title">المراجعة الأسبوعية</div><div class="group">
        <label class="item"><span>تذكير بمراجعة الأسبوع</span><span class="switch"><input type="checkbox" data-set="weeklyReview" ${s.weeklyReview !== false ? 'checked' : ''}><span></span></span></label>
        ${s.weeklyReview !== false ? `<div class="item"><span>اليوم</span><select data-set="reviewDay">${[0, 1, 2, 3, 4, 5, 6].map(k => `<option value="${k}" ${+s.reviewDay === k ? 'selected' : ''}>${F.wdShort(new Date(2026, 10, 1 + k))}</option>`).join('')}</select></div>
        <div class="item"><span>الوقت</span><input type="time" data-set="reviewTime" value="${s.reviewTime || '16:00'}"></div>` : ''}
        <button class="item btn" data-act="reviewOpen">${icon('list')} ابدأ المراجعة دلوقتي</button></div>
      <div class="group-foot">مرة في الأسبوع: إيه اللي اتعمل، وإيه اللي اتأجل كتير أو اتأخر، وتقرر فيه بضغطة: تم، الأسبوع الجاي، تقسيم، أو حذف.</div>
      <div class="group-title">النسخة الاحتياطية</div><div class="group">
        <button class="item btn" data-act="exportEnc">${icon('lock')} نسخة احتياطية مشفرة بكلمة سر</button>
        <button class="item btn" data-act="export">${icon('share')} نسخة احتياطية عادية</button>
        <button class="item btn" data-act="import">${icon('drive')} استعادة من نسخة احتياطية</button>
        <div class="item"><span>آخر نسخة</span><span class="val">${s.lastBackupAt ? F.dateTime(new Date(s.lastBackupAt)) : 'لا توجد بعد'}</span></div></div>
      <div class="group-foot">بياناتك على هذا الجهاز فقط، والصور المرفقة محفوظة على الجهاز وتدخل في النسخة الاحتياطية. النسخة المشفرة محمية بكلمة سر تختارها ولا تُحفظ عندنا؛ لو نسيتها لا يمكن فتح النسخة.</div>
      <div class="group-title">Siri والاختصارات</div><div class="group">
        ${linkRow('add-task', 'إضافة مهمة')}${linkRow('add-note', 'ملاحظة جديدة')}${linkRow('today', 'مهام اليوم')}</div>
      <div class="group-foot">في تطبيق «الاختصارات» على الآيفون: اختصار جديد ← «فتح URL» ← الصق الرابط، وسمّه مثلاً «ضيف مهمة». بعدها قول: «يا Siri، ضيف مهمة» فيفتح التطبيق جاهزاً للكتابة أو الإملاء. تطبيق المتصفح لا يستطيع تسجيل أوامر Siri أصلية، فهذا هو الطريق المدعوم.</div>
      <div class="group-title">حول التطبيق</div><div class="group"><div class="item about"><img src="icons/ego-180-v2.png" alt=""><div><b>EGO FOCUS</b><div class="subtle">إيجو فوكس</div><div class="slogan">ركّز على ما يهمك.</div></div></div>
        <div class="item"><span>الإصدار</span><span class="val">${WEB_VERSION} (ويب)</span></div>
        <div class="item"><span>الإملاء الصوتي</span><span class="val">${dictationModeLabel()}</span></div></div>
      <details class="advanced"><summary>متقدم</summary>
      <div class="group-foot">ملخص الصبح يعرض عدد مهام اليوم وأهمها، وملخص آخر اليوم يعرض ما أنجزته وما تبقى لترحّله لبكرة بضغطة من الرئيسية. يُجدول 30 يوماً للأمام ويتحدث محتواه كل ما تفتح التطبيق. ${s.pushEnabled ? 'إشعارات التطبيق المغلق ترسلها خدمة Apple عبر خادم EGO FOCUS، ويُحفظ على الخادم موعد كل تذكير' + (s.pushShowTitles ? ' ونصّه.' : ' فقط، بدون أسماء المهام.') : ''}</div>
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
      <button class="item btn" data-act="pushTestDelayed">${icon('bell')} تنبيه تجريبي بعد 20 ثانية (اقفل التطبيق)</button>
      <button class="item btn" data-act="pushTestLater">${icon('clock')} تجربة تذكير مجدول (بعد دقيقة)</button>
      <button class="item btn red" data-act="pushOff">إيقاف الإشعارات والتطبيق مغلق</button>`;
  }

  const micBtn = (forId, label) => `<button type="button" class="mic-mini" data-act="dictate" data-for="${forId}" aria-label="${label}">${icon('mic')}</button>`;
  // Task title is a wrapping, auto-growing textarea (3.3): the whole title
  // is always visible across the full page width — never a single-line
  // column he has to scroll sideways to read.
  function autosizeTitle(el) { if (!el) return; el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; }

  // ---------- Task full page (2.8, drastically simple) ----------
  // Only: header, big autofocused title with mic, one due-chip row, and a
  // quiet collapsed «تفاصيل اختيارية» row. Everything else (priority,
  // category, repeat, reminder, description, notes, top-3, complete,
  // delete) lives inside the collapsed details. Defaults do the work:
  // today at a sensible time, reminder on silently.
  function taskPage() {
    const t = ui.editId ? S.get(ui.editId) : null, d = ui.editDraft;
    if (!d) return '';
    const er = effRec(d), erx = Recurrence.of(er);
    const recNote = er.recurrence === 'none' ? '' : er.recurrence === 'monthly' && !er.recLast && d.due.getDate() > 28
      ? `${Recurrence.label(er.recurrence, erx)} يوم ${d.due.getDate()}؛ وفي الأشهر الأقصر تكون في آخر يوم من الشهر.`
      : Recurrence.label(er.recurrence, erx) + ' في نفس الوقت. عند إنجازها تنتقل للموعد التالي.';
    const maxEvery = { daily: 30, weekly: 8, monthly: 12 }[er.recurrence] || 1;
    const recControls = er.recurrence === 'none' ? '' : `<div class="item rec-every"><span>كل</span><select data-f="recEvery">${Array.from({ length: maxEvery }, (_, i) => i + 1).map(k =>
        `<option value="${k}" ${Recurrence.every(erx) === k ? 'selected' : ''}>${Recurrence.label(er.recurrence, { every: k }).replace(/^كل /, '').replace(/^(يومياً|أسبوعياً|شهرياً)$/, m => ({ 'يومياً': 'يوم', 'أسبوعياً': 'أسبوع', 'شهرياً': 'شهر' })[m])}</option>`).join('')}</select></div>`
      + (er.recurrence === 'weekly' ? `<div class="item chips rec-days">${[0, 1, 2, 3, 4, 5, 6].map(k => { const on = (Recurrence.days(erx) || [effDueOf(d).getDay()]).includes(k);
          return `<button class="chip ${on ? 'on' : ''}" data-act="recDay" data-v="${k}" aria-pressed="${on}">${Recurrence.DAY_NAMES[k]}</button>`; }).join('')}</div>` : '')
      + (er.recurrence === 'monthly' ? `<div class="item chips"><label class="chip chip-pick ${er.recLast ? '' : 'on'}">${er.recLast ? 'اختار يوم' : 'يوم ' + effDueOf(d).getDate()} ▾<select data-f="recDay" aria-label="يوم في الشهر">${er.recLast ? '<option value="" selected>اختار يوم…</option>' : ''}${Array.from({ length: 31 }, (_, i) => i + 1).map(n => `<option value="${n}" ${!er.recLast && effDueOf(d).getDate() === n ? 'selected' : ''}>يوم ${n}</option>`).join('')}</select></label><button class="chip ${er.recLast ? 'on' : ''}" data-act="recLast" data-v="1">آخر يوم في الشهر</button></div>` : '');
    const n = now(), tomorrow = D.addDays(D.startOfDay(n), 1);
    const effDue = d.parsed && !d.manualDue ? d.parsed.date : d.due;
    const which = D.sameDay(effDue, n) ? 0 : D.sameDay(effDue, tomorrow) ? 1 : -1;
    const def = +db.settings.defaultReminder;
    const sum = [];
    if (d.priority !== 'normal') sum.push(label(PRIORITIES, d.priority));
    if (d.category !== 'work') sum.push(label(CATEGORIES, d.category));
    { const er = effRec(d); if (er.recurrence !== 'none') sum.push(Recurrence.label(er.recurrence, Recurrence.of(er))); }
    if (!d.remOn) sum.push('بدون تذكير');
    else if (!(d.offsets.length === 1 && d.offsets[0] === def)) sum.push('تذكير مخصص');
    if (d.details.trim() || d.notes.trim()) sum.push('وصف وملاحظات');
    const subCount = (d.parsedSubtasks ? d.parsedSubtasks.length : (d.subtasks || []).length);
    if (subCount) sum.push(subCount + ' فرعية');
    if (d.photoId || d.pendingPhoto) sum.push('صورة');
    // attachments show as cards above the details (5.6.3)
    const open = !!ui.taskDetailsOpen;
    return `<div class="page task-page" role="dialog" aria-label="${t ? 'تعديل المهمة' : 'مهمة جديدة'}">
      <div class="page-bar"><button class="text-btn back" data-act="taskBack">${icon('prev')} إلغاء</button>
        <h3 class="page-title">${t ? 'تعديل المهمة' : 'مهمة جديدة'}</h3>
        <button class="page-save" data-act="saveTask" id="saveBtn" ${d.title.trim() ? '' : 'disabled'}>${t ? 'حفظ' : 'إضافة'}</button></div>
      <div class="page-body">
      <div class="task-title-wrap"><textarea class="np-title task-title-input" id="editTitle" data-f="title" rows="1" placeholder="ماذا تريد أن تنجز؟" autocomplete="off" enterkeyhint="done">${esc(d.title)}</textarea>
      <div class="task-title-mic">${micBtn('editTitle', 'إملاء عنوان المهمة')}</div>
      ${!t && !d.title && (db.templates || []).length ? `<div class="tpl-chips"><span>${icon('copy')} قوالب:</span>${db.templates.slice(0, 8).map(x => `<button type="button" class="chip" data-act="tplUse" data-id="${x.id}">${esc(x.name)}</button>`).join('')}</div>` : ''}
      ${!t && !d.title ? tipHtml('voice') : ''}
      ${ui.page.voice && !t && !d.title ? `<button type="button" class="voice-start" data-act="voiceStart">${icon('mic')}<b>اضغط واتكلم</b><small>قول المهمة بموعدها، أو أمر زي «أجّل … لبكرة»</small></button>` : ''}
      <div id="taskHint">${hintHtml(d, effDue)}</div><div id="autoAddChip"></div></div>
      <div class="task-due-row" id="taskDueRow">${[[0, 'اليوم'], [1, 'غداً']].map(o => `<button class="chip ${which === o[0] ? 'on' : ''}" data-act="quickDate" data-d="${o[0]}">${o[1]}</button>`).join('')}
        ${smartDates(effDue)}
        <label class="chip task-due-chip ${which === -1 ? 'on' : ''}" id="taskDueChip">${icon('calendar')}<span id="taskDueLabel">${which === -1 ? Format.arabicDateTime(effDue) : 'موعد… · ' + F.time(effDue)}</span><input type="datetime-local" id="taskDueInput" data-f="due" value="${toLocalInput(effDue)}" aria-label="التاريخ والوقت"></label></div>
      ${t && EXT.editorExtra ? EXT.editorExtra(t) : ''}
      <input type="file" id="taskFiles" multiple hidden>
      ${(d.files || []).length ? `<div class="att-head">${icon('clip')} المرفقات <span>${d.files.length}</span></div>` + fileCards(d.files, true) : ''}
      <button class="task-details-toggle" data-act="taskDetails" aria-expanded="${open}"><span>تفاصيل اختيارية${sum.length ? ' · ' + esc(sum.join(' · ')) : ''}</span><span class="task-details-chev ${open ? 'open' : ''}">${icon('next')}</span></button>
      ${open ? `<div class="task-details">
      ${(d.files || []).length ? '' : `<div class="group-title">المرفقات</div><div class="group">
        <button class="item btn" data-act="fileAdd">${icon('clip')} إرفاق ملف (PDF، صورة، أي ملف)</button></div>`}
      <div class="group-title">الأولوية والتصنيف</div><div class="group">
        <div class="item"><div class="seg" style="flex:1">${PRIORITIES.map(p => `<button class="${d.priority === p[0] ? 'on' : ''}" data-act="prio" data-v="${p[0]}">${p[1]}</button>`).join('')}</div></div>
        ${(db.projects || []).some(x => !x.hidden) ? `<div class="item"><span>المشروع</span><select data-f="project"><option value="">بدون</option>${db.projects.filter(x => !x.hidden || x.id === d.projectId).sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || String(a.name).localeCompare(String(b.name), 'ar')).map(x => `<option value="${esc(x.id)}" ${d.projectId === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>` : ''}
        <div class="item"><span>التصنيف</span><select data-f="category">${CATEGORIES.map(c => `<option value="${c[0]}" ${d.category === c[0] ? 'selected' : ''}>${c[1]}</option>`).join('')}</select></div></div>
      <div class="group-title">التكرار</div><div class="group"><div class="item chips">${RECURRENCES.map(r => `<button class="chip ${er.recurrence === r[0] ? 'on' : ''}" data-act="taskRec" data-v="${r[0]}">${r[1]}</button>`).join('')}</div>${recControls}</div>
      ${recNote ? `<div class="group-foot">${recNote}</div>` : ''}
      <div class="group-title">الوصف والملاحظات</div><div class="group">
        <div class="item"><input type="text" id="editDetails" data-f="details" placeholder="الوصف (اختياري)" value="${esc(d.details)}">${micBtn('editDetails', 'إملاء وصف المهمة')}</div>
        <div class="item" style="align-items:flex-start"><textarea id="editNotes" data-f="notes" placeholder="ملاحظات إضافية (اختياري)">${esc(d.notes)}</textarea>${micBtn('editNotes', 'إملاء ملاحظات المهمة')}</div></div>
      <div class="group-title">مهام فرعية</div><div class="group">
        ${(d.parsedSubtasks ? d.parsedSubtasks.map(x => ({ id: '', title: x, done: false })) : d.subtasks).map(x =>
          `<div class="item sub-item"><button class="check sm ${x.done ? 'on' : ''}" data-act="subToggle" data-id="${x.id}" ${x.id ? '' : 'disabled'} aria-label="إنجاز ${esc(x.title)}">${icon('check')}</button><span class="${x.done ? 'sub-done' : ''}">${esc(x.title)}</span>${x.id ? `<button class="text-btn sub-del" data-act="subDel" data-id="${x.id}" aria-label="حذف ${esc(x.title)}">${icon('trash')}</button>` : ''}</div>`).join('')}
        <div class="item"><input type="text" id="subInput" placeholder="مهمة فرعية جديدة…" enterkeyhint="done"><button class="text-btn" data-act="subAdd">إضافة</button></div></div>
      <div class="group-foot">أو املِها في العنوان: «جرد المصنع: أولاً عد البلك، ثانياً مراجعة الفواتير، ثالثاً التقرير».</div>
      <div class="group-title">صورة ومشاركة وقالب</div><div class="group">
        ${(d.photoId || d.pendingPhoto) ? `<div class="item photo-item"><img class="photo-thumb" ${d.pendingPhoto ? `src="${URL.createObjectURL(d.pendingPhoto)}"` : `data-photo="${d.photoId}"`} alt="صورة مرفقة" data-act="taskPhotoView"><span>صورة مرفقة</span><button class="text-btn" data-act="taskPhoto">تغيير</button><button class="text-btn" style="color:var(--coral)" data-act="taskPhotoDel">حذف</button></div>`
          : `<button class="item btn" data-act="taskPhoto">${icon('camera')} إرفاق صورة</button>`}
        <button class="item btn" data-act="taskShare">${icon('share')} مشاركة كنص</button>
        <button class="item btn" data-act="tplSave">${icon('list')} حفظ كقالب</button></div>
      <input type="file" id="taskPhotoFile" accept="image/*" capture="environment" hidden>
      ${t && ((db.settings.top3 && db.settings.top3.ids.includes(t.id)) || (!t.completed && due(t) < D.addDays(D.startOfDay(now()), 1)))
        ? `<div class="group" style="margin-top:22px"><button class="item btn" data-act="top3" data-id="${t.id}">${icon('star')} ${db.settings.top3 && db.settings.top3.ids.includes(t.id) ? 'إزالة من أهم 3 اليوم' : 'إضافة لأهم 3 اليوم'}</button></div>` : ''}
      ${t ? `<div class="group" style="margin-top:22px"><button class="item btn" data-act="sheetToggle">${icon('check')} ${t.completed ? 'إعادة فتح المهمة' : (t.recurrence === 'none' ? 'تم التنفيذ' : 'تم التنفيذ (الانتقال للموعد التالي)')}</button>
        <button class="item btn red" data-act="delete">${icon('trash')} حذف المهمة</button></div>` : ''}
      </div>` : ''}
      </div></div>`;
  }

  // ---------- Sheets (small dialogs only: lists, privacy) ----------
  function sheetAll() {
    const base = ui.filter === 'open' ? S.pending() : ui.filter === 'done' ? S.completed() : [...S.pending(), ...S.completed()];
    const q = ui.search.trim(), items = q ? base.filter(t => [t.title, t.details, t.notes].some(x => (x || '').includes(q))) : base;
    return `<div class="sheet-bar"><button data-act="close">إغلاق</button><h3>كل المهام</h3><span style="min-width:56px"></span></div><div class="sheet-body">
      <input class="search" type="search" placeholder="ابحث في المهام" value="${esc(ui.search)}" data-act-input="search">
      <div class="seg" style="margin-bottom:12px">${[['open', 'قيد التنفيذ'], ['done', 'المكتملة'], ['all', 'الكل']].map(f => `<button class="${ui.filter === f[0] ? 'on' : ''}" data-act="filter" data-v="${f[0]}">${f[1]}</button>`).join('')}</div>
      <div id="allList">${items.length ? items.map(t => taskRow(t)).join('') : empty('list', 'لا توجد مهام', 'جرّب كلمة أخرى أو غيّر التصفية.')}</div></div>`;
  }

  function sheetShortcuts() {
    const rows = [['Ctrl + K', 'شريط الأوامر: بحث في كل حاجة أو أي أمر'], ['N', 'مهمة جديدة (في الملاحظات: ملاحظة جديدة)'], ['/', 'بحث'], ['Esc', 'إغلاق الصفحة أو النافذة أو إلغاء التحديد'],
      ['Ctrl + Enter', 'حفظ المهمة أو إغلاق الملاحظة'], ['1 – 6', 'التنقل بين الأقسام'], ['Ctrl + Click', 'تحديد أكتر من مهمة (Shift للمدى)'], ['Ctrl + A', 'تحديد كل مهام القائمة'],
      ['Ctrl + \\', 'طي القائمة الجانبية أو فتحها'], ['Ctrl + B / I', 'عريض / مائل في الملاحظة'], ['# - [] 1.', 'في أول السطر + مسافة: عنوان، قائمة، قائمة ✓، ترقيم'], ['?', 'عرض الاختصارات']];
    return `<div class="qa"><div class="row"><h3 class="head" style="margin:6px 0 0;font-size:17px">اختصارات لوحة المفاتيح</h3><span class="spacer"></span><button class="text-btn" data-act="close">تم</button></div>
      <div class="group" style="margin-top:12px">${rows.map(r => `<div class="item"><span>${r[1]}</span><kbd class="kbd">${r[0]}</kbd></div>`).join('')}</div>
      <p class="group-foot">اسحب أي مهمة على يوم في التقويم عشان تغيّر معادها. اقف على مهمة يظهرلك تأجيل وحذف، وكليك يمين يفتح قائمة سريعة.</p></div>`;
  }
  // ---------- Task actions & postpone choices (5.5) ----------
  // One list for long-press (phone), swipe-left and right-click.
  function openTaskActs(t, mode) { if (!t) return; ui.actTask = t.id; ui.sheet = mode === 'postpone' ? 'postpone' : 'acts'; render(); }
  const postponeOpts = t => window.EGOCore.Postpone.options(due(t), now());
  function postponeButtons(t) {
    return postponeOpts(t).map(o => `<button class="pp-opt" data-act="ppPick" data-id="${t.id}" data-o="${o.id}"><b>${o.label}</b><small>${esc(Format.arabicDateTime(o.date))}</small></button>`).join('')
      + `<label class="pp-opt pp-day"><b>${icon('calendar')} اختيار يوم</b><small>نفس الساعة ${F.time(due(t))}</small><input type="date" data-pp-day="${t.id}" aria-label="اختيار يوم"></label>`;
  }
  function sheetPostpone() {
    const t = S.get(ui.actTask); if (!t) return '';
    return `<div class="sheet-bar"><button data-act="close">إلغاء</button><h3>تأجيل</h3><span style="min-width:56px"></span></div>
      <div class="sheet-body"><p class="acts-title">${esc(t.title)}</p><div class="pp-grid">${postponeButtons(t)}</div></div>`;
  }
  function sheetTaskActs() {
    const t = S.get(ui.actTask); if (!t) return '';
    const inTop3 = db.settings.top3 && db.settings.top3.ids.includes(t.id);
    return `<div class="sheet-bar"><button data-act="close">إغلاق</button><h3>المهمة</h3><span style="min-width:56px"></span></div>
      <div class="sheet-body"><p class="acts-title">${esc(t.title)}<small>${esc(Format.arabicDateTime(due(t)))}</small></p>
      <div class="acts-row">
        <button class="act-big" data-act="actDo" data-a="toggle">${icon('check')}<span>${t.completed ? 'إعادة فتح' : 'تم'}</span></button>
        <button class="act-big" data-act="actDo" data-a="open">${icon('list')}<span>فتح</span></button>
        ${t.completed ? '' : `<button class="act-big" data-act="actDo" data-a="top3">${icon('star')}<span>${inTop3 ? 'شيل من أهم 3' : 'أهم 3'}</span></button>`}
        <button class="act-big" data-act="actDo" data-a="share">${icon('share')}<span>مشاركة</span></button>
        <button class="act-big" data-act="actDo" data-a="tpl">${icon('copy')}<span>حفظ كقالب</span></button>
        <button class="act-big danger" data-act="actDo" data-a="delete">${icon('trash')}<span>حذف</span></button></div>
      <div class="acts-sub">${t.completed ? 'إعادة جدولة' : 'تأجيل'}</div><div class="pp-grid">${postponeButtons(t)}</div></div>`;
  }
  function taskAct(t, a) {
    if (!t) return;
    if (a === 'open') openEditor(t);
    else if (a === 'toggle') S.toggleUndo(t);
    else if (a === 'top3') { const tr = window.EGOCore.Home.toggleTop3(db.settings.top3, t.id, now()); if (!tr.ok) toast('اخترت أهم 3 بالفعل — شيل نجمة من واحدة الأول.'); else { db.settings.top3 = tr.state; save(); render(); } }
    else if (a === 'share') shareText(t.title, taskShareText(t));
    else if (a === 'tpl') {
      const tpl = window.EGOCore.Ideas.templateFromTask(t, uid());
      if (tpl) { db.templates = [tpl, ...(db.templates || []).filter(x => x.name !== tpl.name)].slice(0, 30); save(); render(); toast('اتحفظ قالب «' + tpl.name + '» — قول «… من القالب» أو اختاره من صفحة مهمة جديدة.'); }
    }
    else if (a === 'delete') { if (ui.editId === t.id) closeTaskPage(); S.remove(t); }
  }
  // ---------- Deleted tasks (5.6) ----------
  function sheetTaskTrash() {
    const list = [...(db.taskTrash || [])].sort((a, b) => new Date(b.deletedAt) - new Date(a.deletedAt));
    const left = x => Math.max(1, 30 - Math.floor((now() - new Date(x.deletedAt)) / 86400000));
    return `<div class="sheet-bar"><button data-act="close">إغلاق</button><h3>المهام المحذوفة</h3>${list.length ? '<button data-act="taskTrashEmpty" class="danger-text">تفريغ</button>' : '<span style="min-width:56px"></span>'}</div>
      <div class="sheet-body">${list.length ? `<p class="small" style="color:var(--text3);margin:0 2px 10px">بتفضل هنا 30 يوم وبعدين تتمسح نهائي.</p><div class="group">` + list.map(x => `<div class="item trash-row"><span><b>${esc(x.task.title)}</b><small>اتمسحت ${esc(Format.arabicDateTime(new Date(x.deletedAt)))} · باقي ${left(x)} يوم</small></span>
        <button class="chip" data-act="taskTrashRestore" data-id="${x.id}">رجّعها</button><button class="text-btn sub-del" data-act="taskTrashKill" data-id="${x.id}" aria-label="حذف نهائي">${icon('trash')}</button></div>`).join('') + '</div>'
        : empty('trash', 'مفيش محذوفات', 'المهام اللي بتمسحها بتفضل هنا 30 يوم.')}</div>`;
  }
  // ---------- Plan your day (5.6) ----------
  function sheetPlan() {
    const list = window.EGOCore.DayPlan.leftovers(db.tasks, now());
    if (!list.length) return `<div class="sheet-bar"><span style="min-width:56px"></span><h3>رتّب يومك</h3><button data-act="close">تم</button></div>
      <div class="sheet-body">${empty('check', 'يومك نضيف', 'مفيش حاجة متأخرة من الأيام اللي فاتت.')}</div>`;
    return `<div class="sheet-bar"><button data-act="close">بعدين</button><h3>رتّب يومك</h3><span style="min-width:56px"></span></div>
      <div class="sheet-body"><p class="plan-lead">${list.length === 1 ? 'مهمة واحدة' : list.length + ' مهام'} من الأيام اللي فاتت لسه مفتوحة. تحب تعمل فيها إيه؟</p>
      <div class="plan-all"><button data-act="planAll" data-v="today">${icon('sun')} الكل للنهارده</button><button data-act="planAll" data-v="tomorrow">${icon('clock')} الكل لبكرة</button></div>
      <div class="plan-list">${list.map(t => `<div class="plan-row"><div class="plan-t"><b>${esc(t.title)}</b><small>${esc(Format.arabicDateTime(due(t)))}</small></div>
        <div class="plan-btns"><button data-act="planOne" data-v="today" data-id="${t.id}">النهارده</button><button data-act="planOne" data-v="tomorrow" data-id="${t.id}">بكرة</button>
        <button data-act="planOne" data-v="done" data-id="${t.id}" aria-label="تم">${icon('check')}</button><button class="del" data-act="planOne" data-v="delete" data-id="${t.id}" aria-label="امسح">${icon('trash')}</button></div></div>`).join('')}</div></div>`;
  }
  function planDate(t, v) { return v === 'today' ? window.EGOCore.DayPlan.today(due(t), now()) : window.EGOCore.Swipe.postponeDate(due(t), now()); }
  function maybePlan() {
    if (ui.sheet || ui.page || !db.settings.onboarded) return;
    if (!window.EGOCore.DayPlan.due(db.settings, db.tasks, now())) return;
    db.settings.lastPlan = window.EGOCore.Home.dayKey(now()); save();
    ui.sheet = 'plan'; render();
  }
  // ---------- One-time tips (5.6) ----------
  const TIPS = {
    lp: 'اضغط مطوّلاً على أي مهمة لخيارات سريعة (تم، تأجيل، أهم 3، قالب…)، واسحبها يمين للإنجاز أو شمال للتأجيل.',
    ctx: 'كليك يمين على أي مهمة لخيارات سريعة، وCtrl+K لكل الأوامر.',
    voice: 'تقدر تقول أمر على مهمة موجودة: «أجّل اجتماع العملاء لبكرة» أو «خلصت الجرد»، أو تكتب «… من القالب» عشان تستخدم قالب.',
    search: 'ابحث زي ما بتتكلم: «المتأخر في العمل»، «اللي خلصته امبارح»، «بلجرشي الأسبوع ده».'
  };
  function tipHtml(id) {
    if (!db.settings.onboarded || (db.settings.tipsSeen || []).includes(id) || (ui.tipShown && ui.tipShown !== id)) return '';
    ui.tipShown = id;
    return `<div class="tip" role="note">${icon('star')}<span>${TIPS[id]}</span><button data-act="tipOk" data-v="${id}">فهمت</button></div>`;
  }
  function sheetPrivacy() {
    const pts = [['drive', 'على جهازك أولاً', 'المهام والملاحظات والإعدادات محفوظة على هذا الجهاز، والتطبيق يشتغل كامل من غير نت.'],
      ['lock', 'المزامنة مشفّرة من طرف لطرف', 'لو شغّلت المزامنة، كل حاجة بتتشفر على جهازك بكود المزامنة قبل ما تطلع، وخادم EGO FOCUS بيشيل نسخة مشفرة ما يقدرش يقراها. أي حد معاه الكود يقدر يفتح بياناتك، فخليه سر.'],
      ['bell', 'الإشعارات والتطبيق مقفول', 'لو فعّلتها، مواعيد التذكيرات (وأسماء المهام لو سايب إظهارها شغال) بتتبعت لخادم EGO FOCUS عشان يبعت الإشعار في وقته، وبتتمسح بعد ما توصل.'],
      ['user', 'بدون حساب', 'لا تسجيل ولا تسجيل دخول، ولا نجمع اسمك أو بريدك أو أي بيانات شخصية.'],
      ['chart', 'بدون تتبع', 'لا أدوات تحليلات أو إعلانات.'],
      ['msg', 'المساعد الذكي محلي', 'تحليل الأوامر العربية يتم داخل جهازك بقواعد محلية دون أي خدمة ذكاء اصطناعي خارجية.'],
      ['mic', 'الإملاء الصوتي', 'على الآيفون يتم عبر ميكروفون لوحة المفاتيح (إملاء Apple الأصلي)، وعلى الأجهزة الأخرى عبر خدمة التعرف على الكلام في المتصفح؛ وقد تُعالَج عبر خوادم Apple أو المتصفح. لا نحتفظ بأي تسجيل.'],
      ['trash', 'الحذف', 'حذف مهمة يزيلها مع سجلها. مسح بيانات Safari أو حذف التطبيق يمسح كل شيء من الجهاز؛ احتفظ بنسخة احتياطية.']];
    return `<div class="sheet-bar"><button data-act="close">إغلاق</button><h3>الخصوصية</h3><span style="min-width:56px"></span></div><div class="sheet-body">
      <h2 style="text-align:center;margin:10px 0">بياناتك على جهازك</h2>${pts.map(p => `<div class="privacy-pt"><div class="ic">${icon(p[0])}</div><div><b>${p[1]}</b><p>${p[2]}</p></div></div>`).join('')}</div>`;
  }

  // ---------- Render ----------
  function render() {
    applyTheme(); ui.tipShown = null; // at most one tip per screen
    const scrollY = window.scrollY;
    const views = Object.assign({ home: viewHome, tasks: viewTasks, calendar: viewCalendar, reports: viewReports, settings: viewSettings }, EXT.views);
    const tabs = [['home', 'الرئيسية', 'home'], ['tasks', 'المهام', 'list'], ['settings', 'الإعدادات', 'gear']]; // notes inserts via EXT.tabs; calendar opens from the tasks header
    EXT.tabs.forEach(t => tabs.splice(t.at, 0, [t.id, t.title, t.icon]));
    const tabIcon = n => P[n] ? icon(n) : (EXT.icon ? EXT.icon(n) : '');
    const taskBadge = S.overdue().length + S.todayOpen().length;
    const L = layout();
    if (L !== 'phone' && ui.tab === 'reports') views.reports = viewReports;
    if (L === 'phone' && ui.tab === 'reports') ui.tab = 'home';
    const split = L === 'desk' && SPLIT_TABS.includes(ui.tab);
    const cl = document.body.classList;
    document.body.dataset.tab = ui.tab;
    cl.toggle('lay-desk', L === 'desk'); cl.toggle('lay-tab', L === 'tab'); cl.toggle('split', split);
    const pjFull = !!ui.page && ui.page.type === 'project'; // 5.8.1: projects open as a full page, not the side panel
    cl.toggle('panel-open', L === 'desk' && !!ui.page && !split && !pjFull);
    cl.toggle('pj-full', pjFull);
    let nav;
    if (L === 'phone') nav = `<nav class="tabbar">${tabs.map(t => `<button class="${ui.tab === t[0] ? 'on' : ''}" data-act="tab" data-v="${t[0]}">${tabIcon(t[2])}<span>${t[1]}</span>${t[0] === 'tasks' && taskBadge ? `<i class="tab-badge">${taskBadge}</i>` : ''}</button>`).join('')}</nav>`;
    else {
      // Sidebar: calendar and reports get their own entries here.
      const side = tabs.filter(t => t[0] !== 'settings');
      side.splice(side.findIndex(t => t[0] === 'tasks') + 1, 0, ['calendar', 'التقويم', 'calendar']);
      side.push(['reports', 'التقارير', 'chart'], ['settings', 'الإعدادات', 'gear']);
      nav = `<nav class="sidebar" aria-label="الأقسام"><div class="sb-brand"><img src="icons/ego-180-v2.png" alt=""><span>EGO FOCUS</span></div>
        <button class="sb-new" data-act="${ui.tab === 'notes' ? 'noteNew' : 'addTask'}" title="${ui.tab === 'notes' ? 'ملاحظة جديدة' : 'مهمة جديدة'} (N)">${icon('plus')}<span>${ui.tab === 'notes' ? 'ملاحظة جديدة' : 'مهمة جديدة'}</span></button>
        ${side.map((t, i) => `<button class="sb-item ${ui.tab === t[0] ? 'on' : ''}" data-act="tab" data-v="${t[0]}" title="${t[1]} (${i + 1})">${tabIcon(t[2])}<span>${t[1]}</span>${t[0] === 'tasks' && taskBadge ? `<i class="sb-badge">${taskBadge}</i>` : ''}</button>`).join('')}
        <div class="sb-extra">${EXT.sidebarExtra.map(f => f()).join('')}</div>
        <button class="sb-keys" data-act="shortcuts" title="اختصارات لوحة المفاتيح (?)"><kbd class="kbd">?</kbd><span>الاختصارات</span></button></nav>`;
      ui.sideTabs = side.map(t => t[0]);
    }
    let html = views[ui.tab]() + nav;
    const fab = L === 'phone' && ['home', 'tasks', 'notes'].includes(ui.tab) && !ui.page;
    cl.toggle('has-fab', fab);
    if (fab) html += ui.tab === 'notes'
      ? `<button class="fab main-fab" data-act="noteNew" aria-label="ملاحظة جديدة">${icon('plus')}</button>`
      : `<button class="fab main-fab" data-act="addTask" aria-label="مهمة جديدة">${icon('plus')}</button>`;
    const pageScroll = document.querySelector('.page-body')?.scrollTop || 0;
    if (ui.page && ui.page.type === 'task') html += taskPage();
    else if (ui.page && EXT.page) html += EXT.page();
    else if (split) html += `<div class="page placeholder" aria-hidden="true">${ART[ui.tab === 'notes' ? 'list' : 'done']}<b>${ui.tab === 'notes' ? 'اختر ملاحظة لعرضها هنا' : 'اختر مهمة لعرضها هنا'}</b><p>${ui.tab === 'notes' ? 'أو اضغط N لملاحظة جديدة.' : 'أو اضغط N لمهمة جديدة.'}</p></div>`;
    if (ui.sheet) {
      const sheets = Object.assign({ all: sheetAll, privacy: sheetPrivacy, shortcuts: sheetShortcuts, review: sheetReview, acts: sheetTaskActs, postpone: sheetPostpone, taskTrash: sheetTaskTrash, plan: sheetPlan }, EXT.sheets);
      const prevScroll = document.querySelector('.sheet-body')?.scrollTop || 0;
      const mini = EXT.miniSheets.includes(ui.sheet) || ['shortcuts', 'acts', 'postpone'].includes(ui.sheet);
      html += `<div class="sheet-back" data-act="close"></div><div class="sheet ${mini ? 'mini' : ''}" role="dialog">${sheets[ui.sheet]()}</div>`;
      paint(html);
      const sb = document.querySelector('.sheet-body'); if (sb && Math.abs(sb.scrollTop - prevScroll) > 1) sb.scrollTop = prevScroll;
      document.body.style.overflow = 'hidden';
    } else {
      paint(html); document.body.style.overflow = ui.page && L !== 'desk' ? 'hidden' : '';
      if (Math.abs(window.scrollY - scrollY) > 1) window.scrollTo(0, scrollY);
    }
    const pb = document.querySelector('.page-body'); if (pb && Math.abs(pb.scrollTop - pageScroll) > 1) pb.scrollTop = pageScroll;
    placePage();
    autosizeTitle(document.getElementById('editTitle'));
    if (ui.page && ui.page.focusId) { const fid = ui.page.focusId; ui.page.focusId = null; document.getElementById(fid)?.focus({ preventScroll: true }); }
    if (EXT.afterRender) EXT.afterRender();
    hydratePhotos();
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
  function closeSheet() { stopDictation(); ui.sheet = null; render(); }

  function parseQuick(text) {
    const def = +db.settings.defaultReminder;
    const r = parse(text, now(), def >= 0 ? [def] : []);
    return window.EGOCore.QuickNL.accept(r);
  }
  // Parse the title field live: several tasks in one dictation, voice
  // subtasks («جرد المصنع: أولاً… ثانياً…»), or one ordinary task.
  function applyTitleParse(d, text) {
    const def = +db.settings.defaultReminder, offs = def >= 0 ? [def] : [];
    d.parsedMulti = null; d.parsedSubtasks = null; d.cmd = null;
    // Voice command on an existing task (new-task page only). Unmatched
    // commands fall through and become an ordinary new task.
    if (!ui.editId && d.noCmdFor !== text) {
      const c = window.EGOCore.Commands.parse(text, db.tasks, now());
      if (c && c.candidates.length) {
        d.cmd = c; if (!c.candidates.some(t => t.id === d.cmdPick)) d.cmdPick = c.candidates[0].id;
        d.parsed = null; return;
      }
    }
    // Template: picked from the chips or spoken «… من القالب» (5.6).
    d.tpl = null;
    if (!ui.editId && (db.templates || []).length) {
      let tpl = null, rest = text;
      const m = window.EGOCore.TemplateVoice.match(text, db.templates);
      if (m) { tpl = m.tpl; rest = m.rest || m.tpl.title; }
      else if (d.tplPick && text.trim()) tpl = db.templates.find(x => x.id === d.tplPick) || null;
      if (!text.trim()) d.tplPick = null;
      if (tpl) {
        const r = parseQuick(rest) || { title: rest, date: d.due, recurrence: 'none', recurrenceExplicit: false, reminderOffsets: offs, reminderExplicit: false, reminderOff: false, priority: null, category: null, top3: false };
        if (!r.timeDetected) r.date = window.EGOCore.Ideas.instantiateTemplate(tpl, r.dateDetected ? r.date : D.startOfDay(now()), now()).due;
        r.priority = r.priority || tpl.priority; r.category = r.category || tpl.category;
        if (!r.recurrenceExplicit && tpl.recurrence && tpl.recurrence !== 'none') Object.assign(r, { recurrence: tpl.recurrence, recurrenceExplicit: true }, window.EGOCore.Recurrence.clean(tpl.recurrence, window.EGOCore.Recurrence.of(tpl)));
        if (!r.reminderExplicit && (tpl.offsets || []).length) { r.reminderOffsets = [...tpl.offsets]; r.reminderExplicit = true; }
        if ((tpl.subtasks || []).length) d.parsedSubtasks = tpl.subtasks.map(x => x.title);
        if (!d.details && tpl.details) d.details = tpl.details;
        if (!d.notes && tpl.notes) d.notes = tpl.notes;
        d.tpl = tpl; d.parsed = r; return;
      }
    }
    const sub = window.EGOCore.Ideas.parseSubtasks(text);
    if (sub) {
      d.parsedSubtasks = sub.subtasks;
      d.parsed = parseQuick(sub.head) || { title: sub.head, date: d.due, recurrence: 'none', recurrenceExplicit: false,
        reminderOffsets: offs, reminderExplicit: false, reminderOff: false, priority: null, category: null, top3: false, subtaskOnly: true };
      return;
    }
    const multi = window.EGOCore.Ideas.splitTasks(text, now(), offs);
    if (multi) { d.parsedMulti = multi; d.parsed = multi[0]; return; }
    d.parsed = text.trim().length > 3 ? parseQuick(text) : null;
  }
  function parsedParts(r) {
    const parts = [Format.arabicDateTime(r.date)];
    if (r.priority) parts.push('أولوية ' + label(PRIORITIES, r.priority));
    if (r.category) parts.push(label(CATEGORIES, r.category));
    if (r.recurrenceExplicit) parts.push(Recurrence.label(r.recurrence, Recurrence.of(r)));
    if (r.reminderOff) parts.push('بدون تذكير');
    else if (r.reminderExplicit && r.reminderOffsets.length) parts.push(r.reminderOffsets.map(o => reminderLabel(o)).join('، '));
    if (r.top3) parts.push('أهم 3 اليوم');
    return parts;
  }
  // Preview + non-blocking warnings: conflict (same minute as an open
  // task, one-tap +1h) and duplicate (similar open task, open it or add
  // anyway). Auto-add pauses while a duplicate is unanswered.
  function cmdHtml(d) {
    const c = d.cmd, t = c.candidates.find(x => x.id === d.cmdPick) || c.candidates[0];
    const what = c.kind === 'done' ? (t.recurrence !== 'none' ? 'تعليمها منجزة (وتنتقل للموعد التالي)' : 'تعليمها منجزة')
      : c.kind === 'delete' ? 'حذفها' : 'نقلها إلى ' + Format.arabicDateTime(window.EGOCore.Commands.moveDate(t, c.when, now()));
    let html = `<div class="qhint cmd">${icon(c.kind === 'delete' ? 'trash' : c.kind === 'done' ? 'check' : 'clock')}<span>أمر على مهمة موجودة: <b>${esc(t.title)}</b> · ${esc(what)}. اضغط «نفّذ».</span></div>`;
    if (c.candidates.length > 1)
      html += `<div class="qhint sub cmd-pick"><span>تقصد أنهي؟</span>${c.candidates.map(x => `<button type="button" class="chip ${x.id === t.id ? 'on' : ''}" data-act="cmdPick" data-id="${x.id}">${esc(x.title)}</button>`).join('')}</div>`;
    html += `<div class="qhint sub"><button type="button" class="hint-act" data-act="cmdAsNew">لا، ضيفها مهمة جديدة</button></div>`;
    return html;
  }
  function hintHtml(d, effDue) {
    if (d && d.cmd) return cmdHtml(d);
    if (!d || !d.parsed) return '';
    const tplLine = d.tpl ? `<div class="qhint sub tpl-line">${icon('copy')}<span>من قالب «${esc(d.tpl.name)}»${d.parsedSubtasks && d.parsedSubtasks.length ? ' · ' + d.parsedSubtasks.length + ' خطوات' : ''}</span></div>` : '';
    return tplLine + hintCore(d, effDue);
  }
  function hintCore(d, effDue) {
    let html = '';
    if (d.parsedMulti) {
      html += `<div class="qhint multi">${icon('list')}<span>سيُضاف <b>${d.parsedMulti.length} مهام</b>:</span></div>` +
        d.parsedMulti.map(r => `<div class="qhint sub"><span>• <b>${esc(r.title)}</b> · ${esc(parsedParts(r).join(' · '))}</span></div>`).join('');
    } else {
      const parts = parsedParts(Object.assign({}, d.parsed, { date: effDue || d.parsed.date }));
      html += `<div class="qhint">${icon('calendar')}<span>سيُضاف: <b>${esc(d.parsed.title)}</b> · ${esc(parts.join(' · '))}</span></div>`;
      if (d.parsedSubtasks && d.parsedSubtasks.length)
        html += `<div class="qhint sub"><span>${icon('list')} مهام فرعية: ${d.parsedSubtasks.map(esc).join(' · ')}</span></div>`;
    }
    const titles = d.parsedMulti ? d.parsedMulti.map(r => r.title) : [d.parsed.title];
    const dup = titles.map(t => window.EGOCore.Ideas.findDuplicate(db.tasks, t, ui.editId)).find(Boolean);
    if (dup && d.dupDismissedFor !== dup.id)
      html += `<div class="qhint warn">${icon('alert')}<span>موجودة أصلاً: <b>${esc(dup.title)}</b> · ${esc(Format.arabicDateTime(due(dup)))}</span>
        <button type="button" class="hint-act" data-act="dupOpen" data-id="${dup.id}">افتحها</button>
        <button type="button" class="hint-act" data-act="dupAnyway" data-id="${dup.id}">ضيفها برضه</button></div>`;
    const dates = d.parsedMulti ? d.parsedMulti.map(r => r.date) : [effDue || d.parsed.date];
    const conflict = dates.map(dt => window.EGOCore.Ideas.findConflict(db.tasks, dt, ui.editId)).find(Boolean);
    if (conflict)
      html += `<div class="qhint warn">${icon('clock')}<span>عندك <b>${esc(conflict.title)}</b> في نفس المعاد</span>
        <button type="button" class="hint-act" data-act="conflictMove">حرّكها ساعة</button></div>`;
    return html;
  }
  function duplicatePending(d) {
    if (!d || !d.parsed || ui.editId) return false;
    const titles = d.parsedMulti ? d.parsedMulti.map(r => r.title) : [d.parsed.title];
    const dup = titles.map(t => window.EGOCore.Ideas.findDuplicate(db.tasks, t, null)).find(Boolean);
    return !!(dup && d.dupDismissedFor !== dup.id);
  }
  const effDueOf = d => (d.parsed && !d.manualDue ? d.parsed.date : d.due);
  // Effective repeat rule: what was understood from the title, unless the
  // user changed the repeat controls by hand.
  const effRec = d => (d.parsed && d.parsed.recurrenceExplicit && !d.manualRec)
    ? { recurrence: d.parsed.recurrence, recEvery: d.parsed.recEvery, recDays: d.parsed.recDays, recLast: d.parsed.recLast }
    : { recurrence: d.recurrence, recEvery: d.recEvery, recDays: d.recDays, recLast: d.recLast };
  // First manual touch of the repeat controls starts from the understood rule.
  function takeRec(d) { if (!d.manualRec) { Object.assign(d, effRec(d)); d.manualRec = true; } }
  // Reflect a newly understood (or manually chosen) date in the due row
  // in place, so the title field keeps focus while typing/dictating.
  // 5.10: one-tap times next to «اليوم / غداً».
  const SMART = {
    tonight: n => (n.getHours() * 60 + n.getMinutes() < 20 * 60 + 30) ? D.atTime(D.startOfDay(n), 21, 0) : null,
    tmrAm: n => D.atTime(D.addDays(D.startOfDay(n), 1), 9, 0),
    nextWeek: n => D.atTime(D.addDays(D.startOfDay(n), ((7 - n.getDay()) % 7) || 7), 9, 0),
  };
  const SMART_LBL = { tonight: 'الليلة 9', tmrAm: 'بكرة الصبح', nextWeek: 'الأسبوع الجاي' };
  function smartDates(eff) {
    const n = now();
    return Object.keys(SMART).map(k => { const d = SMART[k](n); if (!d) return ''; const on = Math.abs(d - eff) < 60000;
      return `<button class="chip smart-date ${on ? 'on' : ''}" data-act="smartDate" data-v="${k}">${SMART_LBL[k]}</button>`; }).join('');
  }
  function updateDueRow() {
    const d = ui.editDraft; if (!d) return;
    const eff = effDueOf(d), n = now(), tomorrow = D.addDays(D.startOfDay(n), 1);
    const which = D.sameDay(eff, n) ? 0 : D.sameDay(eff, tomorrow) ? 1 : -1;
    document.querySelectorAll('#taskDueRow [data-act="quickDate"]').forEach(b => b.classList.toggle('on', +b.dataset.d === which));
    document.querySelectorAll('#taskDueRow [data-act="smartDate"]').forEach(b => { const x = SMART[b.dataset.v](n); b.classList.toggle('on', !!x && Math.abs(x - eff) < 60000); });
    const chip = document.getElementById('taskDueChip'); if (chip) chip.classList.toggle('on', which === -1);
    const lab = document.getElementById('taskDueLabel'); if (lab) lab.textContent = which === -1 ? Format.arabicDateTime(eff) : 'موعد… · ' + F.time(eff);
    const inp = document.getElementById('taskDueInput'); if (inp) inp.value = toLocalInput(eff);
    const h = document.getElementById('taskHint'); if (h) h.innerHTML = hintHtml(d, eff);
    const sb = document.getElementById('saveBtn'); if (sb && !ui.editId) sb.textContent = d.cmd ? 'نفّذ' : 'إضافة';
    document.getElementById('taskDueRow')?.classList.toggle('cmd-hide', !!d.cmd); // the date of a command comes from its words
  }
  // Open the task full page. preset: {title, noteId, focus} (note convert);
  // day: calendar day the new task belongs to.
  const draftDirty = () => ui.page && ui.page.type === 'task' && draftSnap() !== ui.editSnap;
  // 5.10: leaving an edited task no longer asks «تجاهل التغييرات؟». It closes,
  // and «تراجع» brings the page back exactly as it was. Newly attached files
  // are only removed once the chance to undo has passed.
  function discardDraft() {
    if (!draftDirty()) return true;
    const keep = { page: Object.assign({}, ui.page, { focusId: null }), editId: ui.editId, editDraft: ui.editDraft, editSnap: ui.editSnap, files: (ui.editDraft.addedFiles || []).slice() };
    ui.editDraft.addedFiles = [];
    let restored = false;
    setTimeout(() => undoBar('اتلغت التعديلات', () => {
      restored = true; stopDictation();
      ui.sheet = null; ui.page = keep.page; ui.editId = keep.editId; ui.editDraft = keep.editDraft; ui.editDraft.addedFiles = keep.files; ui.editSnap = keep.editSnap;
      render();
    }), 0);
    setTimeout(() => { if (!restored) keep.files.forEach(id => Files.del(id, true).catch(() => {})); }, 6500);
    return true;
  }
  function openTaskPage(day, preset) {
    discardDraft();
    stopDictation();
    ui.sheet = null; ui.editId = null;
    let d = D.suggestedDue(now()); if (day) d = D.atTime(day, d.getHours(), d.getMinutes());
    const def = +db.settings.defaultReminder;
    ui.editDraft = { title: '', details: '', notes: '', due: d, priority: 'normal', category: 'work', recurrence: 'none', recEvery: 1, recDays: null, recLast: false,
      offsets: def >= 0 ? [def] : [], remOn: def >= 0, parsed: null, parsedMulti: null, parsedSubtasks: null, subtasks: [], files: [], addedFiles: [], photoId: null, pendingPhoto: null, removePhoto: false, dupDismissedFor: null, manualDue: !!day, manualRec: false, manualRemind: false, manualPrio: false, manualCat: false, noteId: null };
    if (preset) {
      if (preset.title) ui.editDraft.title = preset.title;
      if (preset.noteId) ui.editDraft.noteId = preset.noteId;
      if (preset.title && preset.title.trim().length > 3) applyTitleParse(ui.editDraft, preset.title);
    }
    ui.taskDetailsOpen = false; autoCancelled = false;
    ui.page = { type: 'task', focusId: !preset || preset.focus !== false ? 'editTitle' : null,
      returnTo: preset && preset.noteId && ui.page && ui.page.type === 'note' ? ui.page.id : null }; // back to the note it came from
    ui.editSnap = draftSnap();
    render();
  }
  function openVoiceTask() { openTaskPage(); if (ui.page) { ui.page.voice = true; ui.page.focusId = null; render(); } }
  function openEditor(t, dayDefault) {
    if (!t) { openTaskPage(dayDefault); return; }
    if (ui.editId === t.id && ui.page) return;
    discardDraft();
    stopDictation();
    ui.sheet = null; ui.editId = t.id;
    ui.editDraft = { title: t.title, details: t.details, notes: t.notes, due: due(t), priority: t.priority, category: t.category,
      recurrence: t.recurrence, recEvery: t.recEvery || 1, recDays: t.recDays || null, recLast: !!t.recLast, projectId: t.projectId || null, offsets: [...t.offsets], remOn: t.offsets.length > 0, parsed: null, parsedMulti: null, parsedSubtasks: null,
      subtasks: window.EGOCore.Ideas.sanitizeSubtasks(t.subtasks), files: (t.files || []).slice(), addedFiles: [], photoId: t.photoId || null, pendingPhoto: null, removePhoto: false, dupDismissedFor: null,
      manualDue: false, manualRec: false, manualRemind: false, manualPrio: false, manualCat: false, noteId: t.noteId || null };
    ui.taskDetailsOpen = false;
    ui.page = { type: 'task', focusId: null };
    ui.editSnap = draftSnap();
    render();
  }
  const draftSnap = () => { const d = ui.editDraft; return d ? JSON.stringify([d.title, d.details, d.notes, d.due.getTime(), d.priority, d.category, d.recurrence, d.recEvery, d.recDays, d.recLast, d.offsets, d.remOn, d.subtasks, d.photoId, !!d.pendingPhoto, d.removePhoto, (d.files || []).map(f => f.id), d.projectId]) : ''; };
  // Close whatever full page is open; false if the user kept a dirty draft.
  function closeAnyPage() {
    if (!ui.page) return true;
    if (ui.page.type === 'task') { discardDraft(); closeTaskPage(); return true; }
    if (EXT.acts.noteBack) EXT.acts.noteBack();
    return !ui.page;
  }
  function closeTaskPage(saved) {
    stopDictation(); cancelAutoAdd();
    const dd = ui.editDraft;
    if (!saved && dd && (dd.addedFiles || []).length) dd.addedFiles.forEach(id => Files.del(id, true).catch(() => {}));
    const back = ui.page && ui.page.returnTo;
    ui.page = null; ui.editId = null; ui.editDraft = null;
    if (back && EXT.reopenNote) EXT.reopenNote(back);
  }
  function taskBack() {
    discardDraft();
    closeTaskPage(); render();
  }


  // ---------- Auto-add after dictation (3.6) ----------
  // Dictate the complete task with keywords; after ~3s of silence it is
  // added by itself («من دون ما اضغط اي حاجة») with a countdown chip to
  // cancel and an undo bar after. Further typing/dictation resets the
  // timer; cancelling stops it for that entry; manual Add is instant.
  // Edit mode never auto-saves — keywords there only fill the fields.
  let autoTimer = null, autoTick = null, autoCancelled = false, composingTitle = false;
  function cancelAutoAdd() {
    clearTimeout(autoTimer); clearInterval(autoTick); autoTimer = autoTick = null;
    const chip = document.getElementById('autoAddChip'); if (chip) chip.innerHTML = '';
  }
  function scheduleAutoAdd() {
    cancelAutoAdd();
    const d = ui.editDraft;
    const delay = window.EGOCore.AutoAdd.delayMs(db.settings);
    const ok = window.EGOCore.AutoAdd.eligible({ enabled: delay > 0,
      editing: !!ui.editId, cancelled: autoCancelled, composing: composingTitle,
      title: d && d.title, parsed: d && d.parsed }) && !duplicatePending(d) && !(d && d.cmd); // commands never run by themselves
    if (!ok) return;
    let left = Math.round(delay / 1000);
    const paint = () => {
      const chip = document.getElementById('autoAddChip');
      if (chip) chip.innerHTML = `<button type="button" class="auto-chip" data-act="autoCancel">هتتضاف خلال ${left} ${left <= 10 ? 'ثواني' : 'ثانية'} — اضغط للإلغاء</button>`;
    };
    paint();
    autoTick = setInterval(() => { left -= 1; if (left > 0) paint(); }, 1000);
    autoTimer = setTimeout(() => { cancelAutoAdd(); saveCurrentTask(true); }, delay);
  }
  // Touching the title while the countdown runs pauses it (still thinking);
  // it starts again with the next dictated or typed word.
  document.addEventListener('pointerdown', e => {
    if (!autoTimer || !e.target.closest || !e.target.closest('#editTitle')) return;
    cancelAutoAdd();
    const chip = document.getElementById('autoAddChip');
    if (chip) chip.innerHTML = '<span class="auto-chip paused">العد اتوقف — هيبدأ تاني لما تكمّل كلام</span>';
  });
  function draftFromParsed(r, d) {
    return { title: r.title, details: d.details, notes: d.notes, due: r.date,
      priority: r.priority || 'normal', category: r.category || 'work',
      recurrence: r.recurrenceExplicit ? r.recurrence : 'none', recEvery: r.recEvery, recDays: r.recDays, recLast: r.recLast,
      offsets: r.reminderOff ? [] : (r.reminderExplicit && r.reminderOffsets.length ? r.reminderOffsets : d.offsets),
      noteId: d.noteId || null, subtasks: [] };
  }
  async function applyDraftPhoto(task, d) {
    if (!task) return;
    if (d.pendingPhoto) {
      await Photos.put(task.id, d.pendingPhoto).catch(() => {});
      task.photoId = task.id; save(); render();
    } else if (d.removePhoto && task.photoId) {
      await Photos.del(task.photoId).catch(() => {});
      task.photoId = null; save(); render();
    }
  }
  function saveCurrentTask(auto) {
    const d = ui.editDraft; if (!d || !d.title.trim()) return;
    if (d.cmd && !ui.editId) {
      if (auto) return;
      const c = d.cmd, t = S.get(d.cmdPick) || c.candidates[0];
      closeTaskPage(true); render();
      if (!t) return;
      if (c.kind === 'done') { if (!t.completed) S.toggleUndo(t); }
      else if (c.kind === 'delete') S.remove(t);
      else S.postponeTo(t, window.EGOCore.Commands.moveDate(t, c.when, now()));
      return;
    }
    // Several tasks in one dictation: add them all, undo removes all.
    if (d.parsedMulti && !ui.editId) {
      const drafts = d.parsedMulti.map(r => draftFromParsed(r, d));
      if (drafts[0]) drafts[0].files = d.files || [];
      closeTaskPage(true);
      const added = drafts.map(x => S.add(x)).filter(Boolean);
      added.forEach((t, i) => {
        if (d.parsedMulti[i].top3 && D.sameDay(due(t), now())) {
          const tr = window.EGOCore.Home.toggleTop3(db.settings.top3, t.id, now());
          if (tr.ok) { db.settings.top3 = tr.state; save(); render(); }
        }
      });
      undoBar('اتضافوا ' + added.length + ' مهام', () => {
        const ids = new Set(added.map(t => t.id));
        db.tasks = db.tasks.filter(x => !ids.has(x.id)); persist();
      });
      maybeAskNotifications(drafts[0] || {});
      return;
    }
    const r = d.parsed;
    const draft = { title: r ? r.title : d.title, details: d.details, notes: d.notes,
      due: r && !d.manualDue && !r.subtaskOnly ? r.date : d.due,
      priority: r && r.priority && !d.manualPrio ? r.priority : d.priority,
      category: r && r.category && !d.manualCat ? r.category : d.category,
      ...effRec(d),
      offsets: r && r.reminderOff && !d.manualRemind ? []
        : (d.remOn || (r && r.reminderExplicit && !d.manualRemind))
          ? (r && !d.manualRemind && r.reminderExplicit && r.reminderOffsets.length ? r.reminderOffsets : d.offsets) : [],
      noteId: d.noteId || null, projectId: d.projectId || null,
      subtasks: d.parsedSubtasks ? d.parsedSubtasks.map(x => ({ id: uid(), title: x, done: false })) : d.subtasks,
      photoId: d.removePhoto ? null : d.photoId, files: d.files || [] };
    const t = ui.editId && S.get(ui.editId);
    closeTaskPage(true);
    setTimeout(() => Files.gc(), 6000); // removed attachments go after the undo window
    if (t) { S.update(t, draft); applyDraftPhoto(t, d); return; }
    const added = S.add(draft);
    if (added) applyDraftPhoto(added, d);
    if (added && r && r.top3 && D.sameDay(due(added), now())) {
      const tr = window.EGOCore.Home.toggleTop3(db.settings.top3, added.id, now());
      if (tr.ok) { db.settings.top3 = tr.state; save(); render(); }
      else toast('اخترت أهم 3 بالفعل — المهمة اتضافت من غير نجمة.');
    }
    if (auto && added) undoBar('اتضافت «' + added.title + '»', () => {
      db.tasks = db.tasks.filter(x => x.id !== added.id); persist();
    });
    else if (draft.noteId) toast('أُضيفت المهمة وربطت بالملاحظة.');
    maybeAskNotifications(draft);
  }

  let undoTimer = null;
  // 5.10: permanent delete from the trash, with «تراجع» instead of a dialog.
  // Photos and files are only removed after the undo window.
  function killTrash(items, msg) {
    const set = new Set(items);
    db.taskTrash = (db.taskTrash || []).filter(y => !set.has(y)); persist();
    let back = false;
    undoBar(msg, () => { back = true; db.taskTrash = [...items, ...(db.taskTrash || [])]; persist(); });
    setTimeout(() => { if (back) return; Files.gc(); items.forEach(x => x.task.photoId && Photos.del(x.task.photoId).catch(() => {})); }, 6000);
  }
  function undoBar(text, onUndo) {
    document.querySelector('.undo')?.remove(); clearTimeout(undoTimer);
    const el = document.createElement('div'); el.className = 'undo';
    el.innerHTML = `<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(text)}</span><button>تراجع</button>`;
    el.querySelector('button').onclick = () => { el.remove(); clearTimeout(undoTimer); onUndo(); };
    document.body.appendChild(el); undoTimer = setTimeout(() => el.remove(), 5000);
  }
  function toast(text, ms) {
    document.querySelector('.toast')?.remove();
    const el = document.createElement('div'); el.className = 'toast';
    el.innerHTML = `<img src="icons/ego-180-v2.png" alt=""><div><b>EGO FOCUS</b><div class="small">${esc(text)}</div></div>`;
    document.body.appendChild(el); setTimeout(() => el.remove(), ms || 5000);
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
  const WEB_VERSION = '5.11.2';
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
    const fmt = document.getElementById('fmtBar');
    const fmtH = kbHintFor === 'noteBody' && fmt && !fmt.hidden ? fmt.offsetHeight + 10 : 14;
    bar.style.bottom = (kb + fmtH) + 'px';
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
  // Full pages shrink to the visual viewport so the header and the field
  // being edited stay above the iOS keyboard (no dead gap, no hidden save).
  function placePage() {
    const page = document.querySelector('.page'); if (!page) return;
    const vv = window.visualViewport;
    page.style.height = vv ? vv.height + 'px' : '';
    page.style.top = vv ? vv.offsetTop + 'px' : '';
  }
  window.visualViewport?.addEventListener('resize', () => { placeKbHint(); placePage(); autosizeTitle(document.getElementById('editTitle')); });
  window.visualViewport?.addEventListener('scroll', () => { placeKbHint(); placePage(); });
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
  }
  const dictation = window.EGOCore.Dictation.Manager.create({
    createRecognition: () => new (window.SpeechRecognition || window.webkitSpeechRecognition)(),
    onText: applyDictation,
    onState: state => {
      paintRecBtns(state);
      if (state.event) dictDiag(state.event, (state.target || state.phase || '') + ' · ' + new Date(state.at || Date.now()).toLocaleTimeString('ar-EG'));
      if (state.error && !state.transient) {
        dictDiag('error', state.error);
        {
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
    setTimeout(() => el.scrollIntoView({ block: 'center', behavior: 'smooth' }), 350);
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
  // ---------- Events ----------
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-act]'); if (!el) return;
    const act = el.dataset.act, id = el.dataset.id;
    switch (act) {
      case 'tab': {
        if (!closeAnyPage()) break; stopDictation();
        const from = ui.tab, to = el.dataset.v;
        const go = () => { ui.tab = to; ui.taskLimit = null; ui.notesLimit = null; window.scrollTo(0, 0); render(); };
        // 5.10: a soft slide between sections (where the browser supports it).
        if (from !== to && document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches && !document.hidden) {
          const order = [...document.querySelectorAll('[data-act=tab]')].map(b => b.dataset.v);
          document.documentElement.dataset.vt = order.indexOf(to) > order.indexOf(from) ? 'fwd' : 'back';
          document.startViewTransition(go).finished.finally(() => { delete document.documentElement.dataset.vt; });
        } else go();
        break;
      }
      case 'shortcuts': openSheet('shortcuts'); break;
      case 'reviewOpen': ui.rvSplit = null; openSheet('review'); break;
      case 'reviewLater': db.settings.lastReview = window.EGOCore.Review.weekKey(now()); save(); render(); toast('تقدر تفتح المراجعة في أي وقت من الإعدادات.'); break;
      case 'reviewFinish': db.settings.lastReview = window.EGOCore.Review.weekKey(now()); save(); closeSheet(); toast('خلصت مراجعة الأسبوع — بداية نضيفة للأسبوع الجاي.'); break;
      case 'rvDone': case 'rvDelete': case 'rvNextWeek': case 'rvSplit': case 'rvSplitGo': reviewAct(act, id); break;
      case 'rowPostpone': { const t = S.get(id); if (t) S.postpone(t); } break;
      case 'rowDelete': { const t = S.get(id); if (t) { if (ui.editId === t.id) closeTaskPage(); S.remove(t); } } break;
      case 'goTasks': stopDictation(); ui.tab = 'tasks'; window.scrollTo(0, 0); render(); break;
      case 'moreTasks': ui.taskLimit = ui.taskLimit || {}; ui.taskLimit[el.dataset.v] = ((ui.taskLimit[el.dataset.v]) || 40) + 60; render(); break;
      case 'goCalendar': stopDictation(); ui.tab = 'calendar'; window.scrollTo(0, 0); render(); break;
      case 'rescheduleOverdue': {
        let plan = window.EGOCore.Home.rescheduleOverdue(db.tasks, now());
        if (!plan.length) break;
        const toTmr = el.dataset.v === '1';
        // 5.10: «لبكرة» keeps each task's own time, on tomorrow.
        if (toTmr) plan = plan.map(x => { const o = new Date(x.from); return Object.assign({}, x, { to: D.atTime(D.addDays(D.startOfDay(now()), 1), o.getHours(), o.getMinutes()).toISOString() }); });
        plan.forEach(x => { const t = S.get(x.id); if (t) { t.due = x.to; t.postponeCount = (t.postponeCount || 0) + 1; t.updatedAt = now().toISOString(); } });
        persist();
        undoBar('رُحّلت ' + plan.length + ' مهمة متأخرة ' + (toTmr ? 'لبكرة' : 'لليوم'), () => { plan.forEach(x => { const t = S.get(x.id); if (t) { t.due = x.from; t.postponeCount = Math.max(0, (t.postponeCount || 1) - 1); } }); persist(); });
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
        plan.forEach(x => { const t = S.get(x.id); if (t) { t.due = x.to; t.postponeCount = (t.postponeCount || 0) + 1; t.updatedAt = now().toISOString(); } });
        persist();
        undoBar('رُحّلت ' + plan.length + ' مهمة متبقية لبكرة', () => { plan.forEach(x => { const t = S.get(x.id); if (t) { t.due = x.from; t.postponeCount = Math.max(0, (t.postponeCount || 1) - 1); } }); persist(); });
      } break;
      case 'taskFilter': ui.taskFilter = el.dataset.v; render(); break;
      case 'dictate': dictate(el.dataset.for, el); break;
      case 'toggle': {
        const t = S.get(id); if (!t) break;
        const rowEl = el.closest('.task');
        if (!t.completed && rowEl) { rowEl.classList.add('completing'); setTimeout(() => S.toggle(t), 280); } else S.toggle(t);
      } break;
      case 'addTask': openTaskPage(); break;
      case 'taskBack': taskBack(); break;
      case 'taskDetails': ui.taskDetailsOpen = !ui.taskDetailsOpen; render(); scheduleAutoAdd(); break;
      case 'taskRec': { const d = ui.editDraft; takeRec(d); if (d.recurrence !== el.dataset.v) Object.assign(d, { recurrence: el.dataset.v, recEvery: 1, recDays: null, recLast: false }); render(); scheduleAutoAdd(); } break;
      case 'recDay': { const d = ui.editDraft; takeRec(d); const k = +el.dataset.v, cur = Recurrence.days(Recurrence.of(d)) || [effDueOf(d).getDay()];
        const next = cur.includes(k) ? cur.filter(x => x !== k) : [...cur, k]; if (next.length) d.recDays = next.sort((a, b) => a - b); render(); } break;
      case 'recLast': { const d = ui.editDraft; takeRec(d); d.recLast = el.dataset.v === '1'; render(); } break;
      case 'quickAddDay': openTaskPage(ui.calSel); break;
      case 'onbNext': if ((ui.onb || 0) < ONB.length - 1) { ui.onb = (ui.onb || 0) + 1; render(); } else { db.settings.onboarded = true; save(); render(); } break;
      case 'onbSkip': db.settings.onboarded = true; save(); render(); break;
      case 'edit': { const t = S.get(id); if (t) openEditor(t); } break;
      case 'new': openEditor(null); break;
      case 'newOnDay': openEditor(null, ui.calSel); break;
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
      case 'palette': db.settings.colorTheme = window.EGOCore.Themes.sanitize(el.dataset.v); save(); applyTheme(); render(); break;
      case 'askNotif': if ('Notification' in window) Notification.requestPermission().then(() => render()); break;
      case 'testNotif': notify('EGO FOCUS', 'هذا تنبيه تجريبي — التنبيهات تعمل.'); break;
      case 'pushOn': Push.enable(); break;
      case 'icsOn': Cal.enable(); break;
      case 'icsOff': Cal.disable(); break;
      case 'icsCopy': { const v = Cal.url(); if (navigator.clipboard) navigator.clipboard.writeText(v).then(() => toast('نُسخ رابط التقويم.')).catch(() => prompt('انسخ الرابط:', v)); else prompt('انسخ الرابط:', v); } break;
      case 'pushOff': Push.disable(); break;
      case 'pushTest': Push.test(); break;
      case 'pushTestLater': Push.testLater(); break;
      case 'pushTestDelayed': Push.testDelayed(); break;
      case 'export': exportData(); break;
      case 'exportEnc': exportEncrypted(); break;
      case 'backupLater': db.settings.backupRemindDismissedAt = now().toISOString(); save(); render(); break;
      case 'copyLink': { const v = el.dataset.v; if (navigator.clipboard) navigator.clipboard.writeText(v).then(() => toast('نُسخ الرابط.')).catch(() => prompt('انسخ الرابط:', v)); else prompt('انسخ الرابط:', v); } break;
      case 'import': document.getElementById('importFile')?.click(); break;
      case 'prio': ui.editDraft.priority = el.dataset.v; ui.editDraft.manualPrio = true; render(); scheduleAutoAdd(); break;
      case 'quickDate': { const cur = effDueOf(ui.editDraft), day = D.addDays(D.startOfDay(now()), +el.dataset.d); ui.editDraft.due = D.atTime(day, cur.getHours(), cur.getMinutes()); ui.editDraft.manualDue = true; render(); scheduleAutoAdd(); } break;
      case 'smartDate': { const x = SMART[el.dataset.v] && SMART[el.dataset.v](now()); if (!x || !ui.editDraft) break; ui.editDraft.due = x; ui.editDraft.manualDue = true; render(); scheduleAutoAdd(); break; }
      case 'saveTask': saveCurrentTask(false); break;
      case 'voiceStart': { if (ui.page) ui.page.voice = false; el.remove(); dictate('editTitle', document.querySelector('.task-title-mic .mic-mini')); } break;
      case 'nameLater': db.settings.nameAsked = true; save(); render(); break;
      case 'textSize': db.settings.textSize = el.dataset.v; save(); render(); break;
      case 'taskTrash': openSheet('taskTrash'); break;
      case 'tipsReset': db.settings.tipsSeen = []; ui.tipShown = null; save(); render(); toast('التلميحات هتظهر تاني.'); break;
      case 'tipOk': db.settings.tipsSeen = [...new Set([...(db.settings.tipsSeen || []), el.dataset.v])]; ui.tipShown = null; save(); render(); break;
      case 'taskTrashRestore': { const x = (db.taskTrash || []).find(y => y.id === el.dataset.id); if (!x) break;
        db.taskTrash = db.taskTrash.filter(y => y !== x);
        const t = Object.assign(x.task, { updatedAt: now().toISOString() });
        if (!db.tasks.some(y => y.id === t.id)) db.tasks.push(t);
        db.events.push(...(x.events || []).filter(e => !db.events.some(f => f.id === e.id))); persist(); toast('رجعت «' + t.title + '»'); break; }
      case 'taskTrashKill': { const x = (db.taskTrash || []).find(y => y.id === el.dataset.id); if (!x) break;
        killTrash([x], '«' + x.task.title + '» اتحذفت نهائياً'); break; }
      case 'taskTrashEmpty': { const gone = (db.taskTrash || []).slice(); if (!gone.length) break;
        killTrash(gone, 'اتفرّغت المحذوفات (' + gone.length + ')'); break; }
      case 'planOne': { const t = S.get(el.dataset.id), v = el.dataset.v; if (!t) break;
        if (v === 'done') S.toggleUndo(t); else if (v === 'delete') S.remove(t); else S.postponeTo(t, planDate(t, v), v === 'today' ? 'النهارده' : 'بكرة');
        if (!window.EGOCore.DayPlan.leftovers(db.tasks, now()).length) { ui.sheet = null; render(); } break; }
      case 'planAll': { const v = el.dataset.v, list = window.EGOCore.DayPlan.leftovers(db.tasks, now());
        const snap = list.map(t => [t, t.due, t.postponeCount || 0]);
        list.forEach(t => { const to = planDate(t, v); if (to > due(t)) t.postponeCount = (t.postponeCount || 0) + 1; t.due = to.toISOString(); t.updatedAt = now().toISOString(); });
        ui.sheet = null; persist();
        undoBar((v === 'today' ? 'اتنقلوا للنهارده: ' : 'اتنقلوا لبكرة: ') + list.length + ' مهام', () => { snap.forEach(([t, d, c]) => { t.due = d; t.postponeCount = c; }); persist(); }); break; }
      case 'tplUse': { const tpl = (db.templates || []).find(x => x.id === el.dataset.id), d = ui.editDraft, inp = document.getElementById('editTitle'); if (!tpl || !d || !inp) break;
        d.tplPick = tpl.id; inp.value = tpl.title; if (ui.page) ui.page.voice = false;
        document.querySelector('.tpl-chips')?.remove(); document.querySelector('.voice-start')?.remove();
        inp.dispatchEvent(new Event('input', { bubbles: true })); inp.focus(); break; }
      case 'cmdPick': { const d = ui.editDraft; if (d) { d.cmdPick = el.dataset.id; updateDueRow(); } } break;
      case 'cmdAsNew': { const d = ui.editDraft; if (d) { d.cmd = null; d.parsed = d.title.trim().length > 3 ? parseQuick(d.title) : null; d.noCmdFor = d.title; updateDueRow(); } } break;
      case 'actDo': { const t = S.get(ui.actTask), a = el.dataset.a; ui.sheet = null; ui.actTask = null; render(); taskAct(t, a); break; }
      case 'ppPick': { const t = S.get(el.dataset.id), o = t && postponeOpts(t).find(x => x.id === el.dataset.o); ui.sheet = null; ui.actTask = null; render(); if (o) S.postponeTo(t, o.date, o.label); break; }
      case 'nextDone': { const t = S.get(el.dataset.id); if (t) S.toggleUndo(t); break; }
      case 'nextLater': openTaskActs(S.get(el.dataset.id), 'postpone'); break;
      case 'autoCancel': autoCancelled = true; cancelAutoAdd(); break;
      case 'sheetToggle': { const t = S.get(ui.editId); if (t) { closeTaskPage(); S.toggle(t); } } break;
      case 'delete': { const t = S.get(ui.editId); if (t) { closeTaskPage(); S.remove(t); } } break;
      case 'conflictMove': { const d = ui.editDraft; if (d) { d.due = D.addMinutes(effDueOf(d), 60); d.manualDue = true; render(); scheduleAutoAdd(); } } break;
      case 'dupAnyway': if (ui.editDraft) { ui.editDraft.dupDismissedFor = id; updateDueRow(); scheduleAutoAdd(); } break;
      case 'dupOpen': { const t = S.get(id); if (t) openEditor(t); } break;
      case 'subToggle': { const d = ui.editDraft, sub = d && d.subtasks.find(x => x.id === id); if (sub) { sub.done = !sub.done; render(); } } break;
      case 'subDel': { const d = ui.editDraft; if (d) { d.subtasks = d.subtasks.filter(x => x.id !== id); render(); } } break;
      case 'subAdd': { const d = ui.editDraft, inp = document.getElementById('subInput');
        if (d && inp && inp.value.trim()) { d.subtasks.push({ id: uid(), title: inp.value.trim(), done: false }); render();
          document.getElementById('subInput')?.focus(); } } break;
      case 'taskPhoto': document.getElementById('taskPhotoFile')?.click(); break;
      case 'fileAdd': document.getElementById('taskFiles')?.click(); break;
      case 'fileOpen': { const f = (ui.editDraft?.files || []).find(x => x.id === id); if (f) openFile(f); } break;
      case 'fileDel': { const d = ui.editDraft; if (d) { d.files = d.files.filter(x => x.id !== id); render(); } } break;
      case 'taskPhotoView': { const d = ui.editDraft;
        if (d && d.pendingPhoto) { const u = URL.createObjectURL(d.pendingPhoto);
          document.querySelector('.photo-view')?.remove();
          const v = document.createElement('div'); v.className = 'photo-view';
          v.innerHTML = `<img src="${u}" alt="صورة مرفقة"><button aria-label="إغلاق">✕</button>`;
          v.onclick = () => v.remove(); document.body.appendChild(v);
        } else if (d && d.photoId) viewPhoto(d.photoId); } break;
      case 'taskPhotoDel': { const d = ui.editDraft; if (d) { d.pendingPhoto = null; d.removePhoto = true; d.photoId = null; render(); } } break;
      case 'taskShare': { const d = ui.editDraft, t = ui.editId && S.get(ui.editId);
        const x = t || (d && { title: d.parsed ? d.parsed.title : d.title, due: effDueOf(d), priority: d.priority,
          ...effRec(d), details: d.details, notes: d.notes,
          subtasks: d.parsedSubtasks ? d.parsedSubtasks.map(y => ({ title: y, done: false })) : d.subtasks });
        if (x && x.title.trim()) shareText(x.title, taskShareText(x)); } break;
      case 'tplSave': { const d = ui.editDraft; if (!d) break;
        const src = { title: d.parsed ? d.parsed.title : d.title, details: d.details, notes: d.notes,
          due: effDueOf(d), priority: d.priority, category: d.category, ...effRec(d),
          offsets: d.remOn ? d.offsets : [],
          subtasks: d.parsedSubtasks ? d.parsedSubtasks.map(y => ({ id: uid(), title: y, done: false })) : d.subtasks };
        const tpl = window.EGOCore.Ideas.templateFromTask(src, uid());
        if (tpl) { db.templates = [tpl, ...(db.templates || [])].slice(0, 30); save(); toast('اتحفظ قالب «' + tpl.name + '» — هتلاقيه في تبويب المهام.'); } } break;
      case 'tplAdd': { const tpl = (db.templates || []).find(x => x.id === id); if (!tpl) break;
        const day = D.addDays(D.startOfDay(now()), +el.dataset.d || 0);
        const added = S.add(window.EGOCore.Ideas.instantiateTemplate(tpl, day, now()));
        if (added) undoBar('اتضافت «' + added.title + '» من القالب', () => { db.tasks = db.tasks.filter(x => x.id !== added.id); persist(); }); } break;
      case 'tplDel': { const tpl = (db.templates || []).find(x => x.id === id);
        db.templates = (db.templates || []).filter(x => x.id !== id); save(); render();
        if (tpl) undoBar('حُذف قالب «' + tpl.name + '»', () => { db.templates.push(tpl); save(); render(); }); } break;
      default: if (EXT.acts[act]) EXT.acts[act](el, e);
    }
  });

  document.addEventListener('keydown', e => {
    if (e.key !== 'Enter') return;
    if (e.target.id === 'editTitle') { e.preventDefault(); document.getElementById('saveBtn')?.click(); }
    if (e.target.id === 'subInput') { e.preventDefault(); document.querySelector('[data-act="subAdd"]')?.click(); }
  });
  document.addEventListener('compositionstart', e => { if (e.target.id === 'editTitle') { composingTitle = true; cancelAutoAdd(); } });
  document.addEventListener('compositionend', e => { if (e.target.id === 'editTitle') { composingTitle = false; scheduleAutoAdd(); } });
  document.addEventListener('input', e => {
    const el = e.target;
    if (el.id === 'editTitle' && el.value.trim()) document.querySelector('.task-page .tpl-chips')?.remove();
    if (el.id === 'homeSearch') { ui.homeSearch = el.value; const r = document.getElementById('homeSearchResults'); if (r) r.innerHTML = searchResultsHtml(); return; }
    if (el.dataset.actInput === 'taskSearch') { ui.taskSearch = el.value; const pos = el.selectionStart; render(); const n = document.querySelector('[data-act-input="taskSearch"]'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (err) {} } return; }
    if (el.dataset.actInput === 'search') { ui.search = el.value; const list = document.getElementById('allList'); if (list) { const html = sheetAll(); const tmp = document.createElement('div'); tmp.innerHTML = html; list.innerHTML = tmp.querySelector('#allList').innerHTML; } return; }
    if (el.dataset.f && ui.editDraft) {
      const f = el.dataset.f, d = ui.editDraft;
      if (f === 'title' || f === 'details' || f === 'notes') {
        d[f] = el.value;
        if (f === 'title') {
          autosizeTitle(el);
          document.getElementById('saveBtn').disabled = !el.value.trim();
          // A date/time mentioned in the title is understood live (typing
          // or keyboard dictation), in add and edit alike; the preview
          // chip and the due row show it before saving. A manual due
          // choice (اليوم/غداً/picker) still wins over the parsed date.
          if (el.value.trim().length > 3) applyTitleParse(d, el.value); else { d.parsed = null; d.parsedMulti = null; d.parsedSubtasks = null; }
          updateDueRow();
          scheduleAutoAdd();
        }
      }
      return;
    }
  });

  document.addEventListener('submit', e => {
    if (e.target.dataset.form !== 'name') return;
    e.preventDefault();
    const v = (document.getElementById('nameAsk')?.value || '').trim().slice(0, 30);
    if (!v) return;
    db.settings.userName = v; db.settings.nameAsked = true; save(); render();
  });
  document.addEventListener('change', e => {
    const el = e.target;
    if (el.dataset.set) {
      const k = el.dataset.set, s = db.settings;
      if (k === 'autoAddMode') { s.autoAddAfterDictation = el.value !== '0'; if (el.value !== '0') s.autoAddDelay = +el.value; save(); render(); return; }
      s[k] = el.type === 'checkbox' ? el.checked : (k === 'defaultReminder' || k === 'reviewDay' ? +el.value : el.value);
      save(); render(); Push.sync();
      if (k === 'remindersEnabled' && el.checked && !s.pushEnabled) maybeAskNotifications({ offsets: [0] });
      return;
    }
    if (el.id === 'importFile') { importData(el.files[0]); el.value = ''; return; }
    if (el.id === 'taskFiles') {
      const list = [...el.files]; el.value = ''; const d = ui.editDraft; if (!d) return;
      (async () => {
        for (const f of list) {
          if (f.size > Files.MAX) { toast('«' + f.name + '» أكبر من 20 م.ب — اختار ملف أصغر.'); continue; }
          const id = uid();
          try { await Files.put(id, f); } catch (e) { toast('تعذر حفظ «' + f.name + '» على الجهاز — المساحة؟'); continue; }
          d.files = [...(d.files || []), { id, name: f.name || 'ملف', type: f.type || '', size: f.size, at: now().toISOString() }];
          d.addedFiles = [...(d.addedFiles || []), id];
        }
        if (ui.editDraft === d) render();
      })();
      return;
    }
    if (el.id === 'taskPhotoFile') { const f = el.files[0]; el.value = '';
      if (f && ui.editDraft) Photos.compress(f).then(blob => { ui.editDraft.pendingPhoto = blob; ui.editDraft.removePhoto = false; render(); })
        .catch(() => toast('تعذر قراءة الصورة.'));
      return; }
    if (el.dataset.f && ui.editDraft) {
      const f = el.dataset.f, d = ui.editDraft;
      if (f === 'due') { const v = fromLocalInput(el.value); if (v) { d.due = v; d.manualDue = true; } render(); }
      else if (f === 'category') { d.category = el.value; d.manualCat = true; render(); }
      else if (f === 'project') { d.projectId = el.value || null; }
      else if (f === 'recEvery') { takeRec(d); d.recEvery = +el.value || 1; render(); }
      else if (f === 'recDay') {
        // 5.7.14: pick the day of the month; the task moves to its next such day (same time).
        const n = +el.value; if (!n) return;
        takeRec(d); d.recLast = false;
        const base = effDueOf(d), at = (y, m) => new Date(y, m, Math.min(n, new Date(y, m + 1, 0).getDate()), base.getHours(), base.getMinutes());
        let next = at(base.getFullYear(), base.getMonth());
        if (next < now()) next = at(base.getFullYear(), base.getMonth() + 1);
        d.due = next; d.manualDue = true; render();
      }
      else if (f === 'remOn') { d.remOn = el.checked; d.manualRemind = true; if (d.remOn && !d.offsets.length) d.offsets = [0]; render(); }
      return;
    }
    if (el.dataset.off != null && ui.editDraft) {
      const o = +el.dataset.off, set = new Set(ui.editDraft.offsets);
      el.checked ? set.add(o) : set.delete(o); ui.editDraft.offsets = [...set].sort((a, b) => a - b); ui.editDraft.manualRemind = true; return;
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
  // Backups include attached photos (IndexedDB blobs as data URLs) so a
  // restore brings everything back; if photos cannot be read the backup
  // still exports and says so.
  async function plainBackupText() {
    let photos = {};
    try {
      const all = await Photos.all();
      for (const [id, blob] of Object.entries(all)) photos[id] = await Photos.blobToDataUrl(blob);
    } catch (e) { photos = {}; toast('تعذر قراءة الصور — النسخة بدون صور.'); }
    let files = {};
    try { for (const id of Files.referenced()) { const b = await Files.get(id); if (b) files[id] = await Photos.blobToDataUrl(b); } }
    catch (e) { files = {}; toast('تعذر قراءة المرفقات — النسخة بدون مرفقات.'); }
    return JSON.stringify({ app: 'EGO FOCUS', version: 1, exportedAt: new Date().toISOString(), data: db, photos, files }, null, 2);
  }
  async function exportData() {
    shareBackup(await plainBackupText(), 'EGO-FOCUS-backup-' + toLocalInput(now()).slice(0, 10) + '.json');
  }
  async function exportEncrypted() {
    const pw = prompt('اختر كلمة سر للنسخة الاحتياطية المشفرة (لن تُحفظ عندنا):');
    if (!pw) return;
    if (pw.length < 6) { toast('كلمة السر قصيرة — 6 أحرف على الأقل.'); return; }
    if (prompt('أعد كتابة كلمة السر للتأكيد:') !== pw) { toast('كلمتا السر غير متطابقتين.'); return; }
    try {
      const enc = await window.EGOCore.Backup.encrypt(await plainBackupText(), pw);
      shareBackup(JSON.stringify(enc, null, 2), 'EGO-FOCUS-backup-encrypted-' + toLocalInput(now()).slice(0, 10) + '.json');
      toast('حُفظت النسخة المشفرة. احتفظ بكلمة السر في مكان آمن.');
    } catch (e) { toast('تعذر التشفير في هذا المتصفح.'); }
  }
  async function restoreBackup(j) {
    const d = j.data || j;
    if (!Array.isArray(d.tasks)) throw new Error('bad');
    const nFocus = window.EGOCore.Focus.sanitize(d.focusSessions).length;
    const nPhotos = j.photos ? Object.keys(j.photos).length : 0;
    if (!confirm(`استبدال البيانات الحالية بـ ${d.tasks.length} مهمة${nFocus ? ' و' + nFocus + ' جلسة تركيز' : ''}${nPhotos ? ' و' + nPhotos + ' صورة' : ''} من النسخة الاحتياطية؟`)) return;
    const mine = { deviceId: db.settings.deviceId, pushEnabled: db.settings.pushEnabled };
    db = Object.assign(JSON.parse(JSON.stringify(defaults)), d); db.settings = Object.assign({}, defaults.settings, d.settings || {}, mine); // push id belongs to this device
    db.focusSessions = window.EGOCore.Focus.sanitize(d.focusSessions);
    db.templates = window.EGOCore.Ideas.sanitizeTemplates(db.templates);
    db.tasks.forEach(t => { t.subtasks = window.EGOCore.Ideas.sanitizeSubtasks(t.subtasks); });
    db.settings.colorTheme = window.EGOCore.Themes.sanitize(db.settings.colorTheme);
    if (j.photos) {
      try {
        const old = await Photos.all();
        for (const id of Object.keys(old)) await Photos.del(id);
        for (const [id, u] of Object.entries(j.photos)) await Photos.put(id, await Photos.dataUrlToBlob(u));
      } catch (e) { toast('استُعيدت البيانات، لكن تعذر استعادة الصور.'); }
    }
    if (j.files) {
      try { for (const [id, u] of Object.entries(j.files)) await Files.put(id, await Photos.dataUrlToBlob(u)); }
      catch (e) { toast('استُعيدت البيانات، لكن تعذر استعادة بعض المرفقات.'); }
    }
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

  // ---------- Swipe: circle = complete/reopen, right = delete, left = postpone (reopen if done), all with undo ----------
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
    const p = Math.min(1, Math.abs(sw.dx) / window.EGOCore.Swipe.THRESHOLD);
    sw.wrap.style.setProperty('--swipe-p', p.toFixed(3));
    const armed = Math.abs(sw.dx) > window.EGOCore.Swipe.THRESHOLD;
    if (armed && !sw.armed) { try { navigator.vibrate && navigator.vibrate(12); } catch (err) {} }
    sw.armed = armed; sw.wrap.classList.toggle('armed', armed);
  }, { passive: true });
  document.addEventListener('touchend', () => {
    if (!sw) return; const { wrap, row, dx, active } = sw; sw = null;
    if (!active) return; swallowClick = true; setTimeout(() => { swallowClick = false; }, 350);
    row.classList.remove('dragging'); wrap.classList.remove('armed'); wrap.style.removeProperty('--swipe-p');
    if (wrap.dataset.swipeNote && EXT.swipe.note) {
      if (Math.abs(dx) > 90) { row.style.transform = `translateX(${dx > 0 ? 110 : -110}%)`; row.style.opacity = '0'; setTimeout(() => EXT.swipe.note(wrap.dataset.swipeNote, dx > 0 ? 'right' : 'left'), 220); }
      else { row.style.transform = ''; setTimeout(() => wrap.classList.remove('left', 'right'), 300); }
      return;
    }
    const t = S.get(wrap.dataset.swipe);
    const act = t && window.EGOCore.Swipe.action(dx, t.completed);
    if (act === 'delete') { row.style.transform = 'translateX(110%)'; row.style.opacity = '0'; setTimeout(() => S.remove(t), 220); }
    else if (act === 'postpone') { row.style.transform = ''; setTimeout(() => { wrap.classList.remove('left', 'right'); openTaskActs(t, 'postpone'); }, 200); }
    else if (act === 'reopen') { row.style.transform = 'translateX(-110%)'; setTimeout(() => S.toggleUndo(t), 220); }
    else { row.style.transform = ''; setTimeout(() => wrap.classList.remove('left', 'right'), 300); }
  });
  document.addEventListener('click', e => { if (swallowClick) { e.stopPropagation(); e.preventDefault(); } }, true);

  // ---------- Hidden date pickers (5.5.1) ----------
  // The «موعد…» chip and «اختيار يوم» lay an invisible date input over a
  // button. On phones a tap opens the picker; on PC browsers a click only
  // focuses the invisible text, so nothing seems to happen. Open it directly.
  document.addEventListener('click', e => {
    const lab = e.target.closest('.task-due-chip, .pp-day'); if (!lab) return;
    const inp = lab.querySelector('input'); if (!inp || typeof inp.showPicker !== 'function') return;
    e.preventDefault();
    try { inp.showPicker(); } catch (err) { inp.focus(); }
  });

  // ---------- Long-press on a task row (touch) → actions sheet ----------
  let lp = null;
  const lpCancel = () => { if (lp) { clearTimeout(lp.timer); lp.row.classList.remove('pressing'); lp = null; } };
  document.addEventListener('touchstart', e => {
    lpCancel();
    const row = e.target.closest('.task[data-id]');
    if (!row || e.touches.length > 1 || e.target.closest('.check, .star-btn, button.sub-toggle')) return;
    const p = e.touches[0];
    lp = { row, x: p.clientX, y: p.clientY, timer: setTimeout(() => {
      const t = S.get(row.dataset.id); lpCancel(); if (!t) return;
      sw = null; swallowClick = true; setTimeout(() => { swallowClick = false; }, 450);
      try { navigator.vibrate && navigator.vibrate(18); } catch (err) {}
      openTaskActs(t);
    }, 480) };
    row.classList.add('pressing');
  }, { passive: true });
  document.addEventListener('touchmove', e => { if (lp) { const p = e.touches[0]; if (Math.abs(p.clientX - lp.x) > 8 || Math.abs(p.clientY - lp.y) > 8) lpCancel(); } }, { passive: true });
  document.addEventListener('touchend', lpCancel, { passive: true });
  document.addEventListener('touchcancel', lpCancel, { passive: true });
  window.addEventListener('scroll', lpCancel, { passive: true, capture: true });
  document.addEventListener('change', e => {
    const id = e.target.dataset && e.target.dataset.ppDay; if (!id || !e.target.value) return;
    const t = S.get(id); if (!t) return;
    const [y, m, dd] = e.target.value.split('-').map(Number);
    const to = window.EGOCore.Postpone.onDay(due(t), new Date(y, m - 1, dd));
    closeCtx(); ui.sheet = null; ui.actTask = null; render(); S.postponeTo(t, to);
  });

  // ---------- Keyboard shortcuts (desktop) ----------
  document.addEventListener('keydown', e => {
    if (e.isComposing) return;
    if (e.key === 'Escape') {
      if (document.querySelector('.ctx')) { closeCtx(); return; }
      if (document.querySelector('.photo-view')) { document.querySelector('.photo-view').remove(); return; }
      if (document.querySelector('.peek')) { document.querySelector('.peek').remove(); return; }
      if (ui.sheet) { closeSheet(); return; }
      if (ui.page && ui.page.type === 'task') { taskBack(); return; }
      if (ui.page && EXT.acts.noteBack) { EXT.acts.noteBack(); return; }
      if (ui.homeSearchOpen) { ui.homeSearchOpen = false; ui.homeSearch = ''; render(); }
      return;
    }
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && ui.page) {
      e.preventDefault();
      if (ui.page.type === 'task') document.getElementById('saveBtn')?.click(); else if (EXT.acts.noteBack) EXT.acts.noteBack();
      return;
    }
    if (e.metaKey || e.ctrlKey || e.altKey || ui.sheet || !db.settings.onboarded) return;
    if (e.target.closest && e.target.closest('input, textarea, select, [contenteditable="true"]')) return;
    if (e.key === '?' || (e.code === 'Slash' && e.shiftKey)) { e.preventDefault(); openSheet('shortcuts'); return; }
    if (e.code === 'KeyN') { e.preventDefault(); if (ui.tab === 'notes' && EXT.acts.noteNew) { if (closeAnyPage()) EXT.acts.noteNew(); } else openTaskPage(ui.tab === 'calendar' ? ui.calSel : null); return; }
    if (e.code === 'Slash') {
      e.preventDefault();
      if (ui.tab === 'notes' && !ui.page) { document.getElementById('notesSearch')?.focus(); return; }
      if (!closeAnyPage()) return;
      ui.tab = 'home'; ui.homeSearchOpen = true; render(); document.getElementById('homeSearch')?.focus(); return;
    }
    const digit = /^Digit([1-9])$/.exec(e.code);
    if (digit && layout() !== 'phone' && ui.sideTabs) {
      const tab = ui.sideTabs[+digit[1] - 1]; if (!tab || !closeAnyPage()) return;
      e.preventDefault(); ui.tab = tab; window.scrollTo(0, 0); render();
    }
  });

  // ---------- Right-click menu on task rows (mouse) ----------
  let ctxAt = 0;
  function closeCtx() { document.querySelector('.ctx')?.remove(); }
  document.addEventListener('contextmenu', e => {
    const row = e.target.closest('.task[data-id]');
    if (!row) return;
    if (!matchMedia('(pointer: fine)').matches) { e.preventDefault(); return; }
    const t = S.get(row.dataset.id); if (!t) return;
    e.preventDefault(); closeCtx(); ctxAt = Date.now();
    const inTop3 = db.settings.top3 && db.settings.top3.ids.includes(t.id);
    const el = document.createElement('div'); el.className = 'ctx'; el.setAttribute('role', 'menu');
    el.innerHTML = `<button data-ctx="open">${icon('list')} فتح</button>
      <button data-ctx="toggle">${icon('check')} ${t.completed ? 'إعادة فتح' : 'تم التنفيذ'}</button>
      <div class="ctx-sub">${icon('clock')} ${t.completed ? 'إعادة جدولة' : 'تأجيل'}</div>
      <div class="ctx-pp">${postponeOpts(t).map(o => `<button data-ctx="pp" data-o="${o.id}" title="${esc(Format.arabicDateTime(o.date))}">${o.label}</button>`).join('')}<button data-ctx="ppday">يوم…</button></div>
      ${t.completed ? '' : `<button data-ctx="top3">${icon('star')} ${inTop3 ? 'إزالة من أهم 3' : 'إضافة لأهم 3'}</button>`}
      <button data-ctx="share">${icon('share')} مشاركة كنص</button>
      <button data-ctx="delete" class="danger">${icon('trash')} حذف</button>`;
    document.body.appendChild(el);
    const r = el.getBoundingClientRect();
    el.style.left = Math.min(e.clientX, innerWidth - r.width - 8) + 'px';
    el.style.top = Math.min(e.clientY, innerHeight - r.height - 8) + 'px';
    el.addEventListener('click', ev => {
      const b = ev.target.closest('[data-ctx]'); if (!b) return;
      ev.stopPropagation(); closeCtx();
      const a = b.dataset.ctx;
      if (a === 'pp') { const o = postponeOpts(t).find(x => x.id === b.dataset.o); if (o) S.postponeTo(t, o.date, o.label); }
      else if (a === 'ppday') openTaskActs(t, 'postpone');
      else taskAct(t, a);
    });
  });
  document.addEventListener('click', e => { if (!e.target.closest('.ctx')) closeCtx(); }, true);
  window.addEventListener('scroll', () => { if (Date.now() - ctxAt > 400) closeCtx(); }, true);
  window.addEventListener('resize', closeCtx);
  // Re-render when the window crosses a layout breakpoint.
  [MQ_TAB, MQ_DESK].forEach(mq => mq.addEventListener?.('change', () => render()));

  // ---------- Boot ----------
  load();
  EXT.onSave.push(() => Cal.schedule());
  setTimeout(() => Files.gc(), 4000);
  window.EGO_API = { Format, Cal, Files, openFile, get db() { return db; }, save, persist, render, ui, icon, esc, F, D, S, toast, undoBar, openSheet, closeSheet, pushSync: () => Push.sync(), applyTheme, openTaskPage, openEditor, closeTaskPage, closeAnyPage, isDesk, layout, parseQuick, parsedParts, PRIORITIES, RECURRENCES, addButton, ART, EXT, now, uid, CATEGORIES, label, isStandalone, empty, secHead, taskRow, notify, dictate, stopDictation, micBtn, Photos, viewPhoto, shareText };
  (window.EGO_PLUGINS || []).forEach(fn => fn(window.EGO_API));
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', render);
  render();
  checkReminders();
  setInterval(checkReminders, 20000);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { stopDictation(); EXT.onHidden.forEach(f => f()); Push.flush(); return; }
    EXT.onVisible.forEach(f => f()); render(); checkReminders(); Push.sync();
  });
  Push.sync(); updateBadge(); Cal.schedule(3000);
  // Notification buttons (5.6): apply what was pressed while the app was closed.
  const NQ = {
    open() { return new Promise((res, rej) => { const r = indexedDB.open('egofocus-queue', 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('acts', { autoIncrement: true }); };
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); },
    async meta() { if (!db.settings.pushEnabled || !Push.url()) return; try { const q = await NQ.open(); q.transaction('kv', 'readwrite').objectStore('kv').put({ url: Push.url(), deviceId: Push.deviceId() }, 'push'); } catch (e) {} },
    async drain() {
      let list = [];
      try {
        const q = await NQ.open();
        list = await new Promise(res => { const tx = q.transaction('acts', 'readwrite'), st = tx.objectStore('acts'), r = st.getAll(); r.onsuccess = () => { st.clear(); res(r.result || []); }; r.onerror = () => res([]); });
      } catch (e) { return; }
      let n = 0;
      for (const a of list) {
        const t = S.get(a.id); if (!t) continue;
        if (a.action === 'done') { if (!t.completed) { S.toggle(t); n++; } continue; }
        const to = window.EGOCore.NotifyActions.dateFor(a.action, due(t), new Date(a.at)); if (!to) continue;
        if (to > due(t)) t.postponeCount = (t.postponeCount || 0) + 1;
        t.due = to.toISOString(); t.updatedAt = now().toISOString(); n++;
      }
      if (n) { persist(); toast(n === 1 ? 'اتنفذ اللي اخترته من الإشعار.' : 'اتنفذ ' + n + ' اختيارات من الإشعارات.'); Push.sync(); }
    }
  };
  NQ.meta(); NQ.drain();
  if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', e => {
    if (!e.data) return;
    if (e.data.type === 'EGO_TASK_ACTION') NQ.drain();
    if (e.data.type === 'EGO_OPEN_TASK') { const t = S.get(e.data.id); if (t) openEditor(t); }
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { NQ.drain(); setTimeout(maybePlan, 400); } });
  const startTask = new URLSearchParams(location.search).get('task');
  if (startTask && S.get(startTask)) openEditor(S.get(startTask));
  else setTimeout(maybePlan, 600);
  // 5.11: opening screen (first open of the day) — greeting + today's summary,
  // then it slides up. A tap skips it.
  (function openingScreen() {
    const sp = document.getElementById('splash'); if (!sp) return;
    if (document.documentElement.classList.contains('no-splash')) { sp.remove(); return; }
    try {
      const n = now(), today = S.todayOpen().length, late = S.overdue().length;
      const cnt = k => k === 1 ? 'مهمة واحدة' : k === 2 ? 'مهمتين' : k <= 10 ? k + ' مهام' : k + ' مهمة';
      document.getElementById('spHello').textContent = window.EGOCore.Greeting.title(n, db.settings.userName);
      document.getElementById('spSum').innerHTML = today || late
        ? (today ? 'عندك ' + cnt(today) + ' النهارده' : 'مفيش مهام جديدة النهارده') + (late ? ' · <i>' + (late === 1 ? 'واحدة متأخرة' : late + ' متأخرة') + '</i>' : '')
        : 'يومك فاضي — ضيف أهم حاجة عايز تخلّصها';
    } catch (e) { /* the greeting is a nicety; never block opening */ }
    const leave = () => { if (sp.classList.contains('out')) return; sp.classList.add('out'); setTimeout(() => sp.remove(), 550); };
    sp.addEventListener('click', leave);
    setTimeout(leave, Math.max(0, 2100 - performance.now()));
  })();
  const startTab = new URLSearchParams(location.search).get('tab');
  if (startTab) { ui.tab = ['home', 'tasks', 'calendar', 'notes', 'settings', 'reports'].includes(startTab) ? startTab : 'tasks'; render(); } // old ?tab=focus/reports links land on tasks
  const startAction = window.EGOCore.DeepLink.parse(location.search);
  if (startAction === 'today') { ui.tab = 'home'; render(); }
  else if (startAction === 'add-task') { ui.tab = 'tasks'; render(); openTaskPage(); }
  else if (startAction === 'voice-task' || (!startAction && !startTab && db.settings.startScreen === 'voice' && db.settings.onboarded)) openVoiceTask();
  else if (startAction === 'add-note') { ui.tab = 'notes'; render(); if (EXT.acts.noteNew) EXT.acts.noteNew(); }
  else if (startAction === 'projects') { if (EXT.views.projects) ui.tab = 'projects'; render(); }
  else if (startAction === 'search') { render(); setTimeout(() => window.__egoDesk && window.__egoDesk.openPalette(), 50); }
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (!refreshing) { refreshing = true; location.reload(); } });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
      const offer = worker => {
        if (!worker || !navigator.serviceWorker.controller) return;
        // 5.7.10: right after opening (nothing typed yet) take the update at
        // once — an old background worker is what shows your notifications.
        if (performance.now() < 8000 && !ui.page && !ui.sheet) { worker.postMessage({ type: 'SKIP_WAITING' }); return; }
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
