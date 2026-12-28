/* EGO FOCUS — desktop power features (4.2).
   Only active on the desktop layout (or with a keyboard / mouse): the phone
   layout is untouched. Ctrl+K command palette, inline quick add, multi-select
   with a bulk bar, drag & drop onto calendar days, week view, resizable detail
   panel, collapsible sidebar and a yearly completion map in reports. */
(window.EGO_PLUGINS = window.EGO_PLUGINS || []).push(function (A) {
  'use strict';
  const { ui, esc, EXT, D, S, F } = A;
  const C = window.EGOCore;
  const icon = A.icon;
  const UKEY = 'egofocus.ui.desktop'; // device-local layout preferences
  let pref = {};
  try { pref = JSON.parse(localStorage.getItem(UKEY) || '{}') || {}; } catch (e) { pref = {}; }
  const savePref = () => { try { localStorage.setItem(UKEY, JSON.stringify(pref)); } catch (e) { /* full */ } };
  const desk = () => A.layout() === 'desk';
  const due = t => new Date(t.due);
  ui.picked = [];
  ui.calView = pref.calView === 'week' ? 'week' : 'month';
  // Fire one of the app's own actions as if its button were clicked.
  function fire(act, data) {
    const b = document.createElement('button'); b.dataset.act = act;
    Object.assign(b.dataset, data || {}); b.hidden = true;
    document.body.appendChild(b); b.click(); b.remove();
  }

  // ---------- Layout preferences: panel width, collapsed sidebar ----------
  function applyPrefs() {
    const b = document.body;
    if (pref.panelW) b.style.setProperty('--panel-w', pref.panelW + 'px'); else b.style.removeProperty('--panel-w');
    b.classList.toggle('sb-mini', !!pref.sbMini);
  }
  applyPrefs();
  function toggleSidebar() { pref.sbMini = !pref.sbMini; savePref(); applyPrefs(); }
  EXT.sidebarExtra.push(() => `<button class="sb-collapse" data-act="sbToggle" title="${pref.sbMini ? 'فتح القائمة' : 'طي القائمة'} (Ctrl+\\)" aria-label="${pref.sbMini ? 'فتح القائمة' : 'طي القائمة'}">${icon(pref.sbMini ? 'next' : 'prev')}<span>طي القائمة</span></button>`);

  // Drag the edge of the detail panel to resize it.
  let resizing = null;
  function addResizeHandle() {
    if (!desk()) return;
    const page = document.querySelector('.page'); if (!page || page.querySelector('.panel-resize')) return;
    const h = document.createElement('div'); h.className = 'panel-resize'; h.title = 'اسحب لتغيير العرض'; h.setAttribute('aria-hidden', 'true');
    page.appendChild(h);
  }
  document.addEventListener('mousedown', e => {
    if (!e.target.classList || !e.target.classList.contains('panel-resize')) return;
    e.preventDefault(); resizing = true; document.body.classList.add('resizing');
  });
  document.addEventListener('mousemove', e => {
    if (!resizing) return;
    const sb = parseFloat(getComputedStyle(document.body).getPropertyValue('--sb-w')) || 240;
    const max = Math.max(380, innerWidth - sb - 380);
    pref.panelW = Math.round(Math.min(max, Math.max(340, e.clientX)));
    document.body.style.setProperty('--panel-w', pref.panelW + 'px');
  });
  document.addEventListener('mouseup', () => { if (!resizing) return; resizing = null; document.body.classList.remove('resizing'); savePref(); });
  document.addEventListener('dblclick', e => { if (e.target.classList && e.target.classList.contains('panel-resize')) { delete pref.panelW; savePref(); applyPrefs(); } });

  // ---------- Inline quick add (top of the tasks list) ----------
  function parseLine(text) {
    const def = +A.db.settings.defaultReminder, offs = def >= 0 ? [def] : [];
    const multi = C.Ideas.splitTasks(text, A.now(), offs);
    if (multi) return multi;
    const r = A.parseQuick(text);
    return r ? [r] : null;
  }
  EXT.tasksTop = () => `<div class="inline-add"><span class="ia-plus">${icon('plus')}</span>
    <input id="inlineAdd" autocomplete="off" placeholder="أضف مهمة واكتب موعدها زي «اجتماع بكرة 10 الصبح» ثم Enter" value="${esc(ui.inlineDraft || '')}">
    <div class="ia-hint" id="inlineHint"></div></div>`;
  function inlineHint(text) {
    const el = document.getElementById('inlineHint'); if (!el) return;
    const rs = text.trim().length > 3 ? parseLine(text) : null;
    el.innerHTML = !text.trim() ? '' : rs
      ? rs.map(r => `<span>${icon('calendar')} <b>${esc(r.title)}</b> · ${esc(A.parsedParts(r).join(' · '))}</span>`).join('')
      : `<span>${icon('clock')} هتتضاف بالموعد المقترح: ${esc(C.Format.arabicDateTime(D.suggestedDue(A.now())))}</span>`;
  }
  function addFromText(text) {
    text = (text || '').trim(); if (!text) return [];
    const def = +A.db.settings.defaultReminder, offs = def >= 0 ? [def] : [];
    const rs = parseLine(text) || [{ title: text, date: D.suggestedDue(A.now()), recurrence: 'none', recurrenceExplicit: false, reminderOffsets: offs, reminderExplicit: false, reminderOff: false, priority: null, category: null }];
    const added = rs.map(r => S.add({ title: r.title, due: r.date, priority: r.priority || 'normal', category: r.category || 'work',
      recurrence: r.recurrenceExplicit ? r.recurrence : 'none', recEvery: r.recEvery, recDays: r.recDays, recLast: r.recLast, offsets: r.reminderOff ? [] : (r.reminderExplicit && r.reminderOffsets.length ? r.reminderOffsets : offs) })).filter(Boolean);
    if (added.length) A.undoBar(added.length === 1 ? 'اتضافت «' + added[0].title + '»' : 'اتضافوا ' + added.length + ' مهام', () => {
      const ids = new Set(added.map(t => t.id)); A.db.tasks = A.db.tasks.filter(x => !ids.has(x.id)); A.persist();
    });
    return added;
  }
  document.addEventListener('input', e => { if (e.target.id === 'inlineAdd') { ui.inlineDraft = e.target.value; inlineHint(e.target.value); } });
  document.addEventListener('keydown', e => {
    if (e.target.id !== 'inlineAdd' || e.isComposing) return;
    if (e.key === 'Enter') { e.preventDefault(); const v = e.target.value; ui.inlineDraft = ''; e.target.value = ''; addFromText(v); document.getElementById('inlineAdd')?.focus(); }
    if (e.key === 'Escape') { e.target.value = ''; ui.inlineDraft = ''; inlineHint(''); e.target.blur(); e.stopPropagation(); }
  });

  // ---------- Multi-select + bulk actions ----------
  const visibleIds = () => [...document.querySelectorAll('.view .task[data-id]')].map(x => x.dataset.id).filter((id, i, a) => a.indexOf(id) === i);
  let anchor = null;
  function setPicked(ids) { ui.picked = ids.filter(id => S.get(id)); paintPicked(); }
  function paintPicked() {
    document.querySelectorAll('.task[data-id]').forEach(r => r.classList.toggle('picked', ui.picked.includes(r.dataset.id)));
    let bar = document.querySelector('.bulk-bar');
    if (!ui.picked.length) { bar?.remove(); return; }
    if (!bar) { bar = document.createElement('div'); bar.className = 'bulk-bar'; document.body.appendChild(bar); }
    const allDone = ui.picked.every(id => S.get(id)?.completed);
    bar.innerHTML = `<b>${ui.picked.length} ${ui.picked.length === 1 ? 'مهمة محددة' : 'مهام محددة'}</b>
      <button data-bulk="done">${icon('check')} ${allDone ? 'إعادة فتح' : 'إنجاز'}</button>
      <button data-bulk="today">${icon('sun')} لليوم</button>
      <button data-bulk="tomorrow">${icon('clock')} لبكرة</button>
      <button data-bulk="delete" class="danger">${icon('trash')} حذف</button>
      <button data-bulk="clear" class="ghost" aria-label="إلغاء التحديد">${icon('x')}</button>`;
  }
  // Capture phase: modifier-clicks select instead of opening the task.
  document.addEventListener('click', e => {
    const row = e.target.closest('.task[data-id]');
    if (!row || e.target.closest('.check, .row-acts, .star-btn') || !matchMedia('(pointer: fine)').matches) return;
    const id = row.dataset.id;
    if (e.shiftKey && anchor) {
      const ids = visibleIds(), a = ids.indexOf(anchor), b = ids.indexOf(id);
      if (a >= 0 && b >= 0) { e.preventDefault(); e.stopPropagation(); setPicked([...new Set([...ui.picked, ...ids.slice(Math.min(a, b), Math.max(a, b) + 1)])]); return; }
    }
    if (e.ctrlKey || e.metaKey || e.shiftKey) {
      e.preventDefault(); e.stopPropagation(); anchor = id;
      setPicked(ui.picked.includes(id) ? ui.picked.filter(x => x !== id) : [...ui.picked, id]);
      return;
    }
    if (ui.picked.length) setPicked([]);
    anchor = id;
  }, true);
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-bulk]'); if (!b) return;
    const act = b.dataset.bulk, tasks = ui.picked.map(id => S.get(id)).filter(Boolean);
    if (act === 'clear') { setPicked([]); return; }
    if (!tasks.length) return;
    const snap = tasks.map(t => ({ t, copy: JSON.parse(JSON.stringify(t)) }));
    const events = A.db.events.slice();
    const n = A.now();
    if (act === 'delete') {
      const ids = new Set(tasks.map(t => t.id));
      if (tasks.includes(A.S.get(ui.editId))) A.closeTaskPage();
      A.db.tasks = A.db.tasks.filter(t => !ids.has(t.id)); A.db.events = A.db.events.filter(x => !ids.has(x.taskId));
    } else if (act === 'done') {
      const allDone = tasks.every(t => t.completed);
      tasks.forEach(t => { if (t.completed === allDone) S.toggle(t); });
    } else {
      const day = D.addDays(D.startOfDay(n), act === 'today' ? 0 : 1);
      tasks.forEach(t => { if (t.completed) return; let d = D.atTime(day, due(t).getHours(), due(t).getMinutes()); if (act === 'today' && d <= n) d = D.suggestedDue(n); if (d > due(t)) t.postponeCount = (t.postponeCount || 0) + 1; t.due = d.toISOString(); t.updatedAt = n.toISOString(); });
    }
    const label = { delete: 'حُذفت', done: 'اتحدّثت', today: 'اترحّلت لليوم', tomorrow: 'اتأجّلت لبكرة' }[act];
    ui.picked = []; A.persist(); paintPicked();
    A.undoBar(label + ' ' + tasks.length + (tasks.length === 1 ? ' مهمة' : ' مهام'), () => {
      const ids = new Set(snap.map(x => x.t.id));
      A.db.tasks = A.db.tasks.filter(t => !ids.has(t.id)).concat(snap.map(x => x.copy));
      A.db.events = events; A.persist();
    });
  });

  // ---------- Drag & drop onto calendar days ----------
  let dragIds = null;
  document.addEventListener('dragstart', e => {
    const el = e.target.closest && e.target.closest('[draggable="true"][data-id]'); if (!el) return;
    const id = el.dataset.id;
    dragIds = ui.picked.includes(id) ? ui.picked.slice() : [id];
    e.dataTransfer.effectAllowed = 'move';
    try { e.dataTransfer.setData('text/plain', dragIds.map(x => S.get(x)?.title || '').join('\n')); } catch (err) { /* ok */ }
    document.body.classList.add('dragging-task');
  });
  document.addEventListener('dragend', () => { dragIds = null; document.body.classList.remove('dragging-task'); document.querySelectorAll('.drop-hover').forEach(x => x.classList.remove('drop-hover')); });
  document.addEventListener('dragover', e => {
    const t = dragIds && e.target.closest && e.target.closest('[data-drop-day]'); if (!t) return;
    e.preventDefault(); e.dataTransfer.dropEffect = 'move';
    document.querySelectorAll('.drop-hover').forEach(x => { if (x !== t) x.classList.remove('drop-hover'); });
    t.classList.add('drop-hover');
  });
  document.addEventListener('drop', e => {
    const t = dragIds && e.target.closest && e.target.closest('[data-drop-day]'); if (!t) return;
    e.preventDefault();
    moveTo(dragIds, new Date(+t.dataset.dropDay));
    dragIds = null; document.body.classList.remove('dragging-task');
  });
  function moveTo(ids, day) {
    const tasks = ids.map(id => S.get(id)).filter(t => t && !t.completed);
    if (!tasks.length) return;
    const before = tasks.map(t => [t, t.due, t.anchorDay]);
    tasks.forEach(t => {
      const d = D.atTime(day, due(t).getHours(), due(t).getMinutes());
      t.due = d.toISOString(); if (t.recurrence === 'monthly') t.anchorDay = d.getDate();
      t.updatedAt = A.now().toISOString();
    });
    ui.picked = []; A.persist(); paintPicked();
    A.undoBar((tasks.length === 1 ? '«' + tasks[0].title + '»' : tasks.length + ' مهام') + ' ← ' + F.dayMonth(day), () => {
      before.forEach(([t, d, a]) => { t.due = d; t.anchorDay = a; }); A.persist();
    });
  }

  // ---------- Calendar on desktop: month or week ----------
  const prank = { low: 0, normal: 1, high: 2, urgent: 3 };
  EXT.calendarDesk = function (wds) {
    const n = A.now(), sel = ui.calSel, items = S.itemsOn(sel), isToday = D.sameDay(sel, n);
    const week = ui.calView === 'week';
    const ws = D.startOfWeek(sel);
    const title = week ? `${F.short(ws)} – ${F.short(D.addDays(ws, 6))}` : F.monthYear(ui.calMonth);
    const chip = x => `<span class="bev p-${x.t.priority} ${x.t.completed ? 'done' : ''}" data-act="edit" data-id="${x.t.id}"${x.proj || x.t.completed ? '' : ' draggable="true"'} title="${esc(x.t.title)}">${esc(x.t.title)}</span>`;
    let grid = '';
    if (week) {
      grid = `<div class="week-grid">${Array.from({ length: 7 }, (_, i) => {
        const day = D.addDays(ws, i), its = S.itemsOn(day);
        return `<div class="wk-col ${D.sameDay(day, n) ? 'today' : ''} ${D.sameDay(day, sel) ? 'sel' : ''}" data-drop-day="${day.getTime()}">
          <button class="wk-head" data-act="pick" data-day="${day.getTime()}"><span>${F.wdShort(day)}</span><b>${day.getDate()}</b></button>
          <div class="wk-body">${its.map(x => `<div class="wk-task p-${x.t.priority} ${x.t.completed ? 'done' : ''}" data-act="edit" data-id="${x.t.id}"${x.proj || x.t.completed ? '' : ' draggable="true"'}>
            <span class="wk-time">${x.date.getHours() === 0 && x.date.getMinutes() === 0 ? '—' : F.time(x.date)}</span><span class="wk-title">${esc(x.t.title)}</span></div>`).join('') || '<div class="wk-empty">—</div>'}</div>
          <button class="wk-add" data-act="wkAdd" data-day="${day.getTime()}" aria-label="مهمة يوم ${F.dayMonth(day)}">${icon('plus')}</button></div>`;
      }).join('')}</div>`;
    } else {
      const m = ui.calMonth, first = D.startOfMonth(m), count = D.daysInMonth(m.getFullYear(), m.getMonth());
      let big = '';
      for (let i = 0; i < first.getDay(); i++) big += '<div class="bday empty-day"></div>';
      for (let d = 1; d <= count; d++) {
        const day = new Date(m.getFullYear(), m.getMonth(), d), its = S.itemsOn(day).sort((a, b) => (a.date - b.date) || (prank[b.t.priority] - prank[a.t.priority]));
        const cls = ['bday', D.sameDay(day, n) ? 'today' : '', D.sameDay(day, sel) ? 'sel' : ''].join(' ');
        big += `<div class="${cls}" data-act="pick" data-day="${day.getTime()}" data-drop-day="${day.getTime()}" role="button" tabindex="0" aria-label="${F.fullDate(day)}"><span class="bnum">${d}</span>${its.slice(0, 3).map(chip).join('')}${its.length > 3 ? `<span class="bmore">+${its.length - 3}</span>` : ''}</div>`;
      }
      grid = `<div class="card big-cal"><div class="grid7">${wds.map(x => `<div class="wd">${x}</div>`).join('')}${big}</div></div>`;
    }
    return `<div class="view cal-view-desk ${week ? 'is-week' : ''}"><div class="cal-head"><div class="large-title" style="margin:0">التقويم</div><span class="spacer"></span>
      <div class="seg cal-mode"><button class="${week ? '' : 'on'}" data-act="calMode" data-v="month">شهر</button><button class="${week ? 'on' : ''}" data-act="calMode" data-v="week">أسبوع</button></div>
      <button class="circle-btn" data-act="${week ? 'calWeekPrev' : 'calPrev'}" aria-label="السابق">${icon('prev')}</button><h2>${title}</h2><button class="circle-btn" data-act="${week ? 'calWeekNext' : 'calNext'}" aria-label="التالي">${icon('next')}</button>
      <button class="text-btn" data-act="calToday">اليوم</button></div>
      <p class="subtle small cal-tip">${icon('hour')} اسحب أي مهمة على يوم تاني عشان تغيّر معادها، أو حدد كذا مهمة بـ Ctrl واسحبهم مع بعض.</p>
      <div class="cal-desk">${grid}
      <div class="cal-day">${A.secHead(isToday ? 'مهام اليوم' : F.dayMonth(sel), items.length)}
        <button class="add-page-btn" data-act="quickAddDay">${icon('plus')}<span>مهمة في هذا اليوم</span></button>
        ${items.length ? items.map(x => A.taskRow(x.t, { date: x.date, proj: x.proj, timeOnly: true })).join('') : A.empty('cal', 'يوم بلا مهام', 'أضف مهمة أو اسحب مهمة لهنا.')}
        ${EXT.calendarExtra ? EXT.calendarExtra(sel) : ''}</div></div></div>`;
  };

  // ---------- Reports: yearly completion map ----------
  EXT.reportsExtra = function () {
    const n = A.now(), end = D.startOfDay(n), start = D.addDays(D.startOfWeek(D.addDays(end, -364)), 0);
    const counts = {};
    A.db.events.forEach(e => { const k = D.startOfDay(new Date(e.completedAt)).getTime(); counts[k] = (counts[k] || 0) + 1; });
    const days = []; for (let d = new Date(start); d <= end; d = D.addDays(d, 1)) days.push(d);
    const max = Math.max(1, ...days.map(d => counts[d.getTime()] || 0));
    const total = days.reduce((a, d) => a + (counts[d.getTime()] || 0), 0);
    const active = days.filter(d => counts[d.getTime()]).length;
    let best = null; days.forEach(d => { const c = counts[d.getTime()] || 0; if (c && (!best || c > best[1])) best = [d, c]; });
    const lvl = c => !c ? 0 : Math.min(4, Math.ceil(c / max * 4));
    const months = []; let lastM = -1;
    days.forEach((d, i) => { if (d.getDay() === 0 && d.getMonth() !== lastM) { months.push([Math.floor(i / 7), F.monthYear(d).split(' ')[0]]); lastM = d.getMonth(); } });
    return `<div class="card heat-card" style="margin-top:12px"><div class="row"><b>خريطة الإنجاز — آخر سنة</b><span class="spacer"></span>
        <span class="subtle small">${total} إنجاز · ${active} يوم نشِط${best ? ' · أفضل يوم ' + F.short(best[0]) + ' (' + best[1] + ')' : ''}</span></div>
      <div class="heat-wrap"><div class="heat-months">${months.map(([w, name]) => `<span style="grid-column:${w + 1}">${name}</span>`).join('')}</div>
      <div class="heat">${days.map(d => `<i class="h${lvl(counts[d.getTime()] || 0)}" title="${F.dayMonth(d)}: ${counts[d.getTime()] || 0}"></i>`).join('')}</div></div>
      <div class="heat-legend"><span>أقل</span><i class="h0"></i><i class="h1"></i><i class="h2"></i><i class="h3"></i><i class="h4"></i><span>أكتر</span></div></div>`;
  };

  // ---------- Command palette (Ctrl+K) ----------
  const fold = s => C.normalizeLetters(String(s || '')).toLowerCase();
  function commands() {
    const go = (tab, label, ic) => ({ ic, label: 'اذهب إلى ' + label, run: () => { if (!A.closeAnyPage()) return; ui.tab = tab; A.render(); } });
    const list = [
      { ic: 'plus', label: 'مهمة جديدة', hint: 'N', run: () => A.openTaskPage() },
      { ic: 'book', label: 'ملاحظة جديدة', run: () => { if (!A.closeAnyPage()) return; ui.tab = 'notes'; A.render(); EXT.acts.noteNew && EXT.acts.noteNew(); } },
      go('home', 'الرئيسية', 'home'), go('tasks', 'المهام', 'list'), go('calendar', 'التقويم', 'calendar'), go('notes', 'الملاحظات', 'book'), go('reports', 'التقارير', 'chart'), go('settings', 'الإعدادات', 'gear'),
      { ic: 'sun', label: 'المظهر: فاتح', run: () => fire('theme', { v: 'light' }) },
      { ic: 'sun', label: 'المظهر: داكن', run: () => fire('theme', { v: 'dark' }) },
      { ic: 'sun', label: 'المظهر: حسب النظام', run: () => fire('theme', { v: 'system' }) },
      ...C.Themes.list.map(t => ({ ic: 'grid', label: 'ألوان: ' + t.name, run: () => fire('palette', { v: t.id }) })),
      { ic: 'calendar', label: 'التقويم بالأسبوع', run: () => { ui.calView = 'week'; pref.calView = 'week'; savePref(); ui.tab = 'calendar'; A.render(); } },
      { ic: 'calendar', label: 'التقويم بالشهر', run: () => { ui.calView = 'month'; pref.calView = 'month'; savePref(); ui.tab = 'calendar'; A.render(); } },
      { ic: 'alert', label: 'رحّل المتأخر لليوم', run: () => fire('rescheduleOverdue') },
      { ic: 'list', label: 'مراجعة الأسبوع', run: () => fire('reviewOpen') },
      { ic: 'clock', label: 'رحّل المتبقي لبكرة', run: () => fire('rollRemaining') },
      { ic: 'lock', label: 'نسخة احتياطية مشفرة', run: () => fire('exportEnc') },
      { ic: 'grid', label: 'طي القائمة الجانبية أو فتحها', hint: 'Ctrl+\\', run: toggleSidebar },
      { ic: 'list', label: 'اختصارات لوحة المفاتيح', hint: '?', run: () => A.openSheet('shortcuts') }
    ];
    if (window.__egoSync && window.__egoSync.state()) list.push({ ic: 'repeat', label: 'مزامنة الآن', run: () => window.__egoSync.run() });
    (EXT.paletteExtra || []).forEach(f => { try { list.push(...f()); } catch (e) {} });
    list.splice(8, 0, go('projects', 'المشاريع', 'grid'));
    return list;
  }
  let pal = null;
  function noteSearchList() {
    return (A.db.notes || []).map(x => ({ id: x.id, title: (x.title || '').trim() || (x.locked ? 'ملاحظة مقفلة' : (x.html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'ملاحظة بدون عنوان'),
      locked: !!x.locked, text: x.locked ? '' : (x.html || '').replace(/<[^>]+>/g, ' '), updatedAt: x.updatedAt }));
  }
  function palItems(q) {
    const out = [], t = q.trim();
    if (t) {
      const rs = parseLine(t);
      const add = { ic: 'plus', label: 'إضافة مهمة: ' + (rs ? rs.map(r => r.title).join('، ') : t), sub: rs ? rs.map(r => A.parsedParts(r).join(' · ')).join(' | ') : 'بالموعد المقترح', run: () => addFromText(t) };
      // A date/keyword was understood: adding is the likely intent, so it
      // comes first. Otherwise matches come first and adding is the last option.
      if (rs) out.push(add);
      const r = C.Home.search(A.db.tasks, noteSearchList(), t);
      r.tasks.forEach(x => out.push({ ic: x.completed ? 'check' : 'list', label: x.title, sub: C.Format.arabicDateTime(due(x)), group: 'مهام', run: () => { if (A.closeAnyPage()) { ui.tab = ui.tab === 'notes' ? 'tasks' : ui.tab; A.render(); A.openEditor(S.get(x.id)); } } }));
      r.notes.forEach(x => out.push({ ic: 'book', label: x.title, sub: x.locked ? 'ملاحظة مقفلة' : x.text.replace(/\s+/g, ' ').trim().slice(0, 70), group: 'ملاحظات', run: () => { if (!A.closeAnyPage()) return; ui.tab = 'notes'; A.render(); fire('noteOpen', { id: x.id }); } }));
      const f = fold(t);
      commands().filter(c => fold(c.label).includes(f)).forEach(c => out.push(Object.assign({ group: 'أوامر' }, c)));
      if (!rs) out.push(Object.assign({ group: 'جديد' }, add));
    } else commands().forEach(c => out.push(Object.assign({ group: 'أوامر' }, c)));
    return out.slice(0, 40);
  }
  function openPalette() {
    closePalette();
    pal = { i: 0, items: palItems('') };
    const el = document.createElement('div'); el.className = 'palette-back';
    el.innerHTML = `<div class="palette" role="dialog" aria-label="شريط الأوامر"><div class="pal-input">${icon('search')}<input id="palInput" autocomplete="off" placeholder="ابحث عن مهمة أو ملاحظة، أو اكتب أمر… أو اكتب مهمة جديدة وموعدها"><kbd class="kbd">Esc</kbd></div><div class="pal-list" id="palList" role="listbox"></div></div>`;
    el.addEventListener('mousedown', e => { if (e.target === el) closePalette(); });
    el.addEventListener('touchstart', e => { if (e.target === el) closePalette(); }, { passive: true });
    document.body.appendChild(el);
    paintPalette(); document.getElementById('palInput').focus();
  }
  function closePalette() { document.querySelector('.palette-back')?.remove(); pal = null; }
  function paintPalette() {
    const list = document.getElementById('palList'); if (!list || !pal) return;
    let lastGroup = null;
    list.innerHTML = pal.items.length ? pal.items.map((x, i) => {
      const head = x.group && x.group !== lastGroup ? `<div class="pal-group">${x.group}</div>` : ''; lastGroup = x.group || lastGroup;
      return head + `<button class="pal-item ${i === pal.i ? 'on' : ''}" data-pal="${i}" role="option" aria-selected="${i === pal.i}">${icon(x.ic)}<span><b>${esc(x.label)}</b>${x.sub ? `<small>${esc(x.sub)}</small>` : ''}</span>${x.hint ? `<kbd class="kbd">${esc(x.hint)}</kbd>` : ''}</button>`;
    }).join('') : '<div class="pal-empty">مفيش نتائج</div>';
    list.querySelector('.pal-item.on')?.scrollIntoView({ block: 'nearest' });
  }
  function runPal(i) { const x = pal && pal.items[i]; if (!x) return; closePalette(); x.run(); }
  document.addEventListener('input', e => { if (e.target.id === 'palInput' && pal) { pal.items = palItems(e.target.value); pal.i = 0; paintPalette(); } });
  document.addEventListener('click', e => { const b = e.target.closest('[data-pal]'); if (b) runPal(+b.dataset.pal); });

  // ---------- Keyboard (window capture: runs before the app's own keys) ----------
  window.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyK') { e.preventDefault(); e.stopImmediatePropagation(); pal ? closePalette() : openPalette(); return; }
    if (pal) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); closePalette(); }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); pal.i = (pal.i + (e.key === 'ArrowDown' ? 1 : -1) + pal.items.length) % Math.max(1, pal.items.length); paintPalette(); }
      else if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); e.stopImmediatePropagation(); runPal(pal.i); }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.code === 'Backslash') { e.preventDefault(); toggleSidebar(); return; }
    const typing = e.target.closest && e.target.closest('input, textarea, select, [contenteditable="true"]');
    if (e.key === 'Escape' && ui.picked.length && !typing) { e.preventDefault(); e.stopImmediatePropagation(); setPicked([]); return; }
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyA' && !typing && desk() && document.querySelector('.view .task[data-id]')) {
      e.preventDefault(); setPicked(visibleIds().filter(id => !S.get(id)?.completed));
    }
  }, true);

  // Calendar day cells are role=button divs (they hold draggable chips).
  document.addEventListener('keydown', e => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('[role="button"][data-act]')) { e.preventDefault(); e.target.click(); }
  });

  // ---------- Actions ----------
  Object.assign(EXT.acts, {
    sbToggle: () => toggleSidebar(),
    calMode: el => { ui.calView = el.dataset.v === 'week' ? 'week' : 'month'; pref.calView = ui.calView; savePref(); A.render(); },
    calWeekPrev: () => { ui.calSel = D.addDays(ui.calSel, -7); ui.calMonth = D.startOfMonth(ui.calSel); A.render(); },
    calWeekNext: () => { ui.calSel = D.addDays(ui.calSel, 7); ui.calMonth = D.startOfMonth(ui.calSel); A.render(); },
    wkAdd: el => { ui.calSel = new Date(+el.dataset.day); A.openTaskPage(ui.calSel); }
  });
  EXT.afterRender = () => { addResizeHandle(); if (ui.picked.length) paintPicked(); if (document.getElementById('inlineAdd') && ui.inlineDraft) inlineHint(ui.inlineDraft); };

  // Test hook (automated browser tests only).
  // 5.10: on the phone, pull down at the top of Home / Tasks / Notes to search.
  (function pullToSearch() {
    let y0 = null, dy = 0, ind = null;
    const can = () => A.layout() === 'phone' && !ui.page && !ui.sheet && !pal && ['home', 'tasks', 'notes'].includes(ui.tab) && window.scrollY <= 0;
    document.addEventListener('touchstart', e => {
      if (!can() || e.touches.length !== 1 || e.target.closest('input, textarea, [contenteditable], .tabbar, .fab, .sheet')) { y0 = null; return; }
      y0 = e.touches[0].clientY; dy = 0;
    }, { passive: true });
    document.addEventListener('touchmove', e => {
      if (y0 == null) return;
      dy = e.touches[0].clientY - y0;
      if (dy < 8 || window.scrollY > 0) { if (ind) ind.style.opacity = 0; return; }
      if (!ind) { ind = document.createElement('div'); ind.className = 'pull-search'; ind.innerHTML = `${icon('search')}<span>اسحب للبحث</span>`; document.body.appendChild(ind); }
      const k = Math.min(1, dy / 90);
      ind.style.opacity = k; ind.style.transform = `translate(-50%, ${Math.min(70, dy * .55)}px) scale(${.85 + k * .15})`;
      ind.classList.toggle('ready', k >= 1); ind.querySelector('span').textContent = k >= 1 ? 'سيب للبحث' : 'اسحب للبحث';
    }, { passive: true });
    const end = () => {
      if (y0 == null) return;
      const go = dy >= 90 && window.scrollY <= 0; y0 = null;
      if (ind) { const el = ind; ind = null; el.style.transition = 'opacity .2s, transform .2s'; el.style.opacity = 0; setTimeout(() => el.remove(), 220); }
      if (go) openPalette();
    };
    document.addEventListener('touchend', end, { passive: true }); document.addEventListener('touchcancel', end, { passive: true });
  })();
  window.__egoDesk = { openPalette, addFromText, moveTo, setPicked, pref: () => pref };
});
