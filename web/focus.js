/* EGO FOCUS — Focus sessions module (web/PWA).
   25/50/custom sessions, task-linked or free, pause/resume/end/cancel.
   Timestamps in local storage are the truth: closing the app loses nothing,
   and a session that ran out while closed auto-completes at its real end time.
   Limits vs the native app: no Live Activity / Dynamic Island, and the end
   notification arrives while the app is open, or via the push server when
   closed (only if push is enabled in Settings). */
(window.EGO_PLUGINS = window.EGO_PLUGINS || []).push(function (A) {
  'use strict';
  const { ui, esc, F, D, EXT, S } = A;
  const Focus = window.EGOCore.Focus;
  const db = () => A.db;
  const sessions = () => (db().focusSessions = db().focusSessions || []);
  const active = () => Focus.active(sessions());
  const buzz = p => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) { /* unsupported */ } };

  const FP = {
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>',
    play: '<path d="M7 4l13 8-13 8z"/>',
    pause: '<path d="M7 4v16M17 4v16"/>',
    chart: '<path d="M5 20V10M12 20V4M19 20v-7"/>',
    check: '<path d="M5 12l5 5L20 7"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>'
  };
  const fi = n => '<svg class="i" viewBox="0 0 24 24" aria-hidden="true">' + (FP[n] || '') + '</svg>';

  ui.focus = { minutes: 25, custom: false, taskId: '' };

  // Settle a session that finished while the app was closed/backgrounded.
  function settle(notifyUser) {
    const s = active();
    if (s && Focus.settle(s, new Date())) {
      A.save(); buzz([120, 60, 120]);
      if (notifyUser && A.notify) A.notify('EGO FOCUS — انتهى التركيز', 'انتهت جلسة التركيز «' + s.title + '». أحسنت!');
      return true;
    }
    return false;
  }
  settle(false);
  EXT.onVisible.push(() => { if (settle(true)) A.render(); });

  const fmtClock = sec => {
    sec = Math.max(0, Math.ceil(sec));
    const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60;
    const p = n => String(n).padStart(2, '0');
    return h ? h + ':' + p(m) + ':' + p(s) : p(m) + ':' + p(s);
  };
  const fmtDur = sec => {
    const m = Math.round(sec / 60);
    if (m < 60) return m + ' دقيقة';
    const h = Math.floor(m / 60), r = m % 60;
    return h + ' ساعة' + (r ? ' و' + r + ' دقيقة' : '');
  };

  function ringHtml(s) {
    const now = new Date(), v = Focus.progress(s, now);
    const r = 46, c = 2 * Math.PI * r;
    return `<div class="focus-ring" role="timer" aria-label="المتبقي ${fmtClock(Focus.remaining(s, now))}">
      <svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="${r}" class="fr-track"/>
      <circle cx="50" cy="50" r="${r}" class="fr-prog" id="focusProg" stroke-dasharray="${c * v} ${c}"/></svg>
      <div class="fr-val"><div class="fr-clock num" id="focusClock">${fmtClock(Focus.remaining(s, now))}</div>
      <div class="fr-sub">${s.status === 'paused' ? 'متوقفة مؤقتاً' : 'جارية'} · من ${Math.round(s.plannedSeconds / 60)} دقيقة</div></div></div>`;
  }

  function activeHtml(s) {
    return `<div class="card focus-card">
      <div class="focus-title">${fi('target')} ${esc(s.title)}</div>
      ${ringHtml(s)}
      <div class="focus-actions">
        ${s.status === 'running'
          ? `<button class="btn-main" data-act="focusPause">${fi('pause')} إيقاف مؤقت</button>`
          : `<button class="btn-main" data-act="focusResume">${fi('play')} استئناف</button>`}
        <button class="btn-ghost" data-act="focusEnd">${fi('check')} إنهاء الآن</button>
        <button class="btn-ghost danger" data-act="focusCancel">${fi('x')} إلغاء</button>
      </div>
      <p class="subtle small focus-note">يمكنك إغلاق التطبيق والعودة: الجلسة تُسترد من وقتها الحقيقي. إشعار الانتهاء يصلك والتطبيق مفتوح، أو والتطبيق مغلق إذا فعّلت إشعارات الخادم من الإعدادات.</p>
    </div>`;
  }

  function startHtml() {
    const f = ui.focus, open = S.pending().slice(0, 30);
    const chips = Focus.DURATIONS.map(m =>
      `<button class="chip ${!f.custom && f.minutes === m ? 'on' : ''}" data-act="focusDur" data-m="${m}">${m} دقيقة</button>`).join('');
    return `<div class="card focus-card">
      <div class="focus-title">${fi('target')} جلسة تركيز جديدة</div>
      <div class="group" style="box-shadow:none;margin-top:12px">
        <div class="item"><span>المهمة</span><select id="focusTask">
          <option value="">تركيز حر (بدون مهمة)</option>
          ${open.map(t => `<option value="${t.id}" ${f.taskId === t.id ? 'selected' : ''}>${esc(t.title)}</option>`).join('')}
        </select></div>
      </div>
      <div class="chips" style="margin-top:14px">${chips}
        <button class="chip ${f.custom ? 'on' : ''}" data-act="focusCustom">مدة مخصصة</button></div>
      ${f.custom ? `<div class="focus-custom"><input type="range" id="focusRange" min="5" max="180" step="5" value="${f.minutes}" aria-label="المدة بالدقائق">
        <b class="num" id="focusRangeVal">${f.minutes} دقيقة</b></div>` : ''}
      <button class="btn-main wide" style="margin-top:16px" data-act="focusStart">${fi('play')} ابدأ التركيز</button>
    </div>`;
  }

  function reportsHtml() {
    const rep = Focus.report(sessions(), new Date());
    const recent = sessions().filter(s => !Focus.isActive(s)).slice(0, 8);
    if (!recent.length && !rep.totalSeconds) return A.empty('sun', 'لا جلسات بعد', 'ابدأ أول جلسة تركيز وستظهر تقاريرك هنا.');
    const row = s => `<div class="kv"><span>${esc(s.title)}<span class="subtle small"> · ${F.dateTime(new Date(s.endedAt || s.startedAt))}${s.status === 'cancelled' ? ' · أُنهيت مبكراً' : ''}</span></span><b>${fmtDur(Focus.focusedSeconds(s))}</b></div>`;
    return `<div class="tiles">
        <div class="card tile" style="--tc:var(--primary)"><div class="ic">${fi('target')}</div><b>${fmtDur(rep.todaySeconds)}</b><span>تركيز اليوم</span></div>
        <div class="card tile" style="--tc:var(--gold)"><div class="ic">${fi('chart')}</div><b>${fmtDur(rep.weekSeconds)}</b><span>آخر 7 أيام</span></div>
        <div class="card tile" style="--tc:var(--blue)"><div class="ic">${fi('check')}</div><b>${rep.completedCount}</b><span>جلسات مكتملة</span></div>
        <div class="card tile" style="--tc:var(--coral)"><div class="ic">${fi('target')}</div><b>${fmtDur(rep.totalSeconds)}</b><span>الإجمالي</span></div></div>
      ${rep.byTask.length ? `<div class="card" style="margin-top:12px"><b>حسب المهمة</b>${rep.byTask.slice(0, 6).map(t =>
        `<div class="kv"><span>${esc(t.title)}<span class="subtle small"> · ${t.sessions} جلسة</span></span><b>${fmtDur(t.seconds)}</b></div>`).join('')}</div>` : ''}
      ${recent.length ? A.secHead('أحدث الجلسات', recent.length) + `<div class="card">${recent.map(row).join('')}</div>` : ''}`;
  }

  EXT.views.focus = function () {
    settle(false);
    const s = active();
    return `<div class="view">
      <div class="notes-head"><div class="large-title" style="margin-bottom:2px">التركيز</div>
      <button class="circle-btn" data-act="focusReports" aria-label="تقارير المهام">${fi('chart')}</button></div>
      <p class="subtle small" style="margin:0 2px 14px">جلسة واحدة في كل مرة، على مهمة أو حرة. ركّز على ما يهمك.</p>
      ${s ? activeHtml(s) : startHtml()}
      ${A.secHead('تقارير التركيز')}
      ${reportsHtml()}
    </div>`;
  };
  EXT.tabs.push({ id: 'focus', title: 'التركيز', icon: 'target', at: 3 });
  const prevIcon = EXT.icon;
  EXT.icon = n => FP[n] ? fi(n) : (prevIcon ? prevIcon(n) : '');

  // "ابدأ تركيزاً عليها" from the task editor (chained after the notes hook).
  const prevEditorExtra = EXT.editorExtra;
  EXT.editorExtra = function (t) {
    const before = prevEditorExtra ? prevEditorExtra(t) : '';
    if (t.completed) return before;
    return before + `<div class="group" style="margin-top:12px"><button class="item btn" data-act="focusOnTask" data-id="${t.id}">${fi('target')} ابدأ تركيزاً عليها</button></div>`;
  };

  function start(taskId, minutes) {
    if (active()) { A.toast('لديك جلسة تركيز جارية بالفعل — أنهها أولاً.'); ui.tab = 'focus'; A.render(); return; }
    const t = taskId ? S.get(taskId) : null;
    sessions().unshift(Focus.create(A.uid(), t ? t.id : null, t ? t.title : 'تركيز حر', minutes, new Date()));
    buzz(30); ui.tab = 'focus'; ui.sheet = null; A.persist();
    A.toast('بدأت جلسة التركيز. بالتوفيق!');
  }

  Object.assign(EXT.acts, {
    focusDur: el => { ui.focus.minutes = +el.dataset.m; ui.focus.custom = false; A.render(); },
    focusCustom: () => { ui.focus.custom = true; A.render(); },
    focusStart: () => {
      const sel = document.getElementById('focusTask');
      start(sel ? sel.value : ui.focus.taskId, ui.focus.minutes);
    },
    focusOnTask: el => { ui.focus.taskId = el.dataset.id; start(el.dataset.id, ui.focus.minutes); },
    focusPause: () => { const s = active(); if (s) { Focus.pause(s, new Date()); buzz(20); A.persist(); } },
    focusResume: () => { const s = active(); if (s) { Focus.resume(s, new Date()); buzz(20); A.persist(); } },
    focusEnd: () => {
      const s = active(); if (!s) return;
      Focus.finish(s, new Date(), true); buzz([80, 40, 80]); A.persist();
      A.toast('أحسنت! ركّزت ' + fmtDur(Focus.focusedSeconds(s)) + ' على «' + s.title + '».');
    },
    focusCancel: () => {
      const s = active(); if (!s) return;
      if (!confirm('إلغاء جلسة التركيز؟ سيُحسب الوقت المنقضي فقط في تقاريرك.')) return;
      Focus.finish(s, new Date(), false); A.persist(); A.toast('أُلغيت الجلسة وحُسب وقتها المنقضي.');
    },
    focusReports: () => { ui.tab = 'reports'; A.render(); }
  });

  document.addEventListener('input', e => {
    if (e.target.id === 'focusRange') {
      ui.focus.minutes = Focus.clampMinutes(+e.target.value);
      const v = document.getElementById('focusRangeVal');
      if (v) v.textContent = ui.focus.minutes + ' دقيقة';
    }
    if (e.target.id === 'focusTask') ui.focus.taskId = e.target.value;
  });

  // 1s tick: update only the countdown DOM; settle + notify at zero.
  setInterval(() => {
    const s = active(); if (!s || s.status !== 'running') return;
    const now = new Date();
    if (Focus.remaining(s, now) <= 0) {
      settle(true); A.persist(); // persist also re-syncs push reminders
      return;
    }
    const clock = document.getElementById('focusClock');
    if (clock) {
      clock.textContent = fmtClock(Focus.remaining(s, now));
      const prog = document.getElementById('focusProg');
      if (prog) { const c = 2 * Math.PI * 46; prog.setAttribute('stroke-dasharray', (c * Focus.progress(s, now)) + ' ' + c); }
    }
  }, 1000);

  window.__egoFocus = { active, settle, start };
});
