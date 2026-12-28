"""Two devices, one sync code: real browsers against a local copy of the server.
Run from repo root: python3 web/tests/sync_e2e_test.py web /tmp/shots"""
import asyncio, functools, http.server, json, os, subprocess, sys, threading, time, urllib.request
from playwright.async_api import async_playwright

WEB = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'web')
SHOTS = sys.argv[2] if len(sys.argv) > 2 else '/tmp/shots'
ROOT = os.path.dirname(WEB)
os.makedirs(SHOTS, exist_ok=True)
results = []
def ok(name, cond):
    results.append(bool(cond)); print(('PASS ' if cond else 'FAIL ') + name)

class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
web = http.server.ThreadingHTTPServer(('127.0.0.1', 8771), functools.partial(Q, directory=WEB))
threading.Thread(target=web.serve_forever, daemon=True).start()
wm = os.path.join(ROOT, 'server', 'tests', 'worker.mjs')
open(wm, 'w').write(open(os.path.join(ROOT, 'server', 'worker.js')).read())
srv = subprocess.Popen(['node', '--experimental-sqlite', '--no-warnings', os.path.join(WEB, 'tests', 'sync_server.mjs'), '8790', wm, os.path.join(ROOT, 'server', 'schema.sql')], stdout=subprocess.PIPE)
srv.stdout.readline()

async def device(p, name, width, mobile):
    b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = await b.new_context(viewport={'width': width, 'height': 852 if mobile else 900}, is_mobile=mobile, has_touch=mobile, locale='ar', timezone_id='Asia/Riyadh', permissions=['clipboard-read', 'clipboard-write'])
    await ctx.add_init_script("window.EGO_SYNC_URL = 'http://127.0.0.1:8790';")
    pg = await ctx.new_page()
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
    await pg.goto('http://127.0.0.1:8771/index.html'); await pg.wait_for_timeout(900)
    await pg.click('[data-act=onbSkip]')
    return b, pg, errs

JS_ADD = """([title]) => { const A = window.EGO_API; const d = new Date(Date.now() + 3 * 3600e3); return A.S.add({ title, due: d, offsets: [] }).id; }"""
titles = lambda pg: pg.evaluate("window.EGO_API.db.tasks.map(t => t.title).sort().join('|')")
run = lambda pg: pg.evaluate("window.__egoSync.run()")

