/* EGO FOCUS — مشاريعي (5.8, redesigned 5.9)
   All your GitHub projects in the app: pulled from the public GitHub API
   (no sign-in), pinned / renamed / coloured / hidden as you like (synced),
   opened inside the app, linked to tasks and notes, with the last deploy's
   status and open pull requests. Private repositories can be added by link. */
(window.EGO_PLUGINS = window.EGO_PLUGINS || []).push(function (A) {
  'use strict';
  const { ui, esc, icon, EXT } = A;
  const C = window.EGOCore;
  const API = 'https://api.github.com';
  const COLORS = ['#2F7D5B', '#2B5CB8', '#C4561E', '#8E44AD', '#D1343A', '#1E7B85', '#B8860B', '#555555'];
  const PI = {
    proj: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    ext: '<path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    code: '<path d="M8 7l-5 5 5 5"/><path d="M16 7l5 5-5 5"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a14 14 0 0 1 0 18a14 14 0 0 1 0-18"/>',
    more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
    pin: '<path d="M12 3l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.4 6.8 19.2l1-5.9L3.5 9.2l5.9-.8z"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>'
  };
  const pi = n => '<svg class="i" viewBox="0 0 24 24" aria-hidden="true">' + PI[n] + '</svg>';
  const prevIcon = EXT.icon;
  EXT.icon = n => PI[n] ? pi(n) : (prevIcon ? prevIcon(n) : '');

  // ---------- Data ----------
  // db.projects (synced): your settings per project — { id, repo, name, color,
  // pinned, hidden, url, codeUrl, manual, desc, updatedAt }. GitHub's list is
  // cached on this device only.
  const CACHE = 'egofocus.gh.v1', RECENT = 'egofocus.projRecent', STATUS = 'egofocus.ghStatus.v1';
  const rd = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  const wr = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const user = () => String(A.db.settings.ghUser || '').trim();
  const mine = () => (A.db.projects = Array.isArray(A.db.projects) ? A.db.projects : []);
  const nowISO = () => A.now().toISOString();
  let loading = false, lastError = '';

  function pagesUrl(r) {
    if (r.homepage && /^https?:\/\//.test(r.homepage)) return r.homepage;
    if (!r.has_pages) return '';
    const o = r.owner.login.toLowerCase();
    return r.name.toLowerCase() === o + '.github.io' ? `https://${o}.github.io/` : `https://${o}.github.io/${r.name}/`;
  }
  // Merge GitHub's list with your own settings into what the screen shows.
  function list() {
    const cache = rd(CACHE), gh = (cache && cache.user === user() && cache.repos) || [];
    const own = new Map(mine().map(p => [p.id, p]));
    const out = gh.map(r => {
      const id = 'gh-' + r.name, p = own.get(id) || {};
      own.delete(id);
      return { id, repo: r.full_name, name: p.name || r.name, desc: r.description || '', color: p.color || '', pinned: !!p.pinned, hidden: !!p.hidden,
        url: p.url || pagesUrl(r), codeUrl: r.html_url, pushed: r.pushed_at, openIssues: r.open_issues_count, private: r.private, fork: r.fork, lang: r.language, manual: false };
    });
    for (const p of own.values()) if (p.manual) out.push({ id: p.id, repo: p.repo || '', name: p.name, desc: p.desc || '', color: p.color || '', pinned: !!p.pinned, hidden: !!p.hidden,
      url: p.url || '', codeUrl: p.codeUrl || '', pushed: p.updatedAt, manual: true });
    return out;
  }
  const byId = id => list().find(p => p.id === id);
  function setMine(id, patch) {
    const arr = mine(); let p = arr.find(x => x.id === id);
    if (!p) { p = { id }; arr.push(p); }
    Object.assign(p, patch, { updatedAt: nowISO() });
    A.persist();
  }
  async function gh(path) {
    const r = await fetch(API + path, { headers: { Accept: 'application/vnd.github+json' } });
    if (r.status === 403 || r.status === 429) { const e = new Error('limit'); e.limit = true; throw e; }
    if (!r.ok) { const e = new Error('HTTP ' + r.status); e.status = r.status; throw e; }
    return r.json();
  }
  async function refresh(force) {
    const u = user(); if (!u || loading) return;
    const cache = rd(CACHE);
    if (!force && cache && cache.user === u && Date.now() - cache.at < 3600000) return;
    loading = true; lastError = ''; if (ui.tab === 'projects') A.render();
    try {
      let repos = [];
      for (let page = 1; page <= 3; page++) {
        const part = await gh(`/users/${encodeURIComponent(u)}/repos?per_page=100&sort=pushed&page=${page}`);
        repos = repos.concat(part); if (part.length < 100) break;
      }
      wr(CACHE, { user: u, at: Date.now(), repos: repos.map(r => ({ name: r.name, full_name: r.full_name, description: r.description, homepage: r.homepage, has_pages: r.has_pages,
        owner: { login: r.owner.login }, html_url: r.html_url, pushed_at: r.pushed_at, open_issues_count: r.open_issues_count, private: r.private, fork: r.fork, language: r.language })) });
    } catch (e) {
      lastError = e.limit ? 'GitHub وصل لحد الطلبات لساعة — بيظهر آخر نسخة محفوظة.' : e.status === 404 ? 'مفيش حساب GitHub بالاسم ده.' : 'مش قادر أوصل لـ GitHub دلوقتي.';
    }
    loading = false; A.render();
  }
  // Last deploy (latest Actions run) + open pull requests, cached 30 minutes.
  async function status(p, force) {
    if (!p.repo) return null;
    const all = rd(STATUS) || {}, s = all[p.repo];
    if (!force && s && Date.now() - s.at < 1800000) return s;
    try {
      const [runs, pulls] = await Promise.all([gh(`/repos/${p.repo}/actions/runs?per_page=1`), gh(`/repos/${p.repo}/pulls?state=open&per_page=50`)]);
      const r = (runs.workflow_runs || [])[0];
      const out = { at: Date.now(), run: r ? { name: r.name, status: r.status, conclusion: r.conclusion, when: r.updated_at, url: r.html_url } : null, prs: Array.isArray(pulls) ? pulls.length : null };
      all[p.repo] = out; wr(STATUS, all); return out;
    } catch (e) { return s || null; }
  }
  function statusChip(s) {
    if (!s || !s.run) return '';
    const r = s.run, run = r.status !== 'completed', ok = r.conclusion === 'success';
    const cls = run ? 'run' : ok ? 'ok' : 'bad', txt = run ? 'بيتنشر…' : ok ? 'النشر ناجح' : 'النشر فشل';
    return `<span class="pj-st ${cls}" title="${esc(r.name || '')} · ${esc(C.Format.arabicDateTime(new Date(r.when)))}">${txt}</span>`;
  }
  const ago = iso => {
    if (!iso) return '';
    const m = Math.round((Date.now() - new Date(iso)) / 60000);
    return m < 60 ? 'من ' + Math.max(1, m) + ' دقيقة' : m < 1440 ? 'من ' + Math.round(m / 60) + ' ساعة' : m < 43200 ? 'من ' + Math.round(m / 1440) + ' يوم' : C.Format.arabicDateTime(new Date(iso));
  };
  const colorOf = p => p.color || COLORS[[...p.id].reduce((a, c) => a + c.charCodeAt(0), 0) % COLORS.length];
  const initials = p => esc(String(p.name).trim().replace(/[-_.]+/g, ' ').split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase() || '؟');

  // 5.8.2: ids used a «:» (gh:Name, m:…), which sync can't carry — so
  // nothing about projects reached your other devices. Rename them once
  // (tasks, notes and the recent list follow).
  (function migrateIds() {
    const fix = id => typeof id === 'string' && /^(gh|m):/.test(id) ? id.replace(/^(gh|m):/, '$1-') : id;
    let changed = false;
    for (const p of mine()) { const n = fix(p.id); if (n !== p.id) { p.id = n; p.updatedAt = nowISO(); changed = true; } }
    for (const t of A.db.tasks) { const n = fix(t.projectId); if (n !== t.projectId) { t.projectId = n; t.updatedAt = nowISO(); changed = true; } }
    for (const x of A.db.notes || []) { const n = fix(x.projectId); if (n !== x.projectId) { x.projectId = n; x.updatedAt = nowISO(); changed = true; } }
    const r = rd(RECENT); if (r && r.some(id => fix(id) !== id)) wr(RECENT, r.map(fix));
    if (changed) A.persist();
  })();

  // ---------- Recently opened (this device) ----------
  const recent = () => (rd(RECENT) || []).filter(id => byId(id));
  const touch = id => wr(RECENT, [id, ...(rd(RECENT) || []).filter(x => x !== id)].slice(0, 8));

  // ---------- Opening ----------
  function openProject(id, inside) {
    const p = byId(id); if (!p) return;
    touch(id);
    if (!p.url) { if (p.codeUrl) window.open(p.codeUrl, '_blank', 'noopener'); return; }
    if (inside === false) { window.open(p.url, '_blank', 'noopener'); return; }
    if (!A.closeAnyPage()) return;
    ui.page = { type: 'project', id, view: 'site' }; ui.pjBarPeek = true; A.render();
    setTimeout(() => { ui.pjBarPeek = false; const b = document.querySelector('.pj-dbar.pj-peek'); if (b) b.classList.remove('pj-peek'); }, 2200);
  }
  function openDetails(id) {
    if (!A.closeAnyPage()) return;
    touch(id); ui.page = { type: 'project', id, view: 'info' }; A.render();
    const p = byId(id); if (p) status(p).then(() => { if (ui.page && ui.page.id === id) A.render(); });
  }

  // ---------- Views (5.9: professional redesign) ----------
  const LANG = { JavaScript: '#E8C547', TypeScript: '#3178C6', HTML: '#E34C26', CSS: '#563D7C', Python: '#3572A5', Swift: '#F05138', Kotlin: '#A97BFF', Java: '#B07219', Dart: '#00B4AB', Go: '#00ADD8', Shell: '#89E051', Vue: '#41B883' };
  const LAYOUT = 'egofocus.pjLayout', SORT = 'egofocus.pjSort', FLOAT = 'egofocus.pjFloat';
  const layout = () => rd(LAYOUT) === 'list' ? 'list' : 'grid';
  const sortBy = () => rd(SORT) || 'pushed';
  const stOf = p => (rd(STATUS) || {})[p.repo];
  const openTasks = p => A.db.tasks.filter(t => t.projectId === p.id && !t.completed).length;
  const needsEye = p => { const s = stOf(p); return !!(s && ((s.run && s.run.status === 'completed' && s.run.conclusion !== 'success') || s.prs)); };
  const FILTERS = [['all', 'الكل'], ['pinned', 'المثبّتة'], ['site', 'ليها موقع'], ['tasks', 'فيها مهام'], ['eye', 'محتاجة انتباه']];
  const passFilter = (p, f) => f === 'pinned' ? p.pinned : f === 'site' ? !!p.url : f === 'tasks' ? openTasks(p) > 0 : f === 'eye' ? needsEye(p) : true;
  function sorted(arr) {
    const k = sortBy();
    return arr.slice().sort(k === 'name' ? (a, b) => String(a.name).localeCompare(String(b.name), 'ar')
      : k === 'tasks' ? (a, b) => openTasks(b) - openTasks(a) || new Date(b.pushed || 0) - new Date(a.pushed || 0)
      : (a, b) => new Date(b.pushed || 0) - new Date(a.pushed || 0));
  }
  function metaBits(p, compact) {
    const s = stOf(p), n = openTasks(p), out = [];
    if (compact) {
      const st = statusChip(s); if (st) out.push(st);
      if (n) out.push(`<span class="pj-cnt">${icon('list')}${n}</span>`);
      if (p.pushed) out.push(`<span>${esc(ago(p.pushed))}</span>`);
      if (p.lang) out.push(`<span class="pj-lang"><i style="background:${LANG[p.lang] || '#8A8A8A'}"></i>${esc(p.lang)}</span>`);
      return out.join('');
    }
    if (p.lang) out.push(`<span class="pj-lang"><i style="background:${LANG[p.lang] || '#8A8A8A'}"></i>${esc(p.lang)}</span>`);
    if (p.pushed) out.push(`<span>${esc(ago(p.pushed))}</span>`);
    if (n) out.push(`<span class="pj-cnt">${icon('list')}${n}</span>`);
    if (s && s.prs) out.push(`<span class="pj-cnt pr">${pi('code')}<bdi dir="ltr">${s.prs} PR</bdi></span>`);
    const st = statusChip(s); if (st) out.push(st);
    if (p.private) out.push('<span>خاص</span>');
    return out.join('');
  }
  function card(p) {
    const lay = layout();
    if (lay === 'list') return `<div class="pj-card pj-row ${p.hidden ? 'is-hidden' : ''}" style="--pc:${colorOf(p)}">
      <button class="pj-main" data-act="pjInfo" data-id="${esc(p.id)}"><span class="pj-ico">${initials(p)}</span>
        <span class="pj-txt"><b>${p.pinned ? pi('pin') : ''}${esc(p.name)}</b><span class="pj-meta">${metaBits(p, true)}</span></span></button>
      <div class="pj-acts">${p.url ? `<button class="pj-open" data-act="pjOpen" data-id="${esc(p.id)}" aria-label="افتح">${pi('globe')}</button>` : ''}
        <button class="pj-more" data-act="pjEdit" data-id="${esc(p.id)}" aria-label="تعديل">${pi('more')}</button></div></div>`;
    return `<div class="pj-card ${p.hidden ? 'is-hidden' : ''}" style="--pc:${colorOf(p)}">
      <button class="pj-main" data-act="pjInfo" data-id="${esc(p.id)}"><span class="pj-ico">${initials(p)}</span>
        <span class="pj-txt"><b>${p.pinned ? pi('pin') : ''}${esc(p.name)}</b><small>${esc(p.desc || (p.manual ? 'رابط مضاف يدوي' : p.repo))}</small></span></button>
      <div class="pj-meta">${metaBits(p)}</div>
      <div class="pj-acts">${p.url ? `<button class="pj-open" data-act="pjOpen" data-id="${esc(p.id)}">${pi('globe')} افتح</button>` : `<button class="pj-detail" data-act="pjInfo" data-id="${esc(p.id)}">التفاصيل</button>`}
        ${p.codeUrl ? `<a class="pj-code" href="${esc(p.codeUrl)}" target="_blank" rel="noopener" data-act="pjTouch" data-id="${esc(p.id)}" aria-label="الكود">${pi('code')}</a>` : ''}
        <button class="pj-more" data-act="pjEdit" data-id="${esc(p.id)}" aria-label="تعديل">${pi('more')}</button></div></div>`;
  }
  const skeleton = n => `<div class="pj-grid">${Array.from({ length: n }, () => '<div class="pj-card pj-skel"><span></span><span></span><span></span></div>').join('')}</div>`;
  function view() {
    const q = C.normalizeLetters(ui.pjQ || '').toLowerCase();
    const all = list(), visible = all.filter(p => !p.hidden);
    const f = ui.pjFilter || 'all';
    const match = p => !q || C.normalizeLetters([p.name, p.desc, p.repo, p.lang].join(' ')).toLowerCase().includes(q);
    const shown = sorted(all.filter(p => match(p) && (ui.pjHidden || !p.hidden) && passFilter(p, f)));
    const pinned = f === 'all' ? shown.filter(p => p.pinned) : [], rest = f === 'all' ? shown.filter(p => !p.pinned) : shown;
    const cache = rd(CACHE);
    let html = `<main class="view projects-view"><div class="page-head"><div><h1>مشاريعي</h1><p class="subtle">${user() ? 'github.com/' + esc(user()) : 'كل مشاريعك في مكان واحد'}</p></div>
      <div class="head-acts"><button class="icon-btn ${loading ? 'spin' : ''}" data-act="pjRefresh" aria-label="تحديث">${pi('refresh')}</button><button class="icon-btn" data-act="pjAdd" aria-label="إضافة رابط">${icon('plus')}</button></div></div>`;
    if (!user()) return html + `<form class="pj-user" data-form="ghuser"><span class="pj-user-ico">${pi('proj')}</span><b>اربط حساب GitHub</b><p>اكتب اسم حسابك وهجيب كل مشاريعك العامة، تفتحها من جوه التطبيق وتربطها بمهامك وملاحظاتك.</p><input id="ghUserIn" placeholder="مثلاً Egiz3095" autocomplete="username"><button type="submit">جيب المشاريع</button></form></main>`;
    if (visible.length) {
      const sites = visible.filter(p => p.url).length, tasks = visible.reduce((a, p) => a + openTasks(p), 0), eye = visible.filter(needsEye).length;
      const tile = (v, label, key, cls = '') => `<button class="pj-stat ${cls} ${f === key ? 'on' : ''}" data-act="pjFilter" data-v="${key}"><b>${v}</b><span>${label}</span></button>`;
      html += `<div class="pj-stats">${tile(visible.length, 'مشروع', 'all')}${tile(sites, 'ليها موقع', 'site')}${tile(tasks, 'مهمة مفتوحة', 'tasks')}${tile(eye, 'محتاجة انتباه', 'eye', eye ? 'warn' : '')}</div>`;
    }
    html += `<div class="pj-tools"><div class="pj-search">${icon('search')}<input id="pjSearch" placeholder="ابحث في المشاريع" value="${esc(ui.pjQ || '')}" autocomplete="off"></div>
      <label class="pj-sort" aria-label="الترتيب"><select data-pj="sort">${[['pushed', 'آخر تعديل'], ['name', 'الاسم'], ['tasks', 'الأكثر مهام']].map(([k, l]) => `<option value="${k}" ${sortBy() === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <button class="icon-btn pj-lay" data-act="pjLayout" aria-label="${layout() === 'list' ? 'عرض كروت' : 'عرض قايمة'}">${layout() === 'list' ? pi('proj') : icon('list')}</button></div>
      <div class="pj-filters">${FILTERS.map(([k, l]) => `<button class="pj-f ${f === k ? 'on' : ''}" data-act="pjFilter" data-v="${k}">${l}</button>`).join('')}</div>`;
    if (loading && !all.length) html += skeleton(4);
    if (lastError) html += `<p class="pj-note warn">${esc(lastError)}</p>`;
    if (!all.length && !loading) html += A.empty('list', 'مفيش مشاريع لسه', 'اضغط ⟳ عشان أجيبها من GitHub، أو + عشان تضيف رابط.');
    else if (all.length && !shown.length) html += `<div class="pj-none">مفيش مشاريع بالشكل ده. <button class="text-btn" data-act="pjFilter" data-v="all">اعرض الكل</button></div>`;
    const cls = 'pj-grid' + (layout() === 'list' ? ' as-list' : '');
    if (pinned.length) html += `<div class="sec-title">المثبّتة</div><div class="${cls}">${pinned.map(card).join('')}</div>`;
    if (rest.length) html += `<div class="sec-title">${pinned.length ? 'باقي المشاريع' : f === 'all' ? 'كل المشاريع' : FILTERS.find(x => x[0] === f)[1] + ' · ' + rest.length}</div><div class="${cls}">${rest.map(card).join('')}</div>`;
    const hid = all.filter(p => p.hidden).length;
    if (hid) html += `<button class="text-btn pj-toggle" data-act="pjShowHidden">${ui.pjHidden ? 'اخفي المخفية' : 'اعرض المخفية (' + hid + ')'}</button>`;
    if (cache) html += `<p class="subtle pj-note">آخر تحديث من GitHub ${esc(ago(new Date(cache.at).toISOString()))}. المستودعات الخاصة مش بتظهر هنا — ضيفها برابط من +.</p>`;
    // Deploy status of pinned projects, fetched in the background (cached 30 min).
    const stale = all.filter(p => p.pinned).slice(0, 8).filter(p => p.repo && !(stOf(p) && Date.now() - stOf(p).at < 1800000));
    if (stale.length && !view.busy) { view.busy = true; Promise.all(stale.map(p => status(p))).then(() => { view.busy = false; if (ui.tab === 'projects' && !ui.sheet) A.render(); }); }
    return html + '</main>';
  }
  EXT.views.projects = () => { if (!rd(CACHE) && user() && !loading && !lastError) setTimeout(() => refresh(false), 0); return view(); };
  EXT.tabs.push({ id: 'projects', title: 'المشاريع', icon: 'proj', at: 3 });

  // ---------- Full-screen viewer (5.9.3) ----------
  // The sites live in their own layer (#pjHost) outside the app's markup, so
  // the app redrawing (a sync, a timer…) no longer reloads the site you're in.
  // The last few stay alive: going back and reopening is instant.
  const EDGE = 'egofocus.pjEdge';
  const edgeOn = () => rd(EDGE) !== false;
  const KEEP = 3;
  let alive = []; // ids, most recent first
  function hostEl() {
    let h = document.getElementById('pjHost');
    if (!h) { h = document.createElement('div'); h.id = 'pjHost'; h.setAttribute('aria-hidden', 'false'); document.body.appendChild(h); }
    return h;
  }
  function syncHost() {
    const h = hostEl();
    const on = !!(ui.page && ui.page.type === 'project' && ui.page.view === 'site');
    const ids = on ? [ui.page.id].concat(ui.page.split && byId(ui.page.split) ? [ui.page.split] : []) : [];
    for (const id of ids) alive = [id, ...alive.filter(x => x !== id)];
    alive = alive.filter(id => byId(id) && byId(id).url);
    const keep = new Set([...ids, ...alive.filter(id => !ids.includes(id)).slice(0, Math.max(0, KEEP - ids.length))]);
    alive = alive.filter(id => keep.has(id));
    for (const f of [...h.querySelectorAll('iframe.pj-frame')]) if (!keep.has(f.dataset.id)) f.remove();
    for (const id of keep) {
      const p = byId(id);
      let f = h.querySelector(`iframe.pj-frame[data-id="${CSS.escape(id)}"]`);
      if (f && f.dataset.url !== p.url) { f.remove(); f = null; }
      if (!f) {
        f = document.createElement('iframe'); f.className = 'pj-frame'; f.dataset.id = id; f.dataset.url = p.url;
        f.title = p.name; f.referrerPolicy = 'no-referrer'; f.src = p.url;
        f.addEventListener('load', () => { f.classList.add('loaded'); const hh = document.getElementById('pjHost'); if (hh && ![...hh.querySelectorAll('iframe.pj-frame.on')].some(x => !x.classList.contains('loaded'))) hh.classList.remove('loading'); });
        h.appendChild(f);
      }
      f.classList.toggle('on', ids.includes(id));
      f.style.order = ids.indexOf(id);
    }
    h.classList.toggle('on', on);
    h.classList.toggle('split', ids.length === 2);
    h.style.setProperty('--pc', on ? colorOf(byId(ids[0])) : '');
    h.classList.toggle('loading', on && ids.some(id => { const f = h.querySelector(`iframe.pj-frame[data-id="${CSS.escape(id)}"]`); return f && !f.classList.contains('loaded'); }));
  }
  const prevAfter = EXT.afterRender;
  EXT.afterRender = () => { if (prevAfter) prevAfter(); syncHost(); };

  function sdot(p) {
    const s = stOf(p); if (!s || !s.run) return '';
    const run = s.run.status !== 'completed', bad = !run && s.run.conclusion !== 'success';
    return run ? '<i class="pj-sdot run" title="بيتنشر دلوقتي"></i>' : bad ? '<i class="pj-sdot bad" title="آخر نشر فشل"></i>' : '<i class="pj-sdot ok" title="آخر نشر ناجح"></i>';
  }
  function siteView(p) {
    // Refresh the deploy status in the background (cached 30 min) — the dot updates on its own.
    if (p.repo && !(stOf(p) && Date.now() - stOf(p).at < 1800000) && !siteView.busy) { siteView.busy = true; status(p).then(() => { siteView.busy = false; if (ui.page && ui.page.view === 'site') A.render(); }); }
    const pos = rd(FLOAT) || { side: 'l', y: 0.5 };
    const sp = ui.page.split && byId(ui.page.split);
    const s = stOf(p), stTxt = s && s.run ? (s.run.status !== 'completed' ? 'بيتنشر دلوقتي…' : s.run.conclusion === 'success' ? 'آخر نشر ناجح · ' + ago(s.run.when) : 'آخر نشر فشل · ' + ago(s.run.when)) : '';
    const others = list().filter(x => x.url && !x.hidden && x.id !== p.id);
    // Desktop: a slim bar that slides down when the mouse reaches the top.
    const dbar = `<div class="pj-hot"></div><div class="pj-dbar ${ui.pjBarPeek ? 'pj-peek' : ''}" style="--pc:${colorOf(p)}">
        <button class="pj-db" data-act="pjBack" title="رجوع (Esc)">${icon('prev')}<span>رجوع</span></button>
        <div class="pj-dname"><span class="pj-ico sm">${initials(p)}${sdot(p)}</span><b>${esc(p.name)}</b>${stTxt ? `<small>${esc(stTxt)}</small>` : ''}${sp ? `<em>|</em><span class="pj-ico sm" style="--pc:${colorOf(sp)};background:${colorOf(sp)}">${initials(sp)}${sdot(sp)}</span><b>${esc(sp.name)}</b>` : ''}</div>
        <button class="pj-db ic" data-act="pjReload" title="تحديث">${pi('refresh')}</button>
        <button class="pj-db ic" data-act="pjInfo" data-id="${esc(p.id)}" title="التفاصيل">${pi('proj')}</button>
        <a class="pj-db ic" href="${esc(p.url)}" target="_blank" rel="noopener" title="افتح في تبويب جديد">${pi('ext')}</a>
        ${sp ? `<button class="pj-db" data-act="pjSplitOff" title="اقفل التقسيم">${icon('x')}<span>مشروع واحد</span></button>`
          : others.length ? `<label class="pj-db pj-splitpick" title="افتح مشروع تاني جنبه">${pi('proj')}<span>جنب بعض</span><select data-pj="split"><option value="">اختار مشروع…</option>${others.map(x => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('')}</select></label>` : ''}
      </div>`;
    const edge = edgeOn() ? `<div class="pj-edge" aria-hidden="true"><span class="pj-edge-ind">${icon('prev')}</span></div>` : '';
    return `<section class="page project-page site full" style="--pc:${colorOf(p)}">${dbar}${edge}
      <div class="pj-float ${pos.side === 'r' ? 'r' : 'l'} ${ui.pjMenu ? 'open' : ''}" style="top:${Math.round(Math.min(.9, Math.max(.08, pos.y)) * 100)}%; --pc:${colorOf(p)}">
        <button class="pj-fb grip" data-act="pjMenu" aria-label="خيارات المشروع"><span class="pj-fdot">${initials(p)}</span>${sdot(p)}</button>
        <div class="pj-fmenu" role="menu">
          <div class="pj-fhead"><span class="pj-ico sm">${initials(p)}</span><div><b>${esc(p.name)}</b><small>${stTxt ? esc(stTxt) : `<span dir="ltr">${esc(String(p.url).replace(/^https?:\/\//, '').replace(/\/$/, ''))}</span>`}</small></div></div>
          <div class="pj-fgrid">
            <button class="pj-fi main" data-act="pjBack"><i>${icon('prev')}</i><span>رجوع</span></button>
            <button class="pj-fi" data-act="pjReload"><i>${pi('refresh')}</i><span>تحديث</span></button>
            <button class="pj-fi" data-act="pjInfo" data-id="${esc(p.id)}"><i>${pi('proj')}</i><span>التفاصيل</span></button>
            <span class="pj-frame-note pj-fi"><a href="${esc(p.url)}" target="_blank" rel="noopener"><i>${pi('ext')}</i><span>تبويب جديد</span></a></span>
          </div>
          <button class="pj-fopt" data-act="pjEdgeToggle"><span>السحب من حافة الشاشة للرجوع</span><i class="pj-tg ${edgeOn() ? 'on' : ''}"></i></button>
          <small class="pj-fhint">اسحب الدايرة لأي مكان على الحافة · لو الموقع ما ظهرش افتحه في تبويب جديد</small></div></div></section>`;
  }

  function page() {
    const p = byId(ui.page.id); if (!p) { ui.page = null; return ''; }
    const head = `<div class="page-bar"><button class="back" data-act="pjBack">${icon('prev')}<span>رجوع</span></button><h2>${esc(p.name)}</h2>
      <div class="pj-bar-acts">${ui.page.view === 'site' ? `<button class="icon-btn" data-act="pjInfo" data-id="${esc(p.id)}" aria-label="تفاصيل">${pi('more')}</button>` : p.url ? `<button class="icon-btn" data-act="pjOpen" data-id="${esc(p.id)}" aria-label="افتح">${pi('globe')}</button>` : ''}
      ${p.url ? `<a class="icon-btn" href="${esc(p.url)}" target="_blank" rel="noopener" aria-label="افتح في تبويب جديد">${pi('ext')}</a>` : ''}</div></div>`;
    if (ui.page.view === 'site') return siteView(p);
    const s = stOf(p);
    const tasks = A.db.tasks.filter(t => t.projectId === p.id).sort((a, b) => (a.completed - b.completed) || (new Date(a.due) - new Date(b.due)));
    const notes = (A.db.notes || []).filter(n => n.projectId === p.id);
    const done = tasks.filter(t => t.completed).length, open = tasks.length - done, pct = tasks.length ? Math.round(done / tasks.length * 100) : 0;
    const overdue = tasks.filter(t => !t.completed && new Date(t.due) < A.now()).length;
    const gl = (path, label, ic) => p.repo ? `<a class="pj-link" href="https://github.com/${esc(p.repo)}${path}" target="_blank" rel="noopener">${pi(ic)}<span>${label}</span></a>` : '';
    const runTxt = s && s.run ? (s.run.status !== 'completed' ? 'بيتنشر…' : s.run.conclusion === 'success' ? 'ناجح' : 'فشل') : s ? 'مفيش' : '…';
    const runCls = s && s.run ? (s.run.status !== 'completed' ? 'run' : s.run.conclusion === 'success' ? 'ok' : 'bad') : '';
    return `<section class="page project-page">${head}<div class="page-body">
      <div class="pj-hero" style="--pc:${colorOf(p)}"><span class="pj-ico big">${initials(p)}</span><div class="pj-hero-txt"><b>${esc(p.name)}</b>
        ${p.repo ? `<span class="pj-repo" dir="ltr">${esc(p.repo)}</span>` : ''}<p>${esc(p.desc || (p.manual ? 'رابط مضاف يدوي' : ''))}</p>
        <div class="pj-pills">${p.lang ? `<span class="pj-lang"><i style="background:${LANG[p.lang] || '#8A8A8A'}"></i>${esc(p.lang)}</span>` : ''}${p.pinned ? `<span>${pi('pin')} مثبّت</span>` : ''}${p.private ? '<span>خاص</span>' : ''}${p.pushed ? `<span>اتعدّل ${esc(ago(p.pushed))}</span>` : ''}</div></div></div>
      <div class="pj-btns" style="--pc:${colorOf(p)}">${p.url ? `<button class="btn-primary pj-go" data-act="pjOpen" data-id="${esc(p.id)}">${pi('globe')} افتح الموقع</button>` : ''}
        ${p.codeUrl ? `<a class="btn-soft" href="${esc(p.codeUrl)}" target="_blank" rel="noopener">${pi('code')} الكود</a>` : ''}</div>
      <div class="pj-kpis">
        <div class="pj-kpi"><b>${open}</b><span>مهام مفتوحة</span>${overdue ? `<small class="bad">${overdue} متأخرة</small>` : ''}</div>
        <div class="pj-kpi"><b>${pct}%</b><span>اتنجز</span><i class="pj-bar"><i style="width:${pct}%"></i></i></div>
        ${p.repo ? `<div class="pj-kpi"><b class="${runCls}">${runTxt}</b><span>آخر نشر</span>${s && s.run ? `<small>${esc(ago(s.run.when))}</small>` : ''}</div>
        <div class="pj-kpi"><b>${s && s.prs != null ? s.prs : '—'}</b><span>Pull requests</span></div>` : ''}
      </div>
      ${p.repo ? `<div class="pj-links">${gl('/actions', 'Actions', 'refresh')}${gl('/pulls', 'Pull requests', 'code')}${gl('/issues', 'Issues', 'more')}${gl('/commits', 'Commits', 'link')}</div>` : ''}
      <div class="group-title">المهام <small>(${open} مفتوحة${done ? ' · ' + done + ' خلصانة' : ''})</small></div>
      <div class="group">${tasks.length ? tasks.slice(0, 30).map(t => `<div class="item pj-task ${t.completed ? 'done' : ''} ${!t.completed && new Date(t.due) < A.now() ? 'late' : ''}"><button class="check ${t.completed ? 'on' : ''}" data-act="toggle" data-id="${t.id}" aria-label="${t.completed ? 'إعادة فتح' : 'إكمال'} ${esc(t.title)}">${icon('check')}</button><button class="pj-task-t" data-act="edit" data-id="${t.id}"><span>${esc(t.title)}</span><small>${esc(C.Format.arabicDateTime(new Date(t.due)))}</small></button></div>`).join('') : '<div class="item subtle">مفيش مهام مربوطة — اختار المشروع من «تفاصيل اختيارية» في أي مهمة، أو ضيف واحدة من هنا.</div>'}
        <button class="item btn" data-act="pjNewTask" data-id="${esc(p.id)}">${icon('plus')} مهمة جديدة للمشروع</button></div>
      <div class="group-title">الملاحظات</div>
      <div class="group">${notes.map(n => `<div class="item pj-note-row"><button class="text-btn" data-act="pjNoteOpen" data-id="${n.id}">${esc((n.title || '').trim() || 'ملاحظة بدون عنوان')}</button><button class="text-btn sub-del" data-act="pjNoteUnlink" data-id="${n.id}" data-p="${esc(p.id)}" aria-label="فك الربط">${icon('x')}</button></div>`).join('')}
        <button class="item btn" data-act="pjNoteLink" data-id="${esc(p.id)}">${pi('link')} اربط ملاحظة</button></div>
      ${p.repo ? `<div class="group-title">الحالة</div><div class="group"><button class="item btn" data-act="pjStatus" data-id="${esc(p.id)}">${pi('refresh')} حدّث حالة النشر والـ PRs</button></div>` : ''}
      <div class="group pj-edit-group"><button class="item btn" data-act="pjEdit" data-id="${esc(p.id)}">${pi('more')} الاسم واللون والتثبيت</button></div>
    </div></section>`;
  }
  const prevPage = EXT.page;
  EXT.page = () => (ui.page && ui.page.type === 'project') ? page() : (prevPage ? prevPage() : '');
  const prevBack = EXT.acts.noteBack;
  EXT.acts.noteBack = (el, e) => { if (ui.page && ui.page.type === 'project') { ui.page = null; A.render(); return; } if (prevBack) prevBack(el, e); };

  // ---------- Sheets ----------
  EXT.sheets.pjEdit = function () {
    const p = byId(ui.pjEdit); if (!p) return '';
    return `<div class="sheet-bar"><button data-act="close">إغلاق</button><h3>المشروع</h3>${p.manual ? `<button class="danger-text" data-act="pjDelete" data-id="${esc(p.id)}">حذف</button>` : '<span style="min-width:56px"></span>'}</div>
      <div class="sheet-body"><div class="group"><div class="item"><span>الاسم</span><input id="pjName" value="${esc(p.name)}" maxlength="60"></div>
        ${p.manual ? `<div class="item"><span>الرابط</span><input id="pjUrl" value="${esc(p.url)}" inputmode="url" dir="ltr"></div>` : ''}
        <div class="item"><span>مثبّت فوق</span><label class="switch"><input type="checkbox" id="pjPin" ${p.pinned ? 'checked' : ''}><span></span></label></div>
        <div class="item"><span>مخفي</span><label class="switch"><input type="checkbox" id="pjHide" ${p.hidden ? 'checked' : ''}><span></span></label></div></div>
      <div class="group-title">اللون</div><div class="pj-colors">${COLORS.map(c => `<button class="pj-color ${colorOf(p) === c ? 'on' : ''}" data-act="pjColor" data-v="${c}" style="--c:${c}" aria-label="${c}"></button>`).join('')}</div>
      <button class="btn-primary wide" data-act="pjSave" data-id="${esc(p.id)}">حفظ</button></div>`;
  };
  EXT.sheets.pjAdd = function () {
    return `<div class="sheet-bar"><button data-act="close">إلغاء</button><h3>إضافة مشروع برابط</h3><span style="min-width:56px"></span></div>
      <div class="sheet-body"><p class="subtle">للمستودعات الخاصة أو أي موقع تاني. اللينك بيتحفظ ويتزامن بين أجهزتك.</p>
      <div class="group"><div class="item"><span>الاسم</span><input id="pjNewName" maxlength="60" placeholder="مثلاً CRITIQ"></div>
      <div class="item"><span>رابط الموقع</span><input id="pjNewUrl" inputmode="url" dir="ltr" placeholder="https://…"></div>
      <div class="item"><span>رابط الكود (اختياري)</span><input id="pjNewCode" inputmode="url" dir="ltr" placeholder="https://github.com/…"></div></div>
      <div class="group-title">حساب GitHub</div><div class="group"><div class="item"><input id="pjUserIn" value="${esc(user())}" dir="ltr" placeholder="اسم المستخدم"></div></div>
      <button class="btn-primary wide" data-act="pjAddSave">حفظ</button></div>`;
  };
  EXT.sheets.pjNoteLink = function () {
    const p = byId(ui.pjEdit); if (!p) return '';
    const notes = (A.db.notes || []).filter(n => n.projectId !== p.id).sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt)).slice(0, 60);
    return `<div class="sheet-bar"><button data-act="close">إلغاء</button><h3>اربط ملاحظة بـ ${esc(p.name)}</h3><span style="min-width:56px"></span></div>
      <div class="sheet-body"><div class="group">${notes.length ? notes.map(n => `<button class="item btn" data-act="pjNoteLinkPick" data-id="${n.id}">${esc((n.title || '').trim() || (n.locked ? 'ملاحظة مقفلة' : 'ملاحظة بدون عنوان'))}</button>`).join('') : '<div class="item subtle">مفيش ملاحظات.</div>'}</div></div>`;
  };
  EXT.miniSheets.push('pjEdit', 'pjAdd', 'pjNoteLink');

  // ---------- Actions ----------
  const okUrl = u => /^https?:\/\/\S+$/i.test(String(u || '').trim());
  Object.assign(EXT.acts, {
    pjOpen: el => openProject(el.dataset.id),
    pjInfo: el => { ui.pjMenu = false; openDetails(el.dataset.id); },
    pjBack: () => { ui.page = null; ui.pjMenu = false; A.render(); },
    pjSplitOff: () => { if (ui.page) { ui.page.split = null; A.render(); } },
    pjEdgeToggle: () => { wr(EDGE, !edgeOn()); A.render(); },
    pjMenu: () => { if (dragged) { dragged = false; return; } ui.pjMenu = !ui.pjMenu; const f = document.querySelector('.pj-float'); if (f) { f.classList.toggle('open', ui.pjMenu); f.classList.remove('tucked'); } if (!ui.pjMenu) tuckSoon(); },
    pjReload: () => { document.querySelectorAll('#pjHost iframe.pj-frame.on').forEach(f => { f.classList.remove('loaded'); f.src = f.dataset.url; }); const h = document.getElementById('pjHost'); if (h) h.classList.add('loading'); ui.pjMenu = false; const fl = document.querySelector('.pj-float'); if (fl) fl.classList.remove('open'); },
    pjTouch: el => touch(el.dataset.id),
    pjRefresh: () => { refresh(true); list().filter(p => p.pinned).forEach(p => status(p, true)); },
    pjShowHidden: () => { ui.pjHidden = !ui.pjHidden; A.render(); },
    pjFilter: el => { ui.pjFilter = el.dataset.v === ui.pjFilter && el.dataset.v !== 'all' ? 'all' : el.dataset.v; A.render(); },
    pjLayout: () => { wr(LAYOUT, layout() === 'list' ? 'grid' : 'list'); A.render(); },
    pjEdit: el => { ui.pjEdit = el.dataset.id; ui.pjColor = null; A.openSheet('pjEdit'); },
    pjColor: el => { ui.pjColor = el.dataset.v; document.querySelectorAll('.pj-color').forEach(b => b.classList.toggle('on', b === el)); },
    pjSave: el => {
      const id = el.dataset.id, p = byId(id); if (!p) return;
      const patch = { name: (document.getElementById('pjName').value || '').trim() || p.name, pinned: document.getElementById('pjPin').checked, hidden: document.getElementById('pjHide').checked };
      if (ui.pjColor) patch.color = ui.pjColor;
      const u = document.getElementById('pjUrl'); if (u) { if (!okUrl(u.value)) { A.toast('الرابط لازم يبدأ بـ https://'); return; } patch.url = u.value.trim(); }
      if (p.manual) patch.manual = true;
      setMine(id, patch); A.closeSheet(); A.render();
    },
    pjDelete: el => {
      const id = el.dataset.id, rec = mine().find(x => x.id === id); if (!rec) return;
      A.db.projects = mine().filter(x => x.id !== id); A.persist(); A.closeSheet(); if (ui.page && ui.page.id === id) ui.page = null; A.render();
      A.undoBar('المشروع اتشال من القايمة', () => { if (!mine().some(x => x.id === id)) { A.db.projects = [...mine(), rec]; A.persist(); A.render(); } });
    },
    pjAdd: () => A.openSheet('pjAdd'),
    pjAddSave: () => {
      const name = (document.getElementById('pjNewName').value || '').trim(), url = (document.getElementById('pjNewUrl').value || '').trim(), code = (document.getElementById('pjNewCode').value || '').trim();
      const nu = (document.getElementById('pjUserIn').value || '').trim();
      if (nu !== user()) { A.db.settings.ghUser = nu; A.save(); localStorage.removeItem(CACHE); }
      if (name || url) {
        if (!name || !okUrl(url)) { A.toast('اكتب اسم ورابط يبدأ بـ https://'); return; }
        if (code && !okUrl(code)) { A.toast('رابط الكود لازم يبدأ بـ https://'); return; }
        const m = /github\.com\/([^/\s]+\/[^/\s#?]+)/i.exec(code);
        setMine('m-' + A.uid(), { manual: true, name, url, codeUrl: code, repo: m ? m[1].replace(/\.git$/, '') : '' });
      }
      A.closeSheet(); A.render(); if (nu) refresh(nu !== (rd(CACHE) || {}).user);
    },
    pjStatus: el => { const p = byId(el.dataset.id); if (p) status(p, true).then(() => A.render()); },
    pjNewTask: el => { const id = el.dataset.id; ui.page = null; A.openTaskPage(); if (A.ui.editDraft) A.ui.editDraft.projectId = id; A.render(); },
    pjNoteLink: el => { ui.pjEdit = el.dataset.id; A.openSheet('pjNoteLink'); },
    pjNoteLinkPick: el => { const n = (A.db.notes || []).find(x => x.id === el.dataset.id); if (n) { n.projectId = ui.pjEdit; n.updatedAt = nowISO(); A.persist(); } A.closeSheet(); A.render(); },
    pjNoteUnlink: el => { const n = (A.db.notes || []).find(x => x.id === el.dataset.id); if (n) { n.projectId = null; n.updatedAt = nowISO(); A.persist(); A.render(); } },
    pjNoteOpen: el => { ui.page = null; ui.tab = 'notes'; A.render(); if (EXT.acts.noteOpen) EXT.acts.noteOpen(el); }
  });
  document.addEventListener('input', e => {
    if (e.target.id !== 'pjSearch') return;
    ui.pjQ = e.target.value; const pos = e.target.selectionStart; A.render();
    const i = document.getElementById('pjSearch'); if (i) { i.focus(); try { i.setSelectionRange(pos, pos); } catch (err) {} }
  });
  // The bubble tucks half into the edge after a few idle seconds, so it hides less of the site.
  let tuckT = 0;
  const tuckSoon = () => { clearTimeout(tuckT); const f = document.querySelector('.pj-float'); if (!f) return; f.classList.remove('tucked'); tuckT = setTimeout(() => { const g = document.querySelector('.pj-float'); if (g && !g.classList.contains('open')) g.classList.add('tucked'); }, 2600); };
  new MutationObserver(() => { if (document.querySelector('.pj-float:not([data-t])')) { document.querySelector('.pj-float').dataset.t = 1; tuckSoon(); } }).observe(document.body, { childList: true, subtree: true });
  document.addEventListener('pointerdown', e => { if (e.target.closest && e.target.closest('.pj-float')) tuckSoon(); else if (ui.pjMenu && document.querySelector('.pj-float.open')) { ui.pjMenu = false; document.querySelector('.pj-float').classList.remove('open'); tuckSoon(); } }, true);
  // Swipe in from the screen edge to go back (phone/tablet). The strip sits on
  // the side a back-swipe comes from: the right in Arabic.
  let sw = null;
  document.addEventListener('pointerdown', e => {
    const st = e.target.closest && e.target.closest('.pj-edge'); if (!st) return;
    e.preventDefault(); document.body.classList.add('pj-dragging'); sw = { x: e.clientX, st, ind: st.querySelector('.pj-edge-ind'), dx: 0 };
    try { st.setPointerCapture(e.pointerId); } catch (err) {}
  });
  document.addEventListener('pointermove', e => {
    if (!sw) return;
    e.preventDefault();
    const rtl = document.documentElement.dir !== 'ltr';
    sw.dx = Math.max(0, rtl ? sw.x - e.clientX : e.clientX - sw.x);
    const k = Math.min(1, sw.dx / 110);
    sw.st.classList.add('drag'); sw.st.style.setProperty('--k', k);
    sw.st.classList.toggle('ready', k >= 1);
    const h = document.getElementById('pjHost'); if (h) h.style.transform = `translateX(${(rtl ? -1 : 1) * Math.min(60, sw.dx * .35)}px)`;
  }, { passive: false });
  const swEnd = () => {
    if (!sw) return;
    const go = sw.dx >= 110; sw.st.classList.remove('drag', 'ready'); sw = null; document.body.classList.remove('pj-dragging');
    const h = document.getElementById('pjHost'); if (h) h.style.transform = '';
    if (go) EXT.acts.pjBack();
  };
  document.addEventListener('pointerup', swEnd); document.addEventListener('pointercancel', swEnd);
  // Desktop: show the bar for a moment when a site opens; Esc goes back.
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && ui.page && ui.page.type === 'project' && ui.page.view === 'site' && !ui.sheet) { e.preventDefault(); EXT.acts.pjBack(); }
  });
  // Drag the floating button along either edge; it snaps to the nearer side.
  let drag = null, dragged = false;
  document.addEventListener('pointerdown', e => {
    const g = e.target.closest && e.target.closest('.pj-float .grip'); if (!g) return;
    const f = g.parentElement, r = f.getBoundingClientRect();
    drag = { f, dy: e.clientY - r.top, sx: e.clientX, sy: e.clientY, moved: false };
    try { g.setPointerCapture(e.pointerId); } catch (err) {}
    f.classList.add('touching'); document.body.classList.add('pj-dragging');
  });
  document.addEventListener('pointermove', e => {
    if (!drag) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 8) return;
    drag.moved = true; e.preventDefault();
    drag.f.classList.remove('open'); drag.f.classList.add('dragging');
    drag.f.style.top = Math.min(innerHeight - 60, Math.max(20, e.clientY - drag.dy)) + 'px';
    drag.f.classList.toggle('r', e.clientX > innerWidth / 2); drag.f.classList.toggle('l', e.clientX <= innerWidth / 2);
  }, { passive: false });
  document.addEventListener('pointerup', e => {
    if (!drag) return;
    const d = drag; drag = null; d.f.classList.remove('dragging', 'touching'); document.body.classList.remove('pj-dragging');
    if (!d.moved) return;
    dragged = true; setTimeout(() => { dragged = false; }, 400); ui.pjMenu = false; tuckSoon();
    wr(FLOAT, { side: e.clientX > innerWidth / 2 ? 'r' : 'l', y: parseFloat(d.f.style.top) / innerHeight });
  });
  document.addEventListener('pointercancel', () => { if (drag) { drag.f.classList.remove('dragging', 'touching'); drag = null; } document.body.classList.remove('pj-dragging'); });
  document.addEventListener('change', e => {
    if (e.target.matches && e.target.matches('select[data-pj=split]')) { if (e.target.value && ui.page) { ui.page.split = e.target.value; touch(e.target.value); A.render(); } return; }
    if (!e.target.matches || !e.target.matches('select[data-pj=sort]')) return;
    wr(SORT, e.target.value); A.render();
  });
  document.addEventListener('submit', e => {
    if (e.target.dataset.form !== 'ghuser') return;
    e.preventDefault(); const v = (document.getElementById('ghUserIn').value || '').trim(); if (!v) return;
    A.db.settings.ghUser = v; A.save(); refresh(true);
  });

  // ---------- Home: recently opened ----------
  EXT.homeExtra = EXT.homeExtra || [];
  EXT.homeExtra.push(() => {
    const r = recent().slice(0, 3).map(byId).filter(Boolean);
    if (!r.length) return '';
    return `<div class="pj-recent"><div class="sec-title">آخر مشاريع فتحتها</div><div class="pj-recent-row">${r.map(p => `<button class="pj-chip" style="--pc:${colorOf(p)}" data-act="${p.url ? 'pjOpen' : 'pjInfo'}" data-id="${esc(p.id)}"><span class="pj-ico sm">${initials(p)}</span>${esc(p.name)}</button>`).join('')}
      <button class="pj-chip all" data-act="tab" data-v="projects">${pi('proj')} الكل</button></div></div>`;
  });

  // ---------- Ctrl+K ----------
  EXT.paletteExtra = EXT.paletteExtra || [];
  EXT.paletteExtra.push(() => list().filter(p => !p.hidden).map(p => ({ ic: 'grid', label: 'افتح: ' + p.name, sub: p.desc || p.repo, run: () => openProject(p.id) })));

  // Load once when the app opens and when the tab is shown.
  // Only once you've used the projects screen (a cached list exists) — a
  // fresh install makes no GitHub calls until you open «المشاريع».
  setTimeout(() => { if (rd(CACHE)) refresh(false); }, 1500);
  EXT.onVisible.push(() => { if (ui.tab === 'projects') refresh(false); });
  window.__egoProjects = { list, refresh, status, openProject };
});
