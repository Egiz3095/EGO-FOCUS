/* EGO FOCUS — Notes module.
   Titles list (pinned + time groups, folders, highlighted search), full note page with rich editing,
   checklists, auto title, convert-to-task, link to a calendar day, PIN-encrypted notes (AES-GCM),
   version history, trash (30 days), share / PDF, swipe actions and long-press preview.
   Everything is stored on the device with the rest of EGO FOCUS data. */
(window.EGO_PLUGINS = window.EGO_PLUGINS || []).push(function (A) {
  'use strict';
  const { ui, esc, F, D, EXT } = A;
  const db = () => A.db;

  // ---------- Icons ----------
  const NP = {
    note: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>',
    pin: '<path d="M12 17v5M9 3h6l-1 6 4 3v2H6v-2l4-3z"/>',
    folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    tpl: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 9h18M9 21V9"/>',
    lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    unlock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.5-2"/>',
    history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>',
    share: '<path d="M12 3v13M7 8l5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>',
    print: '<path d="M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="7" rx="1"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 15h10l1-15"/>',
    more: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
    back: '<path d="M9 6l6 6-6 6"/>',
    bold: '<path d="M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7a3.5 3.5 0 0 1 0 7H7z"/>',
    heading: '<path d="M6 4v16M18 4v16M6 12h12"/>',
    mark: '<path d="M4 20h16"/><path d="M14.5 4.5l5 5L11 18H6v-5z"/>',
    ul: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>',
    chk: '<rect x="3" y="4" width="6" height="6" rx="1.5"/><path d="M4.5 7l1.2 1.2L8 5.8M12 7h9M3 15h6v6H3zM12 18h9"/>',
    hr: '<path d="M3 12h18"/><path d="M8 7h8M8 17h8" opacity=".4"/>',
    task: '<path d="M5 12l4 4L19 6"/><path d="M15 3h6v6" opacity=".6"/>',
    kbd: '<rect x="2" y="5" width="20" height="12" rx="2"/><path d="M6 9h.01M10 9h.01M14 9h.01M18 9h.01M7 13h10M9 21l3-3 3 3"/>',
    cal: '<rect x="3" y="4" width="18" height="17" rx="3"/><path d="M3 9h18M8 2v4M16 2v4"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', check: '<path d="M5 12l5 5L20 7"/>',
    copy: '<rect x="8" y="8" width="13" height="13" rx="2.5"/><path d="M16 8V5.5A2.5 2.5 0 0 0 13.5 3h-8A2.5 2.5 0 0 0 3 5.5v8A2.5 2.5 0 0 0 5.5 16H8"/>',
    restore: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5"/>',
    camera: '<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.5"/>',
    image: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M3 17l5-4 4 3 3-2 6 4"/>'
  };
  const ni = n => '<svg class="i" viewBox="0 0 24 24" aria-hidden="true">' + (NP[n] || '') + '</svg>';
  EXT.icon = n => ni(n);

  const COLORS = [['', 'بدون'], ['#0B6B57', 'أخضر'], ['#96650F', 'كهرماني'], ['#C23B22', 'مرجاني'], ['#5E756C', 'رمادي مخضر'], ['#7A6FA0', 'بنفسجي هادئ']];
  const DEFAULT_FOLDERS = [{ id: 'work', name: 'العمل', color: '#5E756C' }, { id: 'personal', name: 'شخصي', color: '#0B6B57' }, { id: 'ideas', name: 'أفكار', color: '#96650F' }];
  const TEMPLATES = [
    { id: 'meeting', name: 'محضر اجتماع', icon: 'note', title: () => 'اجتماع ' + F.short(new Date()),
      html: '<h2>الحضور</h2><p><br></p><h2>النقاط</h2><ul><li><br></li></ul><h2>القرارات</h2><p><br></p><h2>المهام</h2><ul class="chk"><li><br></li></ul>' },
    { id: 'idea', name: 'فكرة مشروع', icon: 'mark', title: () => 'فكرة جديدة',
      html: '<h2>الفكرة</h2><p><br></p><h2>المشكلة التي تحلها</h2><p><br></p><h2>الخطوات</h2><ul class="chk"><li><br></li></ul>' },
    { id: 'journal', name: 'يوميات', icon: 'cal', title: () => F.fullDate(new Date()),
      html: '<h2>أهم ما حدث اليوم</h2><p><br></p><h2>ممتن لـ</h2><ul><li><br></li></ul><h2>أولويات الغد</h2><ul class="chk"><li><br></li></ul>' },
    { id: 'shopping', name: 'قائمة مشتريات', icon: 'chk', title: () => 'قائمة المشتريات',
      html: '<ul class="chk"><li><br></li></ul>' }
  ];
  const TRASH_DAYS = 30, MAX_VERSIONS = 25, VERSION_GAP = 2 * 60000;

  // ---------- Data ----------
  function ensure() {
    const d = db();
    d.notes = d.notes || []; d.noteTrash = d.noteTrash || [];
    if (!d.noteFolders) d.noteFolders = DEFAULT_FOLDERS.map(f => Object.assign({}, f));
    const cutoff = Date.now() - TRASH_DAYS * 86400000;
    const before = d.noteTrash.length;
    d.noteTrash = d.noteTrash.filter(n => new Date(n.deletedAt).getTime() > cutoff);
    if (before !== d.noteTrash.length) A.save();
  }
  ensure();
  ui.notes = { folder: 'all', q: '' };
  let sessionKey = null; // AES key, only in memory while unlocked

  const getNote = id => db().notes.find(n => n.id === id);
  const folderOf = n => db().noteFolders.find(f => f.id === n.folderId);

  // ---------- HTML sanitising ----------
  const ALLOWED = new Set(['P', 'DIV', 'BR', 'B', 'STRONG', 'I', 'EM', 'MARK', 'H2', 'H3', 'UL', 'OL', 'LI', 'HR']);
  function sanitize(html) {
    const tpl = document.createElement('template'); tpl.innerHTML = html || '';
    (function walk(node) {
      for (const child of [...node.childNodes]) {
        if (child.nodeType === 3) continue;
        if (child.nodeType !== 1) { child.remove(); continue; }
        const tag = child.tagName;
        if (['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'TEMPLATE', 'IMG', 'SVG', 'VIDEO', 'AUDIO', 'LINK', 'META'].includes(tag)) { child.remove(); continue; }
        walk(child);
        if (!ALLOWED.has(tag)) { child.replaceWith(...child.childNodes); continue; }
        const keep = tag === 'UL' && child.classList.contains('chk') ? 'chk' : null;
        const done = tag === 'LI' && child.getAttribute('data-done') === '1';
        for (const a of [...child.attributes]) child.removeAttribute(a.name);
        if (keep) child.className = keep;
        if (done) child.setAttribute('data-done', '1');
      }
    })(tpl.content);
    return tpl.innerHTML.replace(/(<p><br><\/p>)+$/, '');
  }
  function plainText(html) {
    const t = document.createElement('div');
    t.innerHTML = (html || '').replace(/<(p|div|h2|h3|li|ul|ol|hr)\b[^>]*>|<br>/g, '\n$&').replace(/<\/(p|div|h2|h3|li)>/g, '$&\n');
    return t.textContent.replace(/\n{3,}/g, '\n\n').trim();
  }
  const firstLine = html => plainText(html).split('\n').map(s => s.trim()).find(Boolean) || '';
  const displayTitle = n => (n.title || '').trim() || (n.locked ? 'ملاحظة مقفلة' : firstLine(n.html).slice(0, 60)) || 'ملاحظة بدون عنوان';
  const wordCount = html => (plainText(html).match(/[\p{L}\p{N}]+/gu) || []).length;
  function checklistStats(html) {
    if (!/class="chk"/.test(html || '')) return null;
    const t = document.createElement('div'); t.innerHTML = html;
    const items = t.querySelectorAll('ul.chk > li'); if (!items.length) return null;
    return { done: t.querySelectorAll('ul.chk > li[data-done="1"]').length, total: items.length };
  }

  // ---------- Crypto (PIN-locked notes) ----------
  const b64 = u8 => btoa(String.fromCharCode(...new Uint8Array(u8)));
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const te = new TextEncoder(), td = new TextDecoder();
  async function deriveKey(pin, saltB64) {
    const base = await crypto.subtle.importKey('raw', te.encode(pin), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: unb64(saltB64), iterations: 210000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  async function encrypt(key, text) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, te.encode(text));
    return { iv: b64(iv), ct: b64(ct) };
  }
  async function decrypt(key, box) {
    return td.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(box.iv) }, key, unb64(box.ct)));
  }
  async function setPin(pin) {
    const salt = b64(crypto.getRandomValues(new Uint8Array(16)));
    const key = await deriveKey(pin, salt);
    db().settings.notesPin = { salt, check: await encrypt(key, 'EGO-FOCUS') };
    A.save(); sessionKey = key;
  }
  async function tryPin(pin) {
    const p = db().settings.notesPin; if (!p) return false;
    try { const key = await deriveKey(pin, p.salt); if (await decrypt(key, p.check) === 'EGO-FOCUS') { sessionKey = key; return true; } } catch (e) { /* wrong PIN */ }
    return false;
  }
  EXT.onHidden.push(() => { // lock again when the app goes to the background
    if (!sessionKey) return;
    sessionKey = null;
    if (ui.page && ui.page.type === 'note') { const n = getNote(ui.page.id); if (n && n.locked) { flushSave(); ui.page = null; ui.pageText = null; } }
  });

  // ---------- Grouping & search ----------
  function groupOf(n) {
    const d = new Date(n.updatedAt), now = new Date(), today = D.startOfDay(now);
    if (d >= today) return 'اليوم';
    if (d >= D.addDays(today, -6)) return 'هذا الأسبوع';
    if (d >= D.addDays(today, -29)) return 'هذا الشهر';
    return 'أقدم';
  }
  function dateLabel(iso) {
    const d = new Date(iso), now = new Date();
    if (D.sameDay(d, now)) return F.time(d);
    if (D.sameDay(d, D.addDays(now, -1))) return 'أمس';
    if (d >= D.addDays(D.startOfDay(now), -6)) return F.dayMonth(d).split('،')[0];
    return F.short(d);
  }
  const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  function hl(text, q) {
    const safe = esc(text); if (!q) return safe;
    return safe.replace(new RegExp(reEsc(esc(q)), 'gi'), m => `<mark class="hit">${m}</mark>`);
  }
  function snippet(n, q) {
    if (n.locked) return `${ni('lock')} ملاحظة مقفلة`;
    const text = plainText(n.html).replace(/\s+/g, ' ');
    const title = displayTitle(n);
    let body = text.startsWith(title) && !n.title ? text.slice(title.length).trim() : text;
    if (q) {
      const i = body.toLowerCase().indexOf(q.toLowerCase());
      if (i > 30) body = '…' + body.slice(i - 25);
    }
    return hl(body.slice(0, 140), q) || '<span class="faint">لا يوجد نص إضافي</span>';
  }
  function matches(n, q) {
    if (!q) return true; q = q.toLowerCase();
    return displayTitle(n).toLowerCase().includes(q) || (!n.locked && plainText(n.html).toLowerCase().includes(q));
  }

  // ---------- List view ----------
  function noteRow(n, q) {
    const f = folderOf(n), chk = !n.locked && checklistStats(n.html);
    const tasks = A.db.tasks.filter(t => t.noteId === n.id).length;
    const color = n.color || (f && f.color) || 'transparent';
    return `<div class="swipe" data-swipe-note="${n.id}"><div class="swipe-bg note-bg"><span class="done">${ni('pin')} ${n.pinned ? 'إلغاء التثبيت' : 'تثبيت'}</span><span class="del">${ni('trash')} حذف</span></div>
      <div class="note-row ${ui.page && ui.page.type === 'note' && ui.page.id === n.id ? 'current' : ''}" data-act="noteOpen" data-id="${n.id}" style="--nc:${color}">
        <span class="row-acts"><button data-act="noteRowPin" data-id="${n.id}" title="${n.pinned ? 'إلغاء التثبيت' : 'تثبيت'}" aria-label="${n.pinned ? 'إلغاء التثبيت' : 'تثبيت'}">${ni('pin')}</button><button data-act="noteRowDel" data-id="${n.id}" title="حذف" aria-label="حذف">${ni('trash')}</button></span>
        <div class="nr-top"><div class="nr-title">${n.pinned ? `<span class="pinmark">${ni('pin')}</span>` : ''}${n.locked ? `<span class="pinmark">${ni('lock')}</span>` : ''}${hl(displayTitle(n), q)}</div><span class="nr-date">${dateLabel(n.updatedAt)}</span></div>
        <div class="nr-prev">${snippet(n, q)}</div>
        ${(f || chk || tasks || n.date || n.photoId) ? `<div class="nr-meta">${f ? `<span><i class="fdot" style="background:${f.color}"></i>${esc(f.name)}</span>` : ''}${chk ? `<span>${ni('chk')} ${chk.done}/${chk.total}</span>` : ''}${tasks ? `<span>${ni('task')} ${tasks} مهمة</span>` : ''}${n.date ? `<span>${ni('cal')} ${F.short(new Date(n.date + 'T00:00'))}</span>` : ''}${n.photoId ? `<span>${ni('image')}</span>` : ''}</div>` : ''}
      </div></div>`;
  }
  function listHtml() {
    const { folder, q } = ui.notes;
    let list = db().notes.filter(n => folder === 'all' || n.folderId === folder).filter(n => matches(n, q.trim()))
      .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
    if (!list.length) {
      return q.trim() ? A.empty('list', 'لا نتائج', 'لا توجد ملاحظة تطابق «' + esc(q.trim()) + '».')
        : A.empty('list', 'ابدأ أول ملاحظة', (A.layout() === 'phone' ? 'اضغط زر + تحت واكتبها أو املِها بصوتك.' : 'اضغط «ملاحظة جديدة» واكتبها أو املِها بصوتك.'));
    }
    const groups = [['مثبتة', list.filter(n => n.pinned)]];
    for (const g of ['اليوم', 'هذا الأسبوع', 'هذا الشهر', 'أقدم']) groups.push([g, list.filter(n => !n.pinned && groupOf(n) === g)]);
    // 5.10: draw the first batch only; «عرض المزيد» draws the next.
    let left = ui.notesLimit || 60;
    const total = list.length;
    let out = '';
    for (const g of groups.filter(g => g[1].length)) {
      if (left <= 0) break;
      const part = g[1].slice(0, left); left -= part.length;
      out += `<div class="nsec"><span>${g[0] === 'مثبتة' ? ni('pin') + ' ' : ''}${g[0]}</span><span class="count">${g[1].length}</span></div>${part.map(n => noteRow(n, q.trim())).join('')}`;
    }
    const drawn = (ui.notesLimit || 60) - Math.max(0, left);
    if (total > drawn) out += `<button class="link-btn more-tasks" data-act="moreNotes">عرض ${Math.min(80, total - drawn)} كمان · باقي ${total - drawn}</button>`;
    return out;
  }
  EXT.acts.moreNotes = () => { ui.notesLimit = (ui.notesLimit || 60) + 80; A.render(); };
  EXT.views.notes = function () {
    const d = db(), { folder } = ui.notes;
    const counts = id => d.notes.filter(n => id === 'all' || n.folderId === id).length;
    return `<div class="view notes-view">
      <div class="notes-head"><div class="large-title" style="margin:14px 0 10px">الملاحظات</div>
        <div class="row" style="gap:8px"><button class="circle-btn" data-act="noteTemplates" aria-label="القوالب">${ni('tpl')}</button><button class="circle-btn" data-act="notesMenu" aria-label="المزيد">${ni('more')}</button></div></div>
      ${A.addButton('note')}
      <input class="search" id="notesSearch" type="search" placeholder="ابحث في العناوين والمحتوى" value="${esc(ui.notes.q)}" autocomplete="off">
      <div class="fchips"><button class="fchip ${folder === 'all' ? 'on' : ''}" data-act="noteFolder" data-v="all">الكل <b>${counts('all')}</b></button>
        ${d.noteFolders.map(f => `<button class="fchip ${folder === f.id ? 'on' : ''}" data-act="noteFolder" data-v="${f.id}"><i class="fdot" style="background:${f.color}"></i>${esc(f.name)} <b>${counts(f.id)}</b></button>`).join('')}
        <button class="fchip add" data-act="folders" aria-label="إدارة المجلدات">${ni('plus')}</button></div>
      <div id="notesList">${listHtml()}</div>
    </div>`;
  };
  EXT.tabs.push({ id: 'notes', title: 'الملاحظات', icon: 'note', at: 2 });
  // Desktop sidebar: note folders under the sections.
  EXT.sidebarExtra.push(() => `<div class="sb-group"><div class="sb-label">مجلدات الملاحظات</div>${db().noteFolders.map(f =>
    `<button class="sb-folder ${ui.tab === 'notes' && ui.notes.folder === f.id ? 'on' : ''}" data-act="noteFolderNav" data-v="${f.id}"><i class="fdot" style="background:${f.color}"></i><span>${esc(f.name)}</span><b>${db().notes.filter(n => n.folderId === f.id).length}</b></button>`).join('')}</div>`);

  // ---------- Note page ----------
  function linkedTasksHtml(n) {
    const tasks = A.db.tasks.filter(t => t.noteId === n.id);
    if (!tasks.length) return '';
    return `<div class="np-linked"><div class="np-lbl">${ni('task')} المهام المرتبطة</div>${tasks.map(t => `<button class="np-task ${t.completed ? 'done' : ''}" data-act="noteTask" data-id="${t.id}"><span class="np-tick">${t.completed ? ni('check') : ''}</span><span>${esc(t.title)}</span><span class="spacer"></span><span class="faint">${F.dateTime(new Date(t.due))}</span></button>`).join('')}</div>`;
  }
  EXT.page = function () {
    const p = ui.page; if (!p || p.type !== 'note') return '';
    const n = getNote(p.id); if (!n) { ui.page = null; return ''; }
    const f = folderOf(n);
    const body = n.locked ? (ui.pageText ?? '') : (n.html || '');
    const anim = p.anim ? 'anim' : ''; p.anim = false;
    return `<div class="page ${anim}" role="dialog" aria-label="${esc(displayTitle(n))}">
      <div class="page-bar"><button class="text-btn back" data-act="noteBack">${ni('back')} الملاحظات</button>
        <h3 class="page-title">${n.locked ? 'ملاحظة مقفلة' : 'ملاحظة'}</h3>
        <button class="page-save" data-act="noteBack">تم</button></div>
      <div class="page-body">
        <div class="row" style="align-items:center;gap:6px"><input class="np-title" id="noteTitle" placeholder="${esc(n.title ? '' : (firstLine(body) || 'العنوان'))}" value="${esc(n.title)}" autocomplete="off" enterkeyhint="next" style="flex:1">${A.micBtn('noteTitle', 'إملاء عنوان الملاحظة')}</div>
        <div class="np-meta">${n.pinned ? `<span class="pinmark big">${ni('pin')}</span>` : ''}${n.locked ? `<span class="pinmark big">${ni('lock')}</span>` : ''}${f ? `<button class="mchip" data-act="noteMenu"><i class="fdot" style="background:${f.color}"></i>${esc(f.name)}</button>` : ''}${n.date ? `<button class="mchip" data-act="noteGoDay">${ni('cal')} ${F.dayMonth(new Date(n.date + 'T00:00'))}</button>` : ''}${n.color ? `<i class="fdot" style="background:${n.color}"></i>` : ''}<span class="spacer"></span><button class="circle-btn sm" data-act="dictate" data-for="noteBody" aria-label="إملاء صوتي في متن الملاحظة">${A.icon('mic')}</button><button class="circle-btn sm" data-act="notePhoto" aria-label="إرفاق صورة">${ni('camera')}</button><button class="circle-btn sm" data-act="noteShare" aria-label="مشاركة">${ni('share')}</button><button class="circle-btn sm" data-act="noteMenu" aria-label="خيارات الملاحظة">${ni('more')}</button></div>
        ${n.photoId ? `<div class="note-photo"><img class="photo-thumb lg" data-photo="${n.photoId}" alt="صورة مرفقة" data-act="notePhotoView"><button class="text-btn" data-act="notePhoto">تغيير</button><button class="text-btn" style="color:var(--coral)" data-act="notePhotoDel">حذف الصورة</button></div>` : ''}
        <input type="file" id="notePhotoFile" accept="image/*" capture="environment" hidden>
        <div class="rich" id="noteBody" contenteditable="true" data-placeholder="اكتب ملاحظتك…" data-empty="${plainText(body).trim() ? '0' : '1'}" spellcheck="true">${body}</div>
        ${linkedTasksHtml(n)}
        <div class="np-foot" id="noteFoot">${footText(n, body)}</div>
      </div>
      <div class="fmt" id="fmtBar" hidden>
        <button data-fmt="h" aria-label="عنوان فرعي" title="عنوان فرعي (# + مسافة)">${ni('heading')}</button><button data-fmt="b" aria-label="عريض" title="عريض (Ctrl+B)">${ni('bold')}</button>
        <button data-fmt="mark" aria-label="تمييز" title="تمييز (Ctrl+Shift+H)">${ni('mark')}</button><button data-fmt="ul" aria-label="قائمة" title="قائمة (- + مسافة)">${ni('ul')}</button>
        <button data-fmt="chk" aria-label="قائمة مهام" title="قائمة ✓ ([] + مسافة أو Ctrl+Shift+L)">${ni('chk')}</button><button data-fmt="hr" aria-label="فاصل" title="فاصل (--- ثم Enter)">${ni('hr')}</button>
        <button data-fmt="task" class="accent" aria-label="تحويل لمهمة" title="تحويل لمهمة (Ctrl+Shift+T)">${ni('task')}</button><button data-fmt="done" aria-label="إخفاء لوحة المفاتيح">${ni('kbd')}</button>
      </div></div>`;
  };
  const footText = (n, html) => `آخر تعديل: ${F.full(new Date(n.updatedAt))} · ${wordCount(html)} كلمة`;

  function openNote(id, anim = true) {
    const n = getNote(id); if (!n) return;
    if (ui.page && ui.page.type === 'note' && ui.page.id === id) return;
    if (ui.page && ui.page.type === 'task' && A.closeAnyPage && !A.closeAnyPage()) return;
    if (ui.page && ui.page.type === 'note') { flushSave(); const cur = getNote(ui.page.id); if (cur && !cur.locked && !(cur.title || '').trim() && !plainText(cur.html)) db().notes = db().notes.filter(x => x !== cur); }
    flushSave();
    if (n.locked) {
      if (!sessionKey) { ui.pinFor = { action: 'open', id }; A.openSheet('pin'); return; }
      decrypt(sessionKey, n.enc).then(text => { ui.pageText = text; ui.page = { type: 'note', id, anim }; ui.snap = { title: n.title, html: text }; A.render(); })
        .catch(() => A.toast('تعذر فتح الملاحظة.'));
      return;
    }
    ui.pageText = null; ui.page = { type: 'note', id, anim: anim && !ui.page }; ui.snap = { title: n.title, html: n.html };
    A.render();
  }
  EXT.reopenNote = id => openNote(id, false);
  function closeNote() {
    if (composing) { pendingClose = true; document.activeElement?.blur(); return; }
    A.stopDictation(); flushSave();
    const n = ui.page && getNote(ui.page.id);
    if (n && !n.locked && !(n.title || '').trim() && !plainText(n.html)) { // discard empty notes
      db().notes = db().notes.filter(x => x !== n); A.save();
    }
    ui.page = null; ui.pageText = null; A.render();
  }
  function newNote(opts = {}) {
    const ts = new Date().toISOString();
    // Default folder is «العمل» (if it still exists); an open folder filter wins.
    const folder = ui.notes.folder !== 'all' ? ui.notes.folder : (opts.folderId || (db().noteFolders.some(f => f.id === 'work') ? 'work' : null));
    const n = { id: A.uid(), title: opts.title || '', html: opts.html || '', folderId: folder, color: '', pinned: false, locked: false, enc: null,
      date: opts.date || null, versions: [], lastVersionAt: 0, createdAt: ts, updatedAt: ts };
    db().notes.push(n); A.save();
    openNote(n.id);
    // Focus inside the tap gesture so the iOS keyboard opens on the blank page.
    const el = document.getElementById(opts.title ? 'noteBody' : 'noteTitle');
    if (el) el.focus({ preventScroll: true });
  }

  // ---------- Autosave + versions ----------
  let saveTimer = null, composing = false, flushAfterCompose = false, pendingClose = false;
  // iOS keyboard dictation composes text inside the contenteditable.
  // Never read/replace/save the DOM mid-composition: autosave waits for
  // compositionend, so dictated text cannot be lost or re-rendered away.
  function scheduleSave() {
    if (composing) { flushAfterCompose = true; return; }
    clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 450);
  }
  function flushSave() {
    if (composing) { flushAfterCompose = true; return; }
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; saveNow(); }
  }
  async function saveNow() {
    saveTimer = null;
    if (composing) { flushAfterCompose = true; return; }
    const p = ui.page; if (!p || p.type !== 'note') return;
    const n = getNote(p.id), bodyEl = document.getElementById('noteBody'), titleEl = document.getElementById('noteTitle');
    if (!n || !bodyEl || !titleEl) return;
    const html = sanitize(bodyEl.innerHTML), title = titleEl.value;
    const prev = n.locked ? ui.pageText : n.html;
    if (html === (prev || '') && title === n.title) return;
    // Checkpoint: keep the content as it was before this editing burst (at most one every 2 minutes).
    let checkpoint = false;
    if (!n.locked && ui.snap && Date.now() - (n.lastVersionAt || 0) > VERSION_GAP && (plainText(ui.snap.html) || (ui.snap.title || '').trim())) {
      n.versions = [{ at: n.updatedAt, title: ui.snap.title, html: ui.snap.html }, ...(n.versions || [])].slice(0, MAX_VERSIONS);
      n.lastVersionAt = Date.now(); checkpoint = true;
    }
    n.title = title; n.updatedAt = new Date().toISOString();
    if (n.locked) { if (!sessionKey) return; ui.pageText = html; n.enc = await encrypt(sessionKey, html); n.html = ''; }
    else n.html = html;
    if (checkpoint || !ui.snap || (!plainText(ui.snap.html) && !(ui.snap.title || '').trim())) ui.snap = { title, html };
    A.save();
    const foot = document.getElementById('noteFoot'); if (foot) foot.textContent = footText(n, html);
    const tp = document.getElementById('noteTitle'); if (tp && !title) tp.placeholder = firstLine(html) || 'العنوان';
  }

  // ---------- Formatting ----------
  function currentBlock() {
    const sel = getSelection(); if (!sel.rangeCount) return null;
    let n = sel.anchorNode; const root = document.getElementById('noteBody');
    while (n && n !== root && !(n.nodeType === 1 && /^(P|DIV|LI|H2|H3)$/.test(n.tagName))) n = n.parentNode;
    return n && n !== root ? n : null;
  }
  function toggleMark() {
    const sel = getSelection(); if (!sel.rangeCount) return;
    const r = sel.getRangeAt(0);
    let n = r.commonAncestorContainer; while (n && n.id !== 'noteBody') { if (n.tagName === 'MARK') { n.replaceWith(...n.childNodes); scheduleSave(); return; } n = n.parentNode; }
    if (r.collapsed) return;
    const m = document.createElement('mark'); m.appendChild(r.extractContents()); r.insertNode(m);
    sel.removeAllRanges(); const nr = document.createRange(); nr.selectNodeContents(m); sel.addRange(nr);
  }
  function toggleChecklist() {
    let li = currentBlock(); let ul = li && li.closest && li.closest('ul');
    if (ul && ul.classList.contains('chk')) { document.execCommand('insertUnorderedList'); return; }
    if (!ul) { document.execCommand('insertUnorderedList'); li = currentBlock(); ul = li && li.closest && li.closest('ul'); }
    if (ul) ul.classList.add('chk');
  }
  function applyFmt(kind) {
    const body = document.getElementById('noteBody'); if (!body) return;
    if (kind === 'done') { body.blur(); document.getElementById('noteTitle')?.blur(); return; }
    if (kind === 'task') { convertToTask(); return; }
    if (document.activeElement !== body) body.focus();
    if (kind === 'b') document.execCommand('bold');
    else if (kind === 'h') { const b = currentBlock(); document.execCommand('formatBlock', false, b && b.tagName === 'H2' ? 'p' : 'h2'); }
    else if (kind === 'ul') document.execCommand('insertUnorderedList');
    else if (kind === 'chk') toggleChecklist();
    else if (kind === 'hr') document.execCommand('insertHorizontalRule');
    else if (kind === 'mark') toggleMark();
    scheduleSave();
  }
  function convertToTask() {
    const sel = getSelection(); let text = sel && !sel.isCollapsed ? sel.toString() : '';
    if (!text.trim()) { const b = currentBlock(); text = b ? b.textContent : ''; }
    text = text.replace(/\s+/g, ' ').trim().slice(0, 140);
    if (!text) { A.toast('ضع المؤشر على سطر أو حدّد نصاً لتحويله إلى مهمة.'); return; }
    flushSave(); document.getElementById('noteBody')?.blur();
    A.openTaskPage(null, { title: text, noteId: ui.page.id, focus: false });
  }
  // The toolbar is a flex child at the bottom of the full page (which
  // app.js shrinks to the visual viewport), so it always sits directly
  // above the keyboard and can never float over the text being dictated.
  // (Previously it was position:fixed with bottom = keyboard height;
  // when that height was stale the bar hovered mid-screen and the
  // dictated line landed hidden beneath it.)
  function placeToolbar() { const bar = document.getElementById('fmtBar'); if (bar) bar.style.bottom = ''; }
  // Keep the caret line visible above the toolbar while typing/dictating.
  function scrollCaretIntoView() {
    const body = document.getElementById('noteBody'); if (!body) return;
    const scroller = body.closest('.page-body'); if (!scroller) return;
    const sel = getSelection(); if (!sel.rangeCount || !body.contains(sel.anchorNode)) return;
    const rect = sel.getRangeAt(0).getBoundingClientRect();
    const view = scroller.getBoundingClientRect();
    if (!rect.height && !rect.top) return;
    if (rect.bottom > view.bottom - 12) scroller.scrollTop += rect.bottom - (view.bottom - 12);
    else if (rect.top < view.top + 8) scroller.scrollTop -= (view.top + 8) - rect.top;
  }
  function syncEmpty(body) {
    if (!body) return;
    const empty = !body.textContent.replace(/\u00a0/g, ' ').trim();
    body.dataset.empty = empty ? '1' : '0';
    // Browsers leave <br>/<p><br></p> behind; that residue kept the
    // placeholder and the caret in different places. Clear it only when
    // truly empty and not composing.
    if (empty && !composing && /^(\s|<br\s*\/?>|<p><br\s*\/?><\/p>|<div><br\s*\/?><\/div>)+$/i.test(body.innerHTML)) {
      body.innerHTML = '';
      if (document.activeElement === body) getSelection().collapse(body, 0);
    }
  }

  // ---------- Sheets ----------
  EXT.miniSheets.push('noteMenu', 'pin', 'noteTemplatesSheet', 'notesMenuSheet', 'folders');
  EXT.sheets.noteMenu = function () {
    const n = getNote(ui.page?.id || ui.menuNote); if (!n) return '';
    return `<div class="qa"><div class="row"><h3 class="head" style="margin:6px 0 4px;font-size:17px">${esc(displayTitle(n))}</h3><span class="spacer"></span><button class="text-btn" data-act="close">تم</button></div>
      <div class="group" style="margin-top:10px">
        <button class="item btn" data-act="notePin">${ni('pin')} ${n.pinned ? 'إلغاء التثبيت' : 'تثبيت في الأعلى'}</button>
        <div class="item"><span>${ni('folder')} المجلد</span><select data-nset="folderId"><option value="">بدون مجلد</option>${db().noteFolders.map(f => `<option value="${f.id}" ${n.folderId === f.id ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}</select></div>
        <div class="item"><span>اللون</span><span class="swatches">${COLORS.map(c => `<button class="sw ${n.color === c[0] ? 'on' : ''}" data-act="noteColor" data-v="${c[0]}" aria-label="${c[1]}" style="--c:${c[0] || 'transparent'}"></button>`).join('')}</span></div>
        <div class="item"><span>${ni('cal')} ربط بيوم</span><input type="date" data-nset="date" value="${n.date || ''}">${n.date ? `<button class="text-btn" data-act="noteClearDate" style="font-size:14px">إزالة</button>` : ''}</div>
      </div>
      <div class="group" style="margin-top:12px">
        <button class="item btn" data-act="noteLockToggle">${ni(n.locked ? 'unlock' : 'lock')} ${n.locked ? 'إزالة القفل' : 'قفل برقم سري'}</button>
        <button class="item btn" data-act="noteHistory" ${n.locked ? 'disabled' : ''}>${ni('history')} سجل التعديلات <span class="val">${n.locked ? 'غير متاح للمقفلة' : (n.versions || []).length}</span></button>
        <button class="item btn" data-act="noteCopy">${ni('copy')} نسخ النص</button>
        <button class="item btn" data-act="noteShare">${ni('share')} مشاركة كنص</button>
        <button class="item btn" data-act="notePrint">${ni('print')} تصدير PDF / طباعة</button>
      </div>
      <div class="group" style="margin-top:12px"><button class="item btn red" data-act="noteDelete">${ni('trash')} نقل إلى المحذوفات</button></div></div>`;
  };
  EXT.sheets.pin = function () {
    const setup = !db().settings.notesPin, step = ui.pinStep || 1;
    const title = setup ? (step === 1 ? 'اختر رقماً سرياً للملاحظات' : 'أعد إدخال الرقم للتأكيد') : 'أدخل الرقم السري';
    return `<div class="qa pin-sheet"><div class="row"><h3 class="head" style="margin:6px 0 0;font-size:17px">${ni('lock')} ${title}</h3><span class="spacer"></span><button class="text-btn" data-act="close">إلغاء</button></div>
      <input class="pin-input" id="pinInput" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="8" autocomplete="off" placeholder="••••">
      <div class="pin-err" id="pinErr">${ui.pinErr || ''}</div>
      ${setup ? '<p class="subtle small" style="line-height:1.7">من 4 إلى 8 أرقام. يُشفَّر محتوى الملاحظات المقفلة بهذا الرقم على جهازك. <b>إذا نسيته لا يمكن استعادة المحتوى.</b></p>' : ''}
      <button class="btn-main wide" data-act="pinSubmit">${setup && step === 1 ? 'التالي' : 'تأكيد'}</button></div>`;
  };
  EXT.sheets.noteTemplatesSheet = function () {
    return `<div class="qa"><div class="row"><h3 class="head" style="margin:6px 0 0;font-size:17px">قوالب جاهزة</h3><span class="spacer"></span><button class="text-btn" data-act="close">إلغاء</button></div>
      <div class="tpl-grid">${TEMPLATES.map(t => `<button class="tpl" data-act="noteFromTpl" data-v="${t.id}"><span class="tpl-ic">${ni(t.icon)}</span>${t.name}</button>`).join('')}</div>
      <button class="btn-ghost" style="width:100%;margin-top:12px" data-act="noteNewBlank">ملاحظة فارغة</button></div>`;
  };
  EXT.sheets.notesMenuSheet = function () {
    const t = db().noteTrash.length;
    return `<div class="qa"><div class="row"><h3 class="head" style="margin:6px 0 0;font-size:17px">الملاحظات</h3><span class="spacer"></span><button class="text-btn" data-act="close">تم</button></div>
      <div class="group" style="margin-top:10px">
        <button class="item btn" data-act="folders">${ni('folder')} إدارة المجلدات</button>
        <button class="item btn" data-act="noteTrash">${ni('trash')} المحذوفات <span class="val">${t}</span></button>
        <button class="item btn" data-act="noteTemplates">${ni('tpl')} القوالب</button></div>
      <p class="group-foot">المحذوفات تُحفظ ${TRASH_DAYS} يوماً ثم تُحذف نهائياً.</p></div>`;
  };
  EXT.sheets.folders = function () {
    const d = db();
    return `<div class="qa"><div class="row"><h3 class="head" style="margin:6px 0 0;font-size:17px">المجلدات</h3><span class="spacer"></span><button class="text-btn" data-act="close">تم</button></div>
      <div class="group" style="margin-top:10px">${d.noteFolders.map(f => `<div class="item"><i class="fdot" style="background:${f.color}"></i><span>${esc(f.name)}</span><span class="val">${d.notes.filter(n => n.folderId === f.id).length}</span><button class="text-btn" style="color:var(--coral);font-size:14px" data-act="folderDel" data-id="${f.id}">حذف</button></div>`).join('')}</div>
      <div class="qa-row" style="margin-top:14px"><input class="field" id="folderName" placeholder="اسم مجلد جديد" style="flex:1"><button class="btn-main" data-act="folderAdd">${ni('plus')} إضافة</button></div>
      <div class="qa-row"><span class="subtle small">اللون</span><span class="swatches">${COLORS.slice(1).map((c, i) => `<button class="sw ${(ui.folderColor || COLORS[1][0]) === c[0] ? 'on' : ''}" data-act="folderColor" data-v="${c[0]}" aria-label="${c[1]}" style="--c:${c[0]}"></button>`).join('')}</span></div></div>`;
  };
  EXT.sheets.noteTrashSheet = function () {
    const list = [...db().noteTrash].sort((a, b) => new Date(b.deletedAt) - new Date(a.deletedAt));
    const left = n => Math.max(0, TRASH_DAYS - Math.floor((Date.now() - new Date(n.deletedAt)) / 86400000));
    return `<div class="sheet-bar"><button data-act="close">إغلاق</button><h3>المحذوفات</h3>${list.length ? '<button class="bold" style="color:var(--coral)" data-act="trashEmpty">إفراغ</button>' : '<span style="min-width:56px"></span>'}</div>
      <div class="sheet-body">${list.length ? list.map(n => `<div class="note-row static"><div class="nr-top"><div class="nr-title">${esc(displayTitle(n))}</div><span class="nr-date">يُحذف بعد ${left(n)} يوم</span></div>
        <div class="nr-prev">${n.locked ? 'ملاحظة مقفلة' : esc(plainText(n.html).slice(0, 100))}</div>
        <div class="row" style="margin-top:10px"><button class="chip" data-act="trashRestore" data-id="${n.id}">${ni('restore')} استعادة</button><button class="chip danger" data-act="trashForever" data-id="${n.id}">حذف نهائي</button></div></div>`).join('')
        : A.empty('done', 'المحذوفات فارغة', 'الملاحظات المحذوفة تبقى هنا ' + TRASH_DAYS + ' يوماً قبل حذفها نهائياً.')}</div>`;
  };
  EXT.sheets.noteHistorySheet = function () {
    const n = getNote(ui.page?.id); if (!n) return '';
    const v = n.versions || [];
    return `<div class="sheet-bar"><button data-act="close">إغلاق</button><h3>سجل التعديلات</h3><span style="min-width:56px"></span></div>
      <div class="sheet-body">${v.length ? v.map((x, i) => `<div class="note-row static"><div class="nr-top"><div class="nr-title">${esc((x.title || '').trim() || firstLine(x.html) || 'بدون عنوان')}</div><span class="nr-date">${F.dateTime(new Date(x.at))}</span></div>${x.conflict ? '<div class="conf-tag">نسخة من تعديل على جهاز تاني (تعارض مزامنة)</div>' : ''}
        <div class="nr-prev">${esc(plainText(x.html).slice(0, 160)) || '<span class="faint">فارغة</span>'}</div>
        <div class="row" style="margin-top:10px"><button class="chip" data-act="versionRestore" data-v="${i}">${ni('restore')} استعادة هذه النسخة</button></div></div>`).join('')
        : A.empty('list', 'لا توجد نسخ سابقة بعد', 'تُحفظ نسخة تلقائياً كل بضع دقائق أثناء التعديل.')}</div>`;
  };

  // ---------- Calendar + task editor links ----------
  EXT.calendarExtra = function (day) {
    const list = db().notes.filter(n => n.date && D.sameDay(new Date(n.date + 'T00:00'), day));
    if (!list.length) return '';
    return A.secHead('ملاحظات هذا اليوم', list.length) + list.map(n => noteRow(n, '')).join('');
  };
  EXT.editorExtra = function (t) {
    const n = t.noteId && getNote(t.noteId); if (!n) return '';
    return `<div class="group" style="margin-top:10px"><button class="item btn" data-act="noteOpenFromTask" data-id="${n.id}">${ni('note')} فتح الملاحظة: ${esc(displayTitle(n))}</button></div>`;
  };

  // ---------- Actions ----------
  function trashNote(n, withUndo = true) {
    const idx = db().notes.indexOf(n);
    db().notes = db().notes.filter(x => x !== n);
    const entry = Object.assign({}, n, { deletedAt: new Date().toISOString() });
    db().noteTrash.push(entry);
    if (ui.page && ui.page.id === n.id) { ui.page = null; ui.pageText = null; }
    A.persist();
    if (withUndo) A.undoBar('نُقلت «' + displayTitle(n) + '» إلى المحذوفات', () => {
      db().noteTrash = db().noteTrash.filter(x => x !== entry); delete entry.deletedAt;
      db().notes.splice(Math.min(idx, db().notes.length), 0, n); A.persist();
    });
  }
  async function shareNote(n) {
    const text = n.locked ? (ui.pageText != null ? plainText(ui.pageText) : '') : plainText(n.html);
    const f = folderOf(n);
    const lines = ['📝 ' + displayTitle(n), '🗓 ' + F.full(new Date(n.updatedAt)) + (f ? ' · ' + f.name : '')];
    if (text) lines.push('', text);
    lines.push('', '— من EGO FOCUS');
    A.shareText(displayTitle(n), lines.join('\n'));
  }
  function printNote(n) {
    const html = n.locked ? (ui.pageText || '') : (n.html || '');
    document.getElementById('printArea')?.remove();
    const el = document.createElement('div'); el.id = 'printArea';
    el.innerHTML = `<h1>${esc(displayTitle(n))}</h1><div class="pmeta">${F.full(new Date(n.updatedAt))}${folderOf(n) ? ' · ' + esc(folderOf(n).name) : ''}</div><div class="rich">${sanitize(html)}</div><div class="pfoot">EGO FOCUS — ركّز على ما يهمك.</div>`;
    document.body.appendChild(el); document.body.classList.add('printing');
    const done = () => { document.body.classList.remove('printing'); el.remove(); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    setTimeout(() => window.print(), 50);
  }

  Object.assign(EXT.acts, {
    noteNew: () => newNote(),
    noteCapture: title => newNote(title ? { title } : {}),
    noteNewBlank: () => { ui.sheet = null; newNote(); },
    noteOpen: el => openNote(el.dataset.id),
    noteOpenFromTask: el => { A.closeTaskPage(); openNote(el.dataset.id); },
    noteBack: () => closeNote(),
    noteRowPin: el => { const n = getNote(el.dataset.id); if (n) { n.pinned = !n.pinned; A.persist(); } },
    noteRowDel: el => { const n = getNote(el.dataset.id); if (n) { flushSave(); trashNote(n); } },
    noteFolderNav: el => { if (A.closeAnyPage && !A.closeAnyPage()) return; ui.tab = 'notes'; ui.notes.folder = el.dataset.v; A.render(); },
    noteFolder: el => { ui.notes.folder = el.dataset.v; A.render(); },
    noteTemplates: () => A.openSheet('noteTemplatesSheet'),
    noteFromTpl: el => { const t = TEMPLATES.find(x => x.id === el.dataset.v); ui.sheet = null; newNote({ title: t.title(), html: t.html }); },
    notesMenu: () => A.openSheet('notesMenuSheet'),
    folders: () => A.openSheet('folders'),
    folderColor: el => { ui.folderColor = el.dataset.v; A.render(); },
    folderAdd: () => {
      const name = (document.getElementById('folderName')?.value || '').trim(); if (!name) return;
      db().noteFolders.push({ id: A.uid(), name: name.slice(0, 30), color: ui.folderColor || COLORS[1][0] }); A.save(); A.render();
    },
    folderDel: el => {
      const f = db().noteFolders.find(x => x.id === el.dataset.id); if (!f) return;
      db().noteFolders = db().noteFolders.filter(x => x !== f);
      const moved = db().notes.filter(n => n.folderId === f.id); moved.forEach(n => { n.folderId = null; });
      if (ui.notes.folder === f.id) ui.notes.folder = 'all';
      A.persist();
      A.undoBar('حُذف مجلد «' + f.name + '» (الملاحظات باقية)', () => { db().noteFolders.push(f); moved.forEach(n => { n.folderId = f.id; }); A.persist(); });
    },
    noteMenu: () => { flushSave(); A.openSheet('noteMenu'); },
    notePin: () => { const n = getNote(ui.page?.id); if (n) { n.pinned = !n.pinned; A.persist(); } },
    noteColor: el => { const n = getNote(ui.page?.id); if (n) { n.color = el.dataset.v; A.persist(); } },
    noteClearDate: () => { const n = getNote(ui.page?.id); if (n) { n.date = null; A.persist(); } },
    noteGoDay: () => { const n = getNote(ui.page?.id); if (!n || !n.date) return; flushSave(); const d = new Date(n.date + 'T00:00'); ui.page = null; ui.tab = 'calendar'; ui.calMonth = D.startOfMonth(d); ui.calSel = D.startOfDay(d); A.render(); },
    noteCopy: () => { const n = getNote(ui.page?.id); if (n) { flushSave(); copyNoteText(n); ui.sheet = null; A.render(); } },
    noteShare: () => { const n = getNote(ui.page?.id); if (n) { flushSave(); shareNote(n); } },
    notePhoto: () => document.getElementById('notePhotoFile')?.click(),
    notePhotoView: () => { const n = getNote(ui.page?.id); if (n && n.photoId) A.viewPhoto(n.photoId); },
    notePhotoDel: async () => { const n = getNote(ui.page?.id); if (!n || !n.photoId) return;
      await A.Photos.del(n.photoId).catch(() => {}); n.photoId = null; n.updatedAt = new Date().toISOString(); A.persist(); },
    notePrint: () => { const n = getNote(ui.page?.id); if (n) { flushSave(); ui.sheet = null; A.render(); printNote(n); } },
    noteDelete: () => { const n = getNote(ui.page?.id); if (n) { flushSave(); ui.sheet = null; trashNote(n); } },
    noteHistory: () => { flushSave(); A.openSheet('noteHistorySheet'); },
    versionRestore: el => {
      const n = getNote(ui.page?.id); if (!n) return; const v = n.versions[+el.dataset.v]; if (!v) return;
      n.versions = [{ at: n.updatedAt, title: n.title, html: n.html }, ...n.versions].slice(0, MAX_VERSIONS);
      n.title = v.title; n.html = v.html; n.updatedAt = new Date().toISOString(); ui.snap = { title: n.title, html: n.html };
      ui.sheet = null; A.persist(); A.toast('تمت استعادة النسخة.');
    },
    noteTask: el => { flushSave(); const t = A.S.get(el.dataset.id); if (t) A.S.toggle(t); },
    noteTrash: () => A.openSheet('noteTrashSheet'),
    trashRestore: el => {
      const n = db().noteTrash.find(x => x.id === el.dataset.id); if (!n) return;
      db().noteTrash = db().noteTrash.filter(x => x !== n); delete n.deletedAt; db().notes.push(n); A.persist(); A.toast('استُعيدت الملاحظة.');
    },
    trashForever: el => {
      const n = db().noteTrash.find(x => x.id === el.dataset.id); if (!n) return;
      db().noteTrash = db().noteTrash.filter(x => x !== n); A.persist();
      A.undoBar('الملاحظة اتحذفت نهائياً', () => { db().noteTrash.unshift(n); A.persist(); });
    },
    trashEmpty: () => { const gone = db().noteTrash.slice(); if (!gone.length) return; db().noteTrash = []; A.persist();
      A.undoBar('اتفرّغت المحذوفات (' + gone.length + ')', () => { db().noteTrash = [...gone, ...db().noteTrash]; A.persist(); }); },
    noteLockToggle: async () => {
      const n = getNote(ui.page?.id); if (!n) return; flushSave();
      if (!sessionKey) { ui.pinFor = { action: n.locked ? 'unlockNote' : 'lockNote', id: n.id }; ui.pinStep = 1; ui.pinErr = ''; A.openSheet('pin'); return; }
      await (n.locked ? unlockNote(n) : lockNote(n));
    },
    pinSubmit: async () => {
      const input = document.getElementById('pinInput'), pin = (input?.value || '').trim();
      const err = m => { ui.pinErr = m; document.getElementById('pinErr').textContent = m; input.value = ''; input.focus(); };
      if (!/^\d{4,8}$/.test(pin)) return err('الرقم السري من 4 إلى 8 أرقام.');
      if (!db().settings.notesPin) {
        if ((ui.pinStep || 1) === 1) { ui.pinFirst = pin; ui.pinStep = 2; ui.pinErr = ''; A.render(); setTimeout(() => document.getElementById('pinInput')?.focus(), 50); return; }
        if (pin !== ui.pinFirst) { ui.pinStep = 1; ui.pinFirst = null; ui.pinErr = 'الرقمان غير متطابقين، حاول مجدداً.'; A.render(); return; }
        await setPin(pin);
      } else if (!(await tryPin(pin))) return err('رقم سري غير صحيح.');
      const job = ui.pinFor; ui.pinFor = null; ui.pinStep = 1; ui.pinFirst = null; ui.pinErr = ''; ui.sheet = null;
      if (!job) { A.render(); return; }
      const n = getNote(job.id);
      if (job.action === 'open') openNote(job.id);
      else if (job.action === 'lockNote' && n) await lockNote(n);
      else if (job.action === 'unlockNote' && n) await unlockNote(n);
      else A.render();
    }
  });

  async function lockNote(n) {
    const html = n.html || '';
    n.enc = await encrypt(sessionKey, html); n.html = ''; n.locked = true; n.versions = []; // plaintext history is removed
    ui.pageText = html; ui.sheet = null; A.persist(); A.toast('قُفلت الملاحظة وشُفّر محتواها.');
  }
  async function unlockNote(n) {
    try { n.html = await decrypt(sessionKey, n.enc); } catch (e) { A.toast('تعذر فك التشفير.'); return; }
    n.enc = null; n.locked = false; ui.pageText = null; ui.sheet = null; A.persist(); A.toast('أُزيل القفل.');
  }

  // ---------- Swipe & long press on note rows ----------
  EXT.swipe.note = (id, dir) => {
    const n = getNote(id); if (!n) return;
    if (dir === 'right') { n.pinned = !n.pinned; A.persist(); } else trashNote(n);
  };
  let lp = null, swallow = false;
  document.addEventListener('touchstart', e => {
    const row = e.target.closest('.note-row[data-act="noteOpen"]'); if (!row) return;
    const t = e.touches[0];
    lp = { id: row.dataset.id, x: t.clientX, y: t.clientY, timer: setTimeout(() => { lp && peek(lp.id); lp = null; swallow = true; setTimeout(() => { swallow = false; }, 600); }, 480) };
  }, { passive: true });
  document.addEventListener('touchmove', e => { if (!lp) return; const t = e.touches[0]; if (Math.abs(t.clientX - lp.x) > 8 || Math.abs(t.clientY - lp.y) > 8) { clearTimeout(lp.timer); lp = null; } }, { passive: true });
  document.addEventListener('touchend', () => { if (lp) { clearTimeout(lp.timer); lp = null; } });
  document.addEventListener('click', e => { if (swallow && !e.target.closest('.peek-card')) { e.stopPropagation(); e.preventDefault(); } }, true);
  document.addEventListener('contextmenu', e => {
    const row = e.target.closest('.note-row[data-act="noteOpen"]'); if (!row) return;
    e.preventDefault();
    if (matchMedia('(pointer: fine)').matches) peek(row.dataset.id); // mouse: right-click = quick preview + actions
  });

  function peek(id) {
    const n = getNote(id); if (!n) return;
    document.querySelector('.peek')?.remove();
    const el = document.createElement('div'); el.className = 'peek';
    el.innerHTML = `<div class="peek-card"><div class="nr-title" style="font-size:18px">${esc(displayTitle(n))}</div><div class="nr-date" style="margin:2px 0 10px">${F.full(new Date(n.updatedAt))}</div>
      <div class="rich peek-body">${n.locked ? `<p class="faint">${ni('lock')} المحتوى مقفل</p>` : (n.html || '<p class="faint">لا يوجد محتوى</p>')}</div></div>
      <div class="peek-actions"><button data-pk="open">${ni('note')} فتح</button><button data-pk="pin">${ni('pin')} ${n.pinned ? 'إلغاء التثبيت' : 'تثبيت'}</button>
        <button data-pk="copy">${ni('copy')} نسخ النص</button><button data-pk="share">${ni('share')} مشاركة</button><button data-pk="del" class="danger">${ni('trash')} حذف</button></div>`;
    el.addEventListener('click', ev => {
      const b = ev.target.closest('[data-pk]'); ev.stopPropagation();
      if (b && b.dataset.pk === 'open') { el.remove(); openNote(id); return; }
      if (b && b.dataset.pk === 'pin') { n.pinned = !n.pinned; A.persist(); }
      if (b && b.dataset.pk === 'share') shareNote(n);
      if (b && b.dataset.pk === 'copy') { copyNoteText(n); el.remove(); return; }
      if (b && b.dataset.pk === 'del') trashNote(n);
      if (!ev.target.closest('.peek-card')) el.remove();
    });
    document.body.appendChild(el);
  }

  document.addEventListener('change', async e => {
    if (e.target.id !== 'notePhotoFile') return;
    const f = e.target.files[0]; e.target.value = '';
    const n = getNote(ui.page?.id);
    if (!f || !n) return;
    try {
      const blob = await A.Photos.compress(f);
      await A.Photos.put(n.id, blob);
      n.photoId = n.id; n.updatedAt = new Date().toISOString(); A.persist();
      A.toast('اترفقت الصورة بالملاحظة.');
    } catch (err) { A.toast('تعذر قراءة الصورة.'); }
  });

  // ---------- Clipboard ----------
  // iOS copies/pastes inline colours (e.g. white text from dark mode). Notes always copy and paste clean content.
  const textToHtml = t => esc(t || '').replace(/\r\n?/g, '\n').split('\n').join('<br>');
  function selectionFragment() {
    const sel = getSelection(); if (!sel.rangeCount) return '';
    const box = document.createElement('div'); box.appendChild(sel.getRangeAt(0).cloneContents()); return box.innerHTML;
  }
  function onCopyCut(e) {
    if (!e.target.closest?.('#noteBody')) return;
    const sel = getSelection(); if (!sel || sel.isCollapsed) return;
    const html = sanitize(selectionFragment()), text = plainText(html) || sel.toString();
    e.clipboardData.setData('text/plain', text);
    e.clipboardData.setData('text/html', html);
    e.preventDefault();
    if (e.type === 'cut') { document.execCommand('delete'); scheduleSave(); }
  }
  document.addEventListener('copy', onCopyCut);
  document.addEventListener('cut', onCopyCut);
  document.addEventListener('paste', e => {
    const body = e.target.closest?.('#noteBody'); if (!body || !e.clipboardData) return;
    const html = e.clipboardData.getData('text/html'), text = e.clipboardData.getData('text/plain');
    let clean = html ? sanitize(html.replace(/<!--[\s\S]*?-->/g, '')) : '';
    if (!plainText(clean).trim()) clean = textToHtml(text);
    if (!clean) return;
    e.preventDefault();
    if (!document.execCommand('insertHTML', false, clean)) {
      const sel = getSelection(); if (!sel.rangeCount) return;
      const r = sel.getRangeAt(0); r.deleteContents();
      const tpl = document.createElement('template'); tpl.innerHTML = clean; const last = tpl.content.lastChild;
      r.insertNode(tpl.content); if (last) { r.setStartAfter(last); r.collapse(true); sel.removeAllRanges(); sel.addRange(r); }
    }
    scheduleSave();
  });
  async function copyNoteText(n) {
    const body = n.locked ? (ui.pageText != null ? plainText(ui.pageText) : '') : plainText(n.html);
    const text = ((n.title || '').trim() ? n.title.trim() + '\n\n' : '') + body;
    try { await navigator.clipboard.writeText(text); }
    catch (err) { // older iOS fallback
      const ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;opacity:0;top:0';
      document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, text.length); document.execCommand('copy'); ta.remove();
    }
    A.toast('نُسخ نص الملاحظة. الصقه في أي مكان.');
  }

  // ---------- Keyboard editing (tablet/desktop) ----------
  // Markdown-style starts: "# " heading, "## " small heading, "- " or "* "
  // list, "[] " checklist, "1. " numbered list, "---" + Enter divider.
  const kbdEditing = () => A.layout && A.layout() !== 'phone';
  function clearBlock(b) {
    const sel = getSelection(), r = document.createRange(); r.selectNodeContents(b);
    sel.removeAllRanges(); sel.addRange(r); document.execCommand('delete');
  }
  function markdownStart() {
    if (!kbdEditing() || composing) return false;
    const b = currentBlock(); const root = document.getElementById('noteBody');
    let text, block = b;
    if (b) text = b.textContent; else { // first line typed straight into the editor
      const sel = getSelection(); const node = sel.anchorNode;
      if (!node || node.nodeType !== 3 || node.parentNode !== root) return false;
      text = node.textContent; block = null;
    }
    const m = /^(##|#|[-*]|\[ ?\]|1\.)[\u00a0 ]$/.exec(text); if (!m) return false;
    if (block) clearBlock(block); else { const node = getSelection().anchorNode; const r = document.createRange(); r.selectNodeContents(node); getSelection().removeAllRanges(); getSelection().addRange(r); document.execCommand('delete'); }
    const k = m[1];
    if (k === '#') document.execCommand('formatBlock', false, 'h2');
    else if (k === '##') document.execCommand('formatBlock', false, 'h3');
    else if (k === '1.') document.execCommand('insertOrderedList');
    else if (k.startsWith('[')) toggleChecklist();
    else if (!(currentBlock() && currentBlock().tagName === 'LI')) document.execCommand('insertUnorderedList');
    scheduleSave(); return true;
  }
  document.addEventListener('keydown', e => {
    if (!e.target.closest?.('#noteBody') || e.isComposing) return;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.shiftKey && e.code === 'KeyL') { e.preventDefault(); toggleChecklist(); scheduleSave(); return; }
    if (mod && e.shiftKey && e.code === 'KeyH') { e.preventDefault(); toggleMark(); scheduleSave(); return; }
    if (mod && e.shiftKey && e.code === 'Digit7') { e.preventDefault(); document.execCommand('insertOrderedList'); scheduleSave(); return; }
    if (mod && e.shiftKey && e.code === 'KeyT') { e.preventDefault(); convertToTask(); return; }
    if (mod && e.code === 'KeyB' && !e.shiftKey) { e.preventDefault(); document.execCommand('bold'); scheduleSave(); return; }
    if (mod && e.code === 'KeyI' && !e.shiftKey) { e.preventDefault(); document.execCommand('italic'); scheduleSave(); return; }
    if (e.key === 'Enter' && !e.shiftKey && kbdEditing()) {
      const b = currentBlock();
      if (b && b.textContent.trim() === '---') { e.preventDefault(); clearBlock(b); document.execCommand('insertHorizontalRule'); scheduleSave(); }
    }
  });

  // ---------- Editor events ----------
  const inNoteField = el => el.id === 'noteTitle' || el.id === 'noteBody' || el.closest?.('#noteBody');
  document.addEventListener('compositionstart', e => { if (inNoteField(e.target)) composing = true; });
  document.addEventListener('compositionupdate', e => {
    if (!inNoteField(e.target)) return;
    composing = true;
    syncEmpty(document.getElementById('noteBody'));
    requestAnimationFrame(scrollCaretIntoView);
  });
  document.addEventListener('input', e => {
    const el = e.target;
    if (el.id === 'notesSearch') { ui.notes.q = el.value; const l = document.getElementById('notesList'); if (l) l.innerHTML = listHtml(); return; }
    if (inNoteField(el)) {
      if (e.isComposing) composing = true;
      if (el.id === 'noteBody' && e.inputType === 'insertText' && e.data === ' ') markdownStart();
      syncEmpty(document.getElementById('noteBody'));
      scheduleSave();
      requestAnimationFrame(scrollCaretIntoView);
    }
  });
  // Keyboard dictation (iOS) ends with compositionend: only then autosave,
  // so the dictated text is saved whole and persists on reopening.
  document.addEventListener('compositionend', e => {
    if (!inNoteField(e.target)) return;
    composing = false;
    syncEmpty(document.getElementById('noteBody'));
    requestAnimationFrame(scrollCaretIntoView);
    if (flushAfterCompose) { flushAfterCompose = false; flushSave(); } else scheduleSave();
    if (pendingClose) { pendingClose = false; closeNote(); }
  });
  document.addEventListener('change', e => {
    const el = e.target; if (!el.dataset.nset) return;
    const n = getNote(ui.page?.id); if (!n) return;
    n[el.dataset.nset] = el.value || null; A.persist();
  });
  document.addEventListener('keydown', e => {
    if (e.target.id === 'noteTitle' && e.key === 'Enter') { e.preventDefault(); const b = document.getElementById('noteBody'); b.focus(); getSelection().collapse(b, 0); }
    if (e.target.id === 'pinInput' && e.key === 'Enter') { e.preventDefault(); EXT.acts.pinSubmit(); }
    if (e.target.closest?.('#noteBody') && e.key === 'Enter') {
      setTimeout(() => { const li = currentBlock(); if (li && li.tagName === 'LI') li.removeAttribute('data-done'); }, 0);
    }
  });
  // Tap on a checklist box toggles it; done items move to the bottom.
  document.addEventListener('click', e => {
    const li = e.target.closest('#noteBody ul.chk > li'); if (!li) return;
    const r = li.getBoundingClientRect(), rtl = getComputedStyle(li).direction === 'rtl';
    const onBox = rtl ? e.clientX > r.right - 34 : e.clientX < r.left + 34;
    if (!onBox) return;
    e.preventDefault();
    const ul = li.parentNode, done = li.getAttribute('data-done') === '1';
    if (done) { li.removeAttribute('data-done'); const firstDone = ul.querySelector('li[data-done="1"]'); ul.insertBefore(li, firstDone); }
    else { li.setAttribute('data-done', '1'); ul.appendChild(li); }
    scheduleSave();
  });
  // Formatting toolbar (pointerdown keeps the selection in the editor).
  document.addEventListener('pointerdown', e => {
    const b = e.target.closest('#fmtBar [data-fmt]'); if (!b) return;
    e.preventDefault(); applyFmt(b.dataset.fmt);
  });
  document.addEventListener('focusin', e => {
    if (e.target.id === 'noteBody') { const bar = document.getElementById('fmtBar'); if (bar) { bar.hidden = false; placeToolbar(); } syncEmpty(e.target); setTimeout(scrollCaretIntoView, 350); }
  });
  document.addEventListener('focusout', e => {
    if (e.target.id === 'noteBody') setTimeout(() => { const bar = document.getElementById('fmtBar'); if (bar && document.activeElement?.id !== 'noteBody') bar.hidden = true; }, 120);
    if (e.target.id === 'noteTitle' || e.target.id === 'noteBody') flushSave();
  });
  EXT.onHidden.push(flushSave);
  window.addEventListener('pagehide', flushSave);

  // Test hook (used by the automated browser tests only).
  window.__egoNotes = { sanitize, plainText, displayTitle, flushSave, isUnlocked: () => !!sessionKey };
});
