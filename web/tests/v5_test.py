"""5.0: attachments (+ chunked sync), weekly review, calendar feed.
Run from repo root: python3 web/tests/v5_test.py web /tmp/shots"""
import asyncio, functools, http.server, json, os, subprocess, sys, threading, urllib.request
from playwright.async_api import async_playwright
WEB = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'web'); SHOTS = sys.argv[2] if len(sys.argv) > 2 else '/tmp/shots'
ROOT = os.path.dirname(WEB); os.makedirs(SHOTS, exist_ok=True); results = []
def ok(n, c): results.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
web = http.server.ThreadingHTTPServer(('127.0.0.1', 8771), functools.partial(Q, directory=WEB)); threading.Thread(target=web.serve_forever, daemon=True).start()
wm = os.path.join(ROOT, 'server', 'tests', 'worker.mjs'); open(wm, 'w').write(open(os.path.join(ROOT, 'server', 'worker.js')).read())
srv = subprocess.Popen(['node', '--experimental-sqlite', '--no-warnings', os.path.join(WEB, 'tests', 'sync_server.mjs'), '8790', wm, os.path.join(ROOT, 'server', 'schema.sql')], stdout=subprocess.PIPE); srv.stdout.readline()
BIG = os.path.join(SHOTS, 'big.bin'); open(BIG, 'wb').write(os.urandom(2200 * 1024))
PDF = os.path.join(SHOTS, 'فاتورة.pdf'); open(PDF, 'wb').write(b'%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n')

async def device(p, width, mobile, fixed=None):
    b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = await b.new_context(viewport={'width': width, 'height': 852 if mobile else 900}, is_mobile=mobile, has_touch=mobile, locale='ar', timezone_id='Asia/Riyadh')
    await ctx.add_init_script("window.EGO_SYNC_URL = 'http://127.0.0.1:8790';")
    await ctx.route('**/push-config.js*', lambda r: r.fulfill(status=200, content_type='application/javascript', body="window.EGO_PUSH_URL = 'http://127.0.0.1:8790';"))
    pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
    if fixed: await pg.clock.set_fixed_time(fixed)
    await pg.goto('http://127.0.0.1:8771/index.html'); await pg.wait_for_timeout(1000); await pg.click('[data-act=onbSkip]')
    await pg.evaluate("window.EGO_API.db.settings.autoAddAfterDictation = false; window.EGO_API.save()")
    return b, pg, errs
T = lambda t: f"window.EGO_API.db.tasks.find(x => x.title === '{t}')"