async def main():
    async with async_playwright() as p:
        ba, A, ea = await device(p, 'iphone', 393, True)
        bb, B, eb = await device(p, 'desktop', 1200, False)
        # Device A: some data, then turn sync on.
        await A.evaluate(JS_ADD, ['اجتماع الفريق'])
        await A.evaluate("""() => { const A = window.EGO_API; A.db.notes.push({ id: 'note-a1', title: 'ملاحظة من الآيفون', html: '<p>سطر سري جداً</p>', folderId: 'work', color: '', pinned: false, locked: false, enc: null, date: null, versions: [], lastVersionAt: 0, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }); A.persist(); }""")
        await A.click('[data-act=tab][data-v=settings]'); await A.wait_for_timeout(300)
        ok('sync section visible in settings', await A.is_visible('[data-act=syncCreate]'))
        await A.click('[data-act=syncCreate]'); await A.wait_for_selector('#syncCode', timeout=8000)
        code = (await A.inner_text('#syncCode')).strip()
        ok('pairing code shown as EGO-XXXX…', code.startswith('EGO-') and len(code) == 43)
        await A.screenshot(path=SHOTS + '/sync_1_code.png')
        await A.click('.sheet [data-act=close]')
        ok('status shows synced', 'متزامن' in await A.inner_text('#syncStatus'))
        dump = urllib.request.urlopen('http://127.0.0.1:8790/__dump').read().decode()
        ok('server holds only ciphertext', len(json.loads(dump)) >= 4 and 'اجتماع' not in dump and 'سري' not in dump and 'ملاحظة' not in dump)

        # Device B has its own data, joins with the code.
        await B.evaluate(JS_ADD, ['مهمة من الكمبيوتر'])
        await B.click('[data-act=tab][data-v=settings]'); await B.click('[data-act=syncJoinOpen]')
        await B.fill('#syncCodeInput', 'ego-1234'); await B.click('[data-act=syncJoin]')
        ok('bad code rejected with message', 'مش صحيح' in await B.inner_text('#syncErr'))
        await B.fill('#syncCodeInput', code.lower()); await B.click('[data-act=syncJoin]')
        await B.wait_for_selector('#syncStatus', timeout=8000)
        ok('B received A task (merged with its own)', await titles(B) == 'اجتماع الفريق|مهمة من الكمبيوتر')
        ok('B received A note', await B.evaluate("window.EGO_API.db.notes.some(n => n.title === 'ملاحظة من الآيفون' && n.html.includes('سري'))"))
        await run(A)
        ok('A received B task', await titles(A) == 'اجتماع الفريق|مهمة من الكمبيوتر')
        await B.click('[data-act=tab][data-v=notes]'); await B.wait_for_timeout(300)
        await B.screenshot(path=SHOTS + '/sync_2_desktop_notes.png')

        # Complete on A -> done on B. Delete on B -> gone on A.
        await A.click('[data-act=tab][data-v=tasks]')
        tid = await A.evaluate("window.EGO_API.db.tasks.find(t => t.title === 'اجتماع الفريق').id")
        await A.click(f'.task[data-id="{tid}"] .check'); await A.wait_for_timeout(600)
        await run(A); await run(B)
        ok('completion synced', await B.evaluate(f"window.EGO_API.S.get('{tid}').completed === true"))
        await B.evaluate("() => { const A = window.EGO_API; A.S.remove(A.db.tasks.find(t => t.title === 'مهمة من الكمبيوتر')); }")
        await B.wait_for_timeout(400); await run(B); await run(A)
        ok('deletion synced', await titles(A) == 'اجتماع الفريق')

        # Settings: colour theme follows.
        await A.click('[data-act=tab][data-v=settings]'); await A.click('[data-act=palette][data-v=blue]')
        await A.wait_for_timeout(400); await run(A); await run(B)
        ok('colour theme synced', await B.evaluate("document.documentElement.dataset.palette") == 'blue')

        # Conflict: both edit the same task; the later edit wins on both.
        await A.evaluate(f"() => {{ const t = window.EGO_API.S.get('{tid}'); t.title = 'عنوان من الآيفون'; window.EGO_API.save(); }}")
        await A.wait_for_timeout(400)
        await B.evaluate(f"() => {{ const t = window.EGO_API.S.get('{tid}'); t.title = 'عنوان من الكمبيوتر'; window.EGO_API.save(); }}")
        await B.wait_for_timeout(400)
        await run(A); await run(B); await run(A)
        ta = await A.evaluate(f"window.EGO_API.S.get('{tid}').title"); tb = await B.evaluate(f"window.EGO_API.S.get('{tid}').title")
        ok('conflict: last edit wins on both devices', ta == tb == 'عنوان من الكمبيوتر')

        # Photo attached on A appears on B.
        await A.evaluate("""async () => { const c = document.createElement('canvas'); c.width = 40; c.height = 30; const g = c.getContext('2d'); g.fillStyle = '#c00'; g.fillRect(0, 0, 40, 30);
          const blob = await new Promise(r => c.toBlob(r, 'image/png')); const A = window.EGO_API; await A.Photos.put('note-a1', blob);
          A.db.notes.find(n => n.id === 'note-a1').photoId = 'note-a1'; A.save(); }""")
        await A.wait_for_timeout(500); await run(A); await run(B)
        ok('photo synced', await B.evaluate("window.EGO_API.Photos.get('note-a1').then(b => !!b && b.size > 0)"))
        ok('photo encrypted on server', 'iVBOR' not in urllib.request.urlopen('http://127.0.0.1:8790/__dump').read().decode())

        # Open editor on B is not overwritten while typing; update lands after closing.
        await B.click('[data-act=tab][data-v=notes]'); await B.click('.note-row[data-id="note-a1"]'); await B.wait_for_selector('#noteBody')
        await A.evaluate("() => { const n = window.EGO_API.db.notes.find(n => n.id === 'note-a1'); n.html = '<p>نص جديد من الآيفون</p>'; n.updatedAt = new Date().toISOString(); window.EGO_API.save(); }")
        await A.wait_for_timeout(400); await run(A); await run(B)
        ok('open editor untouched by remote change', 'سري' in await B.inner_text('#noteBody'))
        await B.click('[data-act=noteBack]'); await run(B)
        ok('remote change applied after closing', await B.evaluate("window.EGO_API.db.notes.find(n => n.id === 'note-a1').html.includes('نص جديد')"))

        # Same note edited on both devices before syncing: last edit wins,
        # the other text is kept in the note history on both devices.
        await A.evaluate("() => { const n = window.EGO_API.db.notes.find(n => n.id === 'note-a1'); n.html = '<p>نسخة الآيفون</p>'; n.updatedAt = new Date().toISOString(); window.EGO_API.save(); }")
        await A.wait_for_timeout(400)
        await B.evaluate("() => { const n = window.EGO_API.db.notes.find(n => n.id === 'note-a1'); n.html = '<p>نسخة الكمبيوتر</p>'; n.updatedAt = new Date().toISOString(); window.EGO_API.save(); }")
        await B.wait_for_timeout(400)
        await run(A); await run(B); await run(A); await run(B)
        ha = await A.evaluate("window.EGO_API.db.notes.find(n => n.id === 'note-a1').html"); hb = await B.evaluate("window.EGO_API.db.notes.find(n => n.id === 'note-a1').html")
        ok('note conflict: last edit wins on both', ha == hb == '<p>نسخة الكمبيوتر</p>')
        va = await A.evaluate("window.EGO_API.db.notes.find(n => n.id === 'note-a1').versions.filter(v => v.conflict).map(v => v.html)")
        vb = await B.evaluate("window.EGO_API.db.notes.find(n => n.id === 'note-a1').versions.filter(v => v.conflict).map(v => v.html)")
        ok('note conflict: the other text is kept in history on both devices', '<p>نسخة الآيفون</p>' in va and '<p>نسخة الآيفون</p>' in vb)

        # Add device sheet + copy, stop sync.
        await B.click('[data-act=tab][data-v=settings]'); await B.click('[data-act=syncAddDevice]')
        await B.click('[data-act=syncCopyCode]'); await B.wait_for_timeout(200)
        ok('copy code works', (await B.evaluate("navigator.clipboard.readText()")) == code)
        await B.click('.sheet [data-act=close]')
        await B.screenshot(path=SHOTS + '/sync_3_desktop_settings.png', full_page=True)
        await B.click('[data-act=syncStop]'); await B.wait_for_timeout(300)
        ok('stop sync keeps data, shows start again', await B.is_visible('[data-act=syncCreate]') and await titles(B) == 'عنوان من الكمبيوتر')
        ok('no JS errors', not ea and not eb)
        if ea or eb: print(ea, eb)
        await A.screenshot(path=SHOTS + '/sync_4_iphone_settings.png')
        # 5.7.1: one record the server refuses (too large) must not block the rest.
        await A.evaluate("() => { const A = window.EGO_API; A.db.notes.push({ id: 'note-big', title: 'ملاحظة ضخمة', html: '<p>' + 'x'.repeat(2100000) + '</p>', folderId: 'work', color: '', pinned: false, locked: false, enc: null, date: null, versions: [], lastVersionAt: 0, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }); A.persist(); }")
        big_tid = await A.evaluate(JS_ADD, ['بعد الملاحظة الضخمة'])
        await run(A); await A.wait_for_timeout(300)
        st = await A.evaluate("window.__egoSync.status()") if await A.evaluate("typeof window.__egoSync.status === 'function'") else ''
        ok('sync not stuck on a too-large record', 'رفض' not in await A.inner_text('#syncStatus') if await A.locator('#syncStatus').count() else True)
        sst = await A.evaluate("JSON.parse(localStorage.getItem('egofocus.sync.v1') || '{}')")
        ok('the rest still went to the server', ('t:' + big_tid) in sst.get('hashes', {}) and not sst.get('dirty') and list((sst.get('rejected') or {}).keys()) == ['n:note-big'])
        await A.click('[data-act=tab][data-v=settings]'); await A.wait_for_timeout(300)
        ok('status says one item did not sync', 'ما اتزامنش' in await A.inner_text('#syncStatus'))
        # 5.7.2: the server failing (500) on one record: retried, then set aside after 3 tries; the rest syncs.
        async def fail_one(route):
            body = route.request.post_data or ''
            if 'note-500' in body: await route.fulfill(status=500, content_type='application/json', body='{"error":"server error","why":"D1_ERROR: test"}')
            else: await route.continue_()
        await A.route('**/sync/push', fail_one)
        await A.evaluate("() => { const A = window.EGO_API; A.db.notes.push({ id: 'note-500', title: 'ملاحظة بتفشل', html: '<p>x</p>', folderId: 'work', color: '', pinned: false, locked: false, enc: null, date: null, versions: [], lastVersionAt: 0, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }); A.persist(); }")
        t500 = await A.evaluate(JS_ADD, ['مع خطأ الخادم'])
        await run(A); await A.wait_for_timeout(200)
        ok('500 on one record shows the reason', 'D1_ERROR: test' in await A.inner_text('#syncStatus'))
        sst = await A.evaluate("JSON.parse(localStorage.getItem('egofocus.sync.v1') || '{}')")
        ok('…while the rest still synced', ('t:' + t500) in sst.get('hashes', {}) and 'n:note-500' in sst.get('dirty', {}))
        await run(A); await run(A); await A.wait_for_timeout(200)
        sst = await A.evaluate("JSON.parse(localStorage.getItem('egofocus.sync.v1') || '{}')")
        ok('after 3 tries it is set aside and sync is green', 'n:note-500' in (sst.get('rejected') or {}) and 'رفض' not in await A.inner_text('#syncStatus'))
        await A.unroute('**/sync/push')
        # 5.7.3: the daily write limit is the server's problem, never one record's.
        async def quota(route):
            await route.fulfill(status=500, content_type='application/json', body='{"error":"server error","why":"D1_ERROR: Your account has exceeded D1\'s free tier daily row write limit."}')
        await A.route('**/sync/push', quota)
        q1 = await A.evaluate(JS_ADD, ['وقت الحد اليومي'])
        for _ in range(4): await run(A)
        sst = await A.evaluate("JSON.parse(localStorage.getItem('egofocus.sync.v1') || '{}')")
        ok('write-limit error: nothing set aside, change kept for later', ('t:' + q1) in sst.get('dirty', {}) and not any('t:' + q1 == k for k in (sst.get('rejected') or {})) and 'حده اليومي' in await A.inner_text('#syncStatus'))
        await A.unroute('**/sync/push'); await run(A)
        sst = await A.evaluate("JSON.parse(localStorage.getItem('egofocus.sync.v1') || '{}')")
        ok('…and it goes through once the server takes writes again', ('t:' + q1) in sst.get('hashes', {}) and ('t:' + q1) not in sst.get('dirty', {}))
        await ba.close(); await bb.close()

try:
    asyncio.run(main())
finally:
    srv.terminate(); web.shutdown()
print(f'{sum(results)} / {len(results)}')
sys.exit(0 if all(results) else 1)
