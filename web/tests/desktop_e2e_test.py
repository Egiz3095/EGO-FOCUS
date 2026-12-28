"""Desktop + tablet layout (4.1). Run from repo root: python3 web/tests/desktop_e2e_test.py web /tmp/shots"""
import asyncio, functools, http.server, os, sys, threading
from playwright.async_api import async_playwright
WEB = sys.argv[1] if len(sys.argv) > 1 else 'web'; SHOTS = sys.argv[2] if len(sys.argv) > 2 else '/tmp/shots'
os.makedirs(SHOTS, exist_ok=True); results = []
def ok(n, c): results.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8783), functools.partial(Q, directory=WEB)); threading.Thread(target=srv.serve_forever, daemon=True).start()
SEED = """() => { const A = window.EGO_API, base = new Date('2026-12-22T09:00:00');
  [['جرد مصنع بلجرشي', 2, 'high'], ['اتصال بأحمد', 4, 'normal'], ['مراجعة الفواتير', -3, 'urgent'], ['تمرين الصبح', 26, 'low'], ['اجتماع الفريق', 50, 'normal'], ['دفع الإيجار', 120, 'high']].forEach(([t, h, p], i) =>
    A.S.add({ title: t, due: new Date(base.getTime() + h * 3600e3), priority: p, offsets: [0], subtasks: i === 0 ? [{ id: 's1', title: 'عد البلك', done: true }, { id: 's2', title: 'التقرير', done: false }] : [] }));
  const mk = (id, title, html, pinned, folderId) => A.db.notes.push({ id, title, html, folderId, color: '', pinned, locked: false, enc: null, date: null, versions: [], lastVersionAt: 0, createdAt: base.toISOString(), updatedAt: base.toISOString() });
  mk('n1', 'أفكار المشروع', '<p>تطوير لوحة التقارير</p><ul class="chk"><li data-done="1">تصميم</li><li>تنفيذ</li></ul>', true, 'work');
  mk('n2', 'قائمة المشتريات', '<ul class="chk"><li>حليب</li><li>قهوة</li></ul>', false, 'personal');
  A.persist(); }"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 1440, 'height': 900}, locale='ar', timezone_id='Asia/Riyadh')
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        dialogs = []
        async def on_dialog(d): dialogs.append(d.message); await d.dismiss()
        pg.on('dialog', lambda d: asyncio.ensure_future(on_dialog(d)))
        await pg.clock.set_fixed_time('2026-12-22T09:00:00+03:00')
        await pg.goto('http://127.0.0.1:8783/index.html'); await pg.wait_for_timeout(1500)
        await pg.click('[data-act=onbSkip]'); await pg.evaluate(SEED); await pg.wait_for_timeout(300)

        ok('desktop: sidebar shown, bottom bar gone', await pg.is_visible('.sidebar') and await pg.locator('.tabbar').count() == 0)
        ok('desktop: sidebar has calendar + reports', await pg.locator('.sb-item[data-v=calendar]').count() == 1 and await pg.locator('.sb-item[data-v=reports]').count() == 1)
        ok('desktop: note folders in sidebar', await pg.locator('.sb-folder').count() == 3)
        ok('desktop: no iPhone install hint', await pg.locator('.install').count() == 0)
        ok('home: two-column dashboard', await pg.locator('.dash .dash-main').count() == 1 and await pg.locator('.dash .dash-side').count() == 1)
        bm = await pg.locator('.dash-main').bounding_box(); bs = await pg.locator('.dash-side').bounding_box()
        ok('home: columns side by side (RTL: main on the right)', bm['x'] > bs['x'] and abs(bm['y'] - bs['y']) < 5)
        ok('home: upcoming + stats in side column', await pg.locator('.dash-side .dash-stats').count() == 1 and await pg.locator('.dash-side .task').count() >= 2)
        await pg.screenshot(path=SHOTS + '/d1_home.png')

        await pg.click('.sb-item[data-v=tasks]'); await pg.wait_for_timeout(300)
        ok('tasks: split view placeholder', await pg.is_visible('.page.placeholder'))
        await pg.click('.task:has-text("جرد مصنع بلجرشي") .title'); await pg.wait_for_timeout(400)
        ok('tasks: detail opens beside the list', await pg.is_visible('.task-page') and await pg.is_visible('.task:has-text("اتصال بأحمد")'))
        pb = await pg.locator('.task-page').bounding_box(); lb = await pg.locator('.view').bounding_box()
        ok('tasks: panel does not cover the list', pb['x'] + pb['width'] <= lb['x'] + 2)
        ok('tasks: selected row highlighted', await pg.locator('.task.current').count() == 1)
        await pg.click('.task:has-text("اتصال بأحمد") .title'); await pg.wait_for_timeout(300)
        ok('tasks: clicking another task switches the panel', (await pg.input_value('#editTitle')) == 'اتصال بأحمد')
        await pg.fill('#editTitle', 'اتصال بأحمد ومحمد'); await pg.click('.task:has-text("تمرين الصبح") .title'); await pg.wait_for_timeout(300)
        ok('tasks: switching with unsaved changes shows Undo (no dialog)', not dialogs and await pg.is_visible('.undo') and (await pg.input_value('#editTitle')) == 'تمرين الصبح')
        await pg.click('.undo button'); await pg.wait_for_timeout(300)
        ok('tasks: Undo brings the unsaved edit back', (await pg.input_value('#editTitle')) == 'اتصال بأحمد ومحمد')
        await pg.keyboard.press('Control+Enter'); await pg.wait_for_timeout(300)
        ok('Ctrl+Enter saves', await pg.evaluate("window.EGO_API.db.tasks.some(t => t.title === 'اتصال بأحمد ومحمد')") and await pg.is_visible('.page.placeholder'))
        await pg.screenshot(path=SHOTS + '/d2_tasks.png')
        # hover actions
        row = pg.locator('.task:has-text("جرد مصنع بلجرشي")')
        await row.hover(); ok('hover shows row actions', await row.locator('.row-acts').is_visible())
        before = await pg.evaluate("window.EGO_API.db.tasks.find(t => t.title === 'جرد مصنع بلجرشي').due")
        await row.locator('[data-act=rowPostpone]').click(); await pg.wait_for_timeout(300)
        ok('hover postpone works', await pg.evaluate("window.EGO_API.db.tasks.find(t => t.title === 'جرد مصنع بلجرشي').due") != before)
        await pg.evaluate("document.querySelector('.undo')?.remove()")
        # right-click menu
        await pg.click('.task:has-text("دفع الإيجار")', button='right'); await pg.wait_for_timeout(200)
        ok('right-click opens task menu', await pg.is_visible('.ctx'))
        await pg.screenshot(path=SHOTS + '/d3_ctx.png')
        await pg.click('.ctx [data-ctx=delete]'); await pg.wait_for_timeout(300)
        ok('menu delete works', not await pg.evaluate("window.EGO_API.db.tasks.some(t => t.title === 'دفع الإيجار')"))

        # keyboard
        await pg.keyboard.press('n'); await pg.wait_for_timeout(300)
        ok('N opens a new task', await pg.is_visible('.task-page') and (await pg.evaluate("document.activeElement.id")) == 'editTitle')
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(200)
        ok('Esc closes it', not await pg.is_visible('.task-page'))
        await pg.keyboard.press('Digit3'); await pg.wait_for_timeout(300)
        ok('3 goes to calendar', (await pg.evaluate("document.body.dataset.tab")) == 'calendar')
        ok('calendar: big month with titles inside days', await pg.locator('.bday .bev').count() >= 4)
        ok('calendar: no floating + button', await pg.locator('.fab').count() == 0)
        await pg.screenshot(path=SHOTS + '/d4_calendar.png')
        await pg.keyboard.press('Shift+Slash'); await pg.wait_for_timeout(200)
        ok('? shows shortcuts', await pg.is_visible('.kbd') and await pg.is_visible('.sheet'))
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(200)
        await pg.keyboard.press('Slash'); await pg.wait_for_timeout(300)
        ok('/ opens search', (await pg.evaluate("document.activeElement.id")) == 'homeSearch')
        await pg.keyboard.press('Escape')

        # notes split
        await pg.click('.sb-item[data-v=notes]'); await pg.wait_for_timeout(300)
        ok('notes: placeholder + list', await pg.is_visible('.page.placeholder') and await pg.locator('.note-row').count() == 2)
        await pg.click('.note-row[data-id=n1]'); await pg.wait_for_timeout(300)
        ok('notes: note opens beside list', await pg.is_visible('#noteBody') and await pg.is_visible('.note-row[data-id=n2]'))
        await pg.click('.note-row[data-id=n2]'); await pg.wait_for_timeout(300)
        ok('notes: switch note in place', (await pg.input_value('#noteTitle')) == 'قائمة المشتريات' and await pg.locator('.note-row.current[data-id=n2]').count() == 1)
        await pg.screenshot(path=SHOTS + '/d5_notes.png')
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(200)
        await pg.click('.note-row[data-id=n1]', button='right'); await pg.wait_for_timeout(300)
        ok('notes: right-click preview', await pg.is_visible('.peek'))
        await pg.keyboard.press('Escape')
        await pg.click('.sb-folder[data-v=personal]'); await pg.wait_for_timeout(200)
        ok('sidebar folder filters notes', await pg.locator('.note-row').count() == 1)

        await pg.click('.sb-item[data-v=reports]'); await pg.wait_for_timeout(300)
        ok('reports reachable on desktop', await pg.is_visible('.tiles'))
        await pg.click('.sb-item[data-v=settings]'); await pg.wait_for_timeout(300)
        await pg.screenshot(path=SHOTS + '/d6_settings.png')
        await pg.evaluate("window.EGO_API.db.settings.appearance = 'dark'; window.EGO_API.save(); window.EGO_API.render()")
        await pg.click('.sb-item[data-v=home]'); await pg.wait_for_timeout(300)
        await pg.screenshot(path=SHOTS + '/d7_home_dark.png')
        await pg.evaluate("window.EGO_API.db.settings.appearance = 'light'; window.EGO_API.save(); window.EGO_API.render()")

        # small laptop, tablet, then phone width
        await pg.set_viewport_size({'width': 1100, 'height': 760}); await pg.wait_for_timeout(300)
        await pg.click('.sb-item[data-v=tasks]'); await pg.click('.task .title'); await pg.wait_for_timeout(300)
        ok('1100px laptop: still split', await pg.is_visible('.task-page') and await pg.is_visible('.sidebar'))
        await pg.screenshot(path=SHOTS + '/d8_laptop.png'); await pg.keyboard.press('Escape')
        await pg.set_viewport_size({'width': 820, 'height': 1180}); await pg.wait_for_timeout(300)
        ok('tablet: icon sidebar', await pg.is_visible('.sidebar') and not await pg.is_visible('.sb-item span') and (await pg.locator('.sidebar').bounding_box())['width'] < 90)
        await pg.screenshot(path=SHOTS + '/d9_tablet.png')
        await pg.set_viewport_size({'width': 393, 'height': 852}); await pg.wait_for_timeout(300)
        ok('phone width: back to bottom tab bar', await pg.is_visible('.tabbar') and await pg.locator('.sidebar').count() == 0)
        ok('no JS errors', not errs)
        if errs: print(errs)
        await b.close()
try: asyncio.run(main())
finally: srv.shutdown()
print(f'{sum(results)} / {len(results)}'); sys.exit(0 if all(results) else 1)