async def main():
    async with async_playwright() as p:
        # ---------- Weekly review (Friday 17:00) ----------
        b0, R, er = await device(p, 393, True, '2026-12-25T17:00:00+03:00')
        await R.evaluate("""() => { const A = window.EGO_API, now = new Date();
          const a = A.S.add({ title: 'تحديث العقود', due: new Date(now.getTime() + 2 * 3600e3), offsets: [] }); a.postponeCount = 3;
          A.S.add({ title: 'جرد المخزن', due: new Date(now.getTime() - 50 * 3600e3), offsets: [] });
          A.S.add({ title: 'مهمة عادية', due: new Date(now.getTime() + 5 * 3600e3), offsets: [] }); A.persist(); }""")
        ok('review: home banner on Friday', await R.is_visible('.review-banner'))
        await R.click('[data-act=reviewOpen]'); await R.wait_for_timeout(300)
        ok('review: postponed + overdue listed, ordinary task not', await R.locator('.rv-item:has-text("تحديث العقود")').count() == 1 and await R.locator('.rv-item:has-text("جرد المخزن")').count() == 1 and await R.locator('.rv-item:has-text("مهمة عادية")').count() == 0)
        await R.screenshot(path=SHOTS + '/v5_review.png')
        await R.click('.rv-item:has-text("تحديث العقود") [data-act=rvNextWeek]'); await R.wait_for_timeout(200)
        d = await R.evaluate(f"(() => {{ const t = {T('تحديث العقود')}; const d = new Date(t.due); return [d.getDay(), d.getDate(), t.postponeCount]; }})()")
        ok('review: «next week» → Sunday 27, counter reset', d == [0, 27, 0])
        await R.click('.rv-item:has-text("جرد المخزن") [data-act=rvSplit]'); await R.fill('#rvSplitText', 'عد البلك\nمراجعة الفواتير\nكتابة التقرير'); await R.click('[data-act=rvSplitGo]'); await R.wait_for_timeout(200)
        titles = await R.evaluate("window.EGO_API.db.tasks.map(t => t.title)")
        ok('review: split into 3 steps, original gone', all(x in titles for x in ['عد البلك', 'مراجعة الفواتير', 'كتابة التقرير']) and 'جرد المخزن' not in titles)
        await R.click('[data-act=reviewFinish]'); await R.wait_for_timeout(200)
        ok('review: banner gone after finishing', not await R.is_visible('.review-banner'))
        await R.click('[data-act=tab][data-v=tasks]'); await R.wait_for_timeout(200)
        await R.evaluate(f"window.EGO_API.S.postpone({T('مهمة عادية')})")
        ok('postpone counts', await R.evaluate(f"{T('مهمة عادية')}.postponeCount") == 1)
        ok('review: no JS errors', not er); await b0.close()

        # ---------- Attachments on the phone ----------
        ba, A, ea = await device(p, 393, True)
        await A.click('[data-act=addTask]'); await A.fill('#editTitle', 'دفع فاتورة الكهرباء'); await A.click('[data-act=taskDetails]')
        await A.set_input_files('#taskFiles', [PDF, BIG]); await A.wait_for_timeout(800)
        ok('attachments shown as cards before saving', await A.locator('.att-card:not(.att-add)').count() == 2 and 'فاتورة' in await A.inner_text('.att-card >> nth=0') and 'PDF' in await A.inner_text('.att-card >> nth=0'))
        await A.screenshot(path=SHOTS + '/v5_attach.png')
        await A.click('#saveBtn'); await A.wait_for_timeout(400)
        meta = await A.evaluate(f"{T('دفع فاتورة الكهرباء')}.files.map(f => [f.name, f.size])")
        ok('task stores 2 attachments', len(meta) == 2 and meta[1][1] == 2200 * 1024)
        await A.click('[data-act=tab][data-v=tasks]'); await A.wait_for_timeout(200)
        ok('row shows paperclip count', '2' in await A.inner_text('.task:has-text("دفع فاتورة") .meta'))
        # cancelled new task: its attachment is not kept
        await A.click('[data-act=addTask]'); await A.fill('#editTitle', 'مسودة'); await A.click('[data-act=taskDetails]'); await A.set_input_files('#taskFiles', [PDF]); await A.wait_for_timeout(500)
        await A.click('[data-act=taskBack]'); await A.wait_for_timeout(7000)  # 5.10: removed after the Undo window
        ok('cancelled draft leaves no stored file', len(await A.evaluate("window.EGO_API.Files.keys()")) == 2)

        # ---------- Sync carries attachments (chunked) ----------
        bb, B, eb = await device(p, 1200, False)
        await A.click('[data-act=tab][data-v=settings]'); await A.click('[data-act=syncCreate]'); await A.wait_for_selector('#syncCode', timeout=15000)
        code = (await A.inner_text('#syncCode')).strip(); await A.click('.sheet [data-act=close]')
        await A.evaluate("window.__egoSync.run()")
        dump = urllib.request.urlopen('http://127.0.0.1:8790/__dump').read().decode()
        ok('big file stored as 4 encrypted chunks (600 KB each)', sum(1 for x in json.loads(dump) if x['k'].startswith('fc:')) == 5 and 'PDF-1.4' not in dump)
        await B.click('[data-act=tab][data-v=settings]'); await B.click('[data-act=syncJoinOpen]'); await B.fill('#syncCodeInput', code); await B.click('[data-act=syncJoin]')
        await B.wait_for_selector('#syncStatus', timeout=20000); await B.evaluate("window.__egoSync.run()")
        sizes = await B.evaluate(f"Promise.all({T('دفع فاتورة الكهرباء')}.files.map(f => window.EGO_API.Files.get(f.id).then(b => b ? b.size : 0)))")
        ok('second device rebuilt both files byte-for-byte size', sizes == [len(open(PDF, 'rb').read()), 2200 * 1024])
        same = await B.evaluate(f"""(async () => {{ const f = {T('دفع فاتورة الكهرباء')}.files[0]; const b = await window.EGO_API.Files.get(f.id); return (await b.text()).startsWith('%PDF-1.4'); }})()""")
        ok('file content intact', same)
        # remove one attachment on A -> gone on B
        await A.click('[data-act=tab][data-v=tasks]'); await A.click('.task:has-text("دفع فاتورة") .title'); await A.click('[data-act=taskDetails]')
        await A.click('[data-act=fileDel] >> nth=1'); await A.click('#saveBtn'); await A.wait_for_timeout(300)
        await A.evaluate("window.EGO_API.Files.gc()"); await A.wait_for_timeout(200)
        await A.evaluate("window.__egoSync.run()"); await B.evaluate("window.__egoSync.run()")
        ok('removed attachment deleted on the other device', len(await B.evaluate("window.EGO_API.Files.keys()")) == 1 and len(await B.evaluate(f"{T('دفع فاتورة الكهرباء')}.files")) == 1)

        # ---------- Calendar feed ----------
        await A.evaluate(f"(() => {{ const t = {T('دفع فاتورة الكهرباء')}; t.recurrence = 'monthly'; t.recLast = true; window.EGO_API.save(); }})()")
        await B.click('.sb-item[data-v=settings]'); await B.wait_for_timeout(200)
        await A.click('[data-act=tab][data-v=settings]'); await A.click('[data-act=icsOn]'); await A.wait_for_timeout(800)
        url = await A.evaluate("window.EGO_API.Cal.url()")
        ok('calendar link created', url.startswith('http://127.0.0.1:8790/ics/') and await A.locator('a[href^="webcal:"]').count() == 1)
        await A.screenshot(path=SHOTS + '/v5_calendar_settings.png', full_page=True)
        ics = urllib.request.urlopen(url).read().decode()
        ok('feed has the task with its repeat rule', 'SUMMARY:دفع فاتورة الكهرباء' in ics and 'RRULE:FREQ=MONTHLY;BYMONTHDAY=-1' in ics)
        try:
            import icalendar; cal = icalendar.Calendar.from_ical(ics); ok('feed parses as a valid calendar', len([c for c in cal.walk('VEVENT')]) >= 1)
        except ImportError: pass
        await A.evaluate(f"(() => {{ const t = {T('دفع فاتورة الكهرباء')}; t.title = 'دفع فاتورة المياه'; window.EGO_API.save(); }})()")
        await A.evaluate("window.EGO_API.Cal.upload()")
        ok('feed follows edits', 'دفع فاتورة المياه' in urllib.request.urlopen(url).read().decode())
        await A.evaluate("window.__egoSync.run()"); await B.evaluate("window.__egoSync.run()")
        ok('calendar link shared with synced device', (await B.evaluate("window.EGO_API.Cal.url()")) == url)
        await A.click('[data-act=icsOff]'); await A.wait_for_timeout(500)
        try: urllib.request.urlopen(url); gone = False
        except Exception: gone = True
        ok('turning it off deletes the feed', gone)
        ok('no JS errors', not ea and not eb)
        if ea or eb: print(ea, eb)
        await ba.close(); await bb.close()
try: asyncio.run(main())
finally: srv.terminate(); web.shutdown()
print(f'{sum(results)} / {len(results)}'); sys.exit(0 if all(results) else 1)
