/* EGO FOCUS — partial redraw (5.10).
   Instead of replacing the whole screen on every change, compare the new markup
   with what's on screen and touch only what changed. Keeps scroll position,
   focus, the caret, open <details>, running animations and loaded photos. */
(function () {
  'use strict';
  const keyOf = el => el.nodeType !== 1 ? null : el.id ? '#' + el.id
    : el.dataset && el.dataset.id ? el.tagName + '|' + (el.getAttribute('class') || '').split(' ')[0] + '|' + (el.dataset.act || '') + '|' + el.dataset.id : null;
  const editable = el => el === document.activeElement && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);

  // Form fields: the value *attribute* on screen is what the app last drew, the
  // value *property* is what's in the field now. If the app draws a different
  // value than last time, the app changed it (e.g. cleared after Enter) — apply it,
  // even while focused. If it draws the same value, the user may be typing: leave it.
  function syncField(a, b) {
    if (a.tagName === 'TEXTAREA') {
      const was = a.defaultValue, nv = b.value;
      if (nv !== was) { a.defaultValue = nv; a.value = nv; } else if (a !== document.activeElement && a.value !== nv) a.value = nv;
      return;
    }
    if (a.type === 'checkbox' || a.type === 'radio') { a.checked = b.hasAttribute('checked'); return; }
    const was = a.getAttribute('value'), nv = b.getAttribute('value');
    if (was !== nv || a !== document.activeElement) { if (a.value !== (nv || '')) a.value = nv || ''; }
  }
  function syncAttrs(a, b) {
    const keepSrc = a.tagName === 'IMG' && (a.dataset.photo || a.dataset.fileThumb) && !b.hasAttribute('src') && a.hasAttribute('src');
    const field = a.tagName === 'INPUT' || a.tagName === 'TEXTAREA';
    if (field) syncField(a, b);
    for (const { name } of [...a.attributes]) {
      if (b.hasAttribute(name)) continue;
      if (keepSrc && name === 'src') continue;
      if (name === 'open' && a.tagName === 'DETAILS') continue; // the user opened it
      a.removeAttribute(name);
    }
    for (const { name, value } of [...b.attributes]) {
      if (a.getAttribute(name) !== value) {
        if (a.tagName === 'IFRAME' && name === 'src' && a.src === b.src) continue;
        a.setAttribute(name, value);
      }
    }
    if (a.tagName === 'SELECT' && a !== document.activeElement) {
      const sel = b.querySelector('option[selected]'); const nv = sel ? sel.value : (b.options[0] ? b.options[0].value : '');
      syncChildren(a, b); if (a.value !== nv) a.value = nv; return true;
    }
    return field && a.tagName === 'TEXTAREA';
  }
  function morphNode(a, b) {
    if (a.nodeType !== b.nodeType || a.nodeName !== b.nodeName) { a.replaceWith(b); return; }
    if (a.nodeType === 3 || a.nodeType === 8) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; return; }
    if (a.nodeType !== 1) return;
    // Same element by key but a different type of input etc: replace.
    if (a.tagName === 'INPUT' && a.type !== (b.getAttribute('type') || 'text')) { a.replaceWith(b); return; }
    const done = syncAttrs(a, b);
    if (done || editable(a)) return; // never rewrite what the user is typing in
    if (a.tagName === 'IFRAME') return;
    syncChildren(a, b);
  }
  function syncChildren(a, b) {
    const old = [...a.childNodes], neu = [...b.childNodes];
    const byKey = new Map();
    for (const n of old) { const k = keyOf(n); if (k && !byKey.has(k)) byKey.set(k, n); }
    const used = new Set();
    let i = 0; // pointer into old (unkeyed matching walks in order)
    let cursor = a.firstChild;
    for (const n of neu) {
      const k = keyOf(n);
      let match = null;
      if (k && byKey.has(k) && !used.has(byKey.get(k))) match = byKey.get(k);
      else if (!k) {
        while (i < old.length && (used.has(old[i]) || keyOf(old[i]))) i++;
        if (i < old.length && old[i].nodeName === n.nodeName) match = old[i++];
      }
      if (match) {
        used.add(match);
        if (match !== cursor) a.insertBefore(match, cursor);
        cursor = match.nextSibling;
        morphNode(match, n);
      } else {
        a.insertBefore(n, cursor);
      }
    }
    for (const n of old) if (!used.has(n) && n.parentNode === a) n.remove();
  }
  const tpl = document.createElement('template');
  window.EGOMorph = function (root, html) {
    tpl.innerHTML = html;
    const frag = tpl.content;
    try { syncChildren(root, frag); }
    catch (e) { console.warn('morph failed, full redraw', e); root.innerHTML = html; }
    tpl.innerHTML = '';
  };
})();
