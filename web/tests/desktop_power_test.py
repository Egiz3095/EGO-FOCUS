"""Desktop power features (4.2). Run from repo root: python3 web/tests/desktop_power_test.py web /tmp/shots"""
import asyncio, functools, http.server, os, sys, threading
from playwright.async_api import async_playwright
WEB = sys.argv[1] if len(sys.argv) > 1 else 'web'; SHOTS = sys.argv[2] if len(sys.argv) > 2 else '/tmp/shots'
os.makedirs(SHOTS, exist_ok=True); results = []
def ok(n, c): results.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8787), functools.partial(Q, directory=WEB)); threading.Thread(target=srv.serve_forever, daemon=True).start()
SEED = """() => { const A = window.EGO_API, base = new Date('2026-12-22T09:00:00');
  [['جرد مصنع بلجرشي', 2, 'high'], ['اتصال بأحمد', 4, 'normal'], ['مراجعة الفواتير', -3, 'urgent'], ['تمرين الصبح', 26, 'low'], ['اجتماع الفريق', 50, 'normal']].forEach(([t, h, p]) =>
    A.S.add({ title: t, due: new Date(base.getTime() + h * 3600e3), priority: p, offsets: [] }));
  for (let i = 1; i < 60; i++) A.db.events.push({ id: 'ev' + i, taskId: 'x', category: 'work', completedAt: new Date(base.getTime() - i * 3 * 864e5).toISOString() });
  A.db.notes.push({ id: 'n1', title: 'ملاحظة', html: '<p>سطر</p>', folderId: 'work', color: '', pinned: false, locked: false, enc: null, date: null, versions: [], lastVersionAt: 0, createdAt: base.toISOString(), updatedAt: base.toISOString() });
  A.persist(); }"""
T = lambda title: f"window.EGO_API.db.tasks.find(t => t.title === '{title}')"
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 1440, 'height': 900}, locale='ar', timezone_id='Asia/Riyadh')
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
        await pg.clock.set_fixed_time('2026-12-22T09:00:00+03:00')
        await pg.goto('http://127.0.0.1:8787/index.html'); await pg.wait_for_timeout(1500)
        await pg.click('[data-act=onbSkip]'); await pg.evaluate(SEED); await pg.wait_for_timeout(300)
        clear_undo = lambda: pg.evaluate("document.querySelector('.undo')?.remove()")

        # Command palette
        await pg.keyboard.press('Control+k'); await pg.wait_for_timeout(200)
        ok('Ctrl+K opens the command palette', await pg.is_visible('.palette') and (await pg.evaluate("document.activeElement.id")) == 'palInput')
        await pg.keyboard.type('التقويم'); await pg.wait_for_timeout(150)
        await pg.screenshot(path=SHOTS + '/p1_palette.png')
        ok('plain word: matching command first, not "add task"', 'اذهب إلى التقويم' in await pg.inner_text('.pal-item.on'))
        await pg.keyboard.press('Enter'); await pg.wait_for_timeout(300)
        ok('palette command navigates', (await pg.evaluate("document.body.dataset.tab")) == 'calendar' and not await pg.is_visible('.palette'))
        await pg.keyboard.press('Control+k'); await pg.keyboard.type('مراجعة'); await pg.wait_for_timeout(150)
        ok('palette finds tasks', await pg.locator('.pal-item:has-text("مراجعة الفواتير")').count() == 1)
        await pg.click('.pal-item:has-text("مراجعة الفواتير")'); await pg.wait_for_timeout(300)
        ok('palette opens the task', (await pg.input_value('#editTitle')) == 'مراجعة الفواتير')
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(200)
        await pg.keyboard.press('Control+k'); await pg.keyboard.type('اجتماع العملاء بكرة 10 الصبح'); await pg.wait_for_timeout(150)
        ok('palette previews a new task', 'إضافة مهمة: اجتماع العملاء' in await pg.inner_text('.pal-item.on'))
        await pg.keyboard.press('Enter'); await pg.wait_for_timeout(300)
        d = await pg.evaluate(f"(() => {{ const t = {T('اجتماع العملاء')}; const d = new Date(t.due); return [d.getDate(), d.getHours()]; }})()")
        ok('palette adds the task with its date', d == [23, 10])
        await pg.keyboard.press('Control+k'); await pg.keyboard.press('Escape'); await pg.wait_for_timeout(150)
        ok('Esc closes palette without closing anything else', not await pg.is_visible('.palette'))

        # Inline quick add
        await clear_undo(); await pg.click('.sb-item[data-v=tasks]'); await pg.wait_for_timeout(300)
        ok('inline add row on tasks', await pg.is_visible('#inlineAdd'))
        await pg.click('#inlineAdd'); await pg.keyboard.type('شراء هدية الخميس 5 مساء'); await pg.wait_for_timeout(200)
        ok('inline add shows understood date', 'الخميس' in await pg.inner_text('#inlineHint'))
        await pg.keyboard.press('Enter'); await pg.wait_for_timeout(300)
        d = await pg.evaluate(f"(() => {{ const t = {T('شراء هدية')}; const d = new Date(t.due); return [d.getDay(), d.getHours()]; }})()")
        ok('inline add creates task (Thursday 17:00)', d == [4, 17])
        ok('focus stays in inline add for the next one', (await pg.evaluate("document.activeElement.id")) == 'inlineAdd' and (await pg.input_value('#inlineAdd')) == '')
        await pg.screenshot(path=SHOTS + '/p2_inline.png')
        await pg.evaluate("document.activeElement.blur()")

        # Multi-select + bulk
        await clear_undo()
        await pg.click('.task:has-text("اتصال بأحمد") .title', modifiers=['Control'])
        await pg.click('.task:has-text("جرد مصنع بلجرشي") .title', modifiers=['Control']); await pg.wait_for_timeout(150)
        ok('Ctrl+click selects without opening', await pg.locator('.task.picked').count() == 2 and not await pg.is_visible('.task-page'))
        ok('bulk bar shows count', '2 مهام محددة' in await pg.inner_text('.bulk-bar'))
        await pg.screenshot(path=SHOTS + '/p3_bulk.png')
        await pg.click('[data-bulk=tomorrow]'); await pg.wait_for_timeout(300)
        ds = await pg.evaluate(f"[{T('اتصال بأحمد')}, {T('جرد مصنع بلجرشي')}].map(t => new Date(t.due).getDate())")
        ok('bulk postpone to tomorrow', ds == [23, 23] and await pg.locator('.bulk-bar').count() == 0)
        await pg.click('.undo button'); await pg.wait_for_timeout(200)
        ok('bulk undo restores', (await pg.evaluate(f"new Date({T('اتصال بأحمد')}.due).getDate()")) == 22)
        await pg.click('.task:has-text("مراجعة الفواتير") .title', modifiers=['Control'])
        await pg.click('.task:has-text("تمرين الصبح") .title', modifiers=['Shift']); await pg.wait_for_timeout(150)
        ok('Shift+click selects a range', await pg.locator('.task.picked').count() >= 3)
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(100)
        ok('Esc clears selection', await pg.locator('.task.picked').count() == 0)
        await pg.keyboard.press('Control+a'); await pg.wait_for_timeout(100)
        n_open = await pg.evaluate("window.EGO_API.db.tasks.filter(t => !t.completed).length")
        ok('Ctrl+A selects all open tasks', await pg.locator('.task.picked').count() == n_open)
        await pg.click('[data-bulk=delete]'); await pg.wait_for_timeout(300)
        ok('bulk delete', (await pg.evaluate("window.EGO_API.db.tasks.length")) == 0)
        await pg.click('.undo button'); await pg.wait_for_timeout(300)
        ok('bulk delete undo', (await pg.evaluate("window.EGO_API.db.tasks.length")) == n_open)

        # Drag & drop on the month calendar
        await clear_undo(); await pg.click('.sb-item[data-v=calendar]'); await pg.wait_for_timeout(300)
        src = pg.locator('.bev:has-text("اتصال بأحمد")'); dst = pg.locator('.bday[data-drop-day]').nth(27)  # 28 Dec
        await src.drag_to(dst); await pg.wait_for_timeout(300)
        d = await pg.evaluate(f"(() => {{ const d = new Date({T('اتصال بأحمد')}.due); return [d.getDate(), d.getHours()]; }})()")
        ok('drag task onto another day keeps its time', d == [28, 13])
        ok('drop shows undo', 'ديسمبر' in await pg.inner_text('.undo'))
        await clear_undo()
        # Week view
        await pg.click('[data-act=calMode][data-v=week]'); await pg.wait_for_timeout(300)
        ok('week view: 7 day columns', await pg.locator('.wk-col').count() == 7)
        await pg.screenshot(path=SHOTS + '/p4_week.png')
        src = pg.locator('.wk-task:has-text("جرد مصنع بلجرشي")'); dst = pg.locator('.wk-col').nth(5)
        await src.drag_to(dst); await pg.wait_for_timeout(300)
        ok('drag between week columns', (await pg.evaluate(f"new Date({T('جرد مصنع بلجرشي')}.due).getDay()")) == 5)
        t1 = await pg.inner_text('.cal-head h2'); await pg.click('[data-act=calWeekNext]'); await pg.wait_for_timeout(200)
        ok('week navigation', (await pg.inner_text('.cal-head h2')) != t1)
        ok('week choice remembered', (await pg.evaluate("window.__egoDesk.pref().calView")) == 'week')

        # Notes: keyboard editing
        await pg.click('.sb-item[data-v=notes]'); await pg.click('.note-row[data-id=n1]'); await pg.wait_for_timeout(300)
        await pg.click('#noteBody'); await pg.keyboard.press('Control+End'); await pg.keyboard.press('Enter')
        await pg.keyboard.type('# '); await pg.keyboard.type('عنوان القسم'); await pg.keyboard.press('Enter')
        await pg.keyboard.type('- '); await pg.keyboard.type('بند'); await pg.keyboard.press('Enter'); await pg.keyboard.press('Enter')
        await pg.keyboard.type('[] '); await pg.keyboard.type('مهمة صغيرة'); await pg.keyboard.press('Enter'); await pg.keyboard.press('Enter')
        await pg.keyboard.press('Control+b'); await pg.keyboard.type('مهم'); await pg.wait_for_timeout(600)
        html = await pg.inner_html('#noteBody')
        ok('"# " makes a heading', '<h2>عنوان القسم</h2>' in html)
        ok('"- " makes a list', '<li>بند</li>' in html)
        ok('"[] " makes a checklist', 'class="chk"' in html and 'مهمة صغيرة' in html)
        ok('Ctrl+B bold', '<b>مهم</b>' in html or '<strong>مهم</strong>' in html)
        await pg.screenshot(path=SHOTS + '/p5_note.png')

        # Resize panel + collapse sidebar
        h = await pg.locator('.panel-resize').bounding_box()
        await pg.mouse.move(h['x'] + 4, h['y'] + 300); await pg.mouse.down(); await pg.mouse.move(h['x'] + 130, h['y'] + 300, steps=5); await pg.mouse.up()
        w = await pg.evaluate("window.__egoDesk.pref().panelW")
        ok('panel resizes by dragging its edge', w and abs(w - (h['x'] + 130)) < 3 and abs((await pg.locator('.page').bounding_box())['width'] - w) < 3)
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(200)
        await pg.keyboard.press('Control+Backslash'); await pg.wait_for_timeout(300)
        ok('Ctrl+\\ collapses the sidebar', (await pg.locator('.sidebar').bounding_box())['width'] < 90)
        await pg.reload(); await pg.wait_for_timeout(1200)
        ok('collapsed sidebar + panel width survive reload', (await pg.locator('.sidebar').bounding_box())['width'] < 90 and (await pg.evaluate("window.__egoDesk.pref().panelW")) == w)
        await pg.click('[data-act=sbToggle]'); await pg.wait_for_timeout(300)
        ok('sidebar expands again', (await pg.locator('.sidebar').bounding_box())['width'] > 200)

        # Reports heatmap
        await pg.click('.sb-item[data-v=reports]'); await pg.wait_for_timeout(300)
        ok('yearly completion map', await pg.locator('.heat i').count() >= 365 and await pg.locator('.heat i.h4').count() >= 1)
        await pg.screenshot(path=SHOTS + '/p6_reports.png', full_page=True)

        # Phone width: none of it shows
        await pg.set_viewport_size({'width': 393, 'height': 852}); await pg.click('[data-act=tab][data-v=tasks]'); await pg.wait_for_timeout(300)
        ok('phone: no inline add, no draggable rows', await pg.locator('#inlineAdd').count() == 0 and await pg.locator('.task[draggable]').count() == 0)
        ok('no JS errors', not errs)
        if errs: print(errs)
        await b.close()
try: asyncio.run(main())
finally: srv.shutdown()
print(f'{sum(results)} / {len(results)}'); sys.exit(0 if all(results) else 1)
