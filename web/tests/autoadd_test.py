"""Auto-add after dictation (5.3): 8 s default, choice in Settings, tap pauses."""
import asyncio, functools, http.server, os, threading
from playwright.async_api import async_playwright
WEB = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8841), functools.partial(Q, directory=WEB)); threading.Thread(target=srv.serve_forever, daemon=True).start()
r = []
def ok(n, c): r.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n)
count = lambda pg: pg.evaluate("window.EGO_API.db.tasks.length")
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pg = await (await b.new_context(viewport={'width': 393, 'height': 852}, is_mobile=True, has_touch=True, locale='ar', timezone_id='Asia/Riyadh')).new_page()
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://127.0.0.1:8841/index.html'); await pg.wait_for_timeout(1000); await pg.click('[data-act=onbSkip]')
        await pg.click('[data-act=addTask]'); await pg.fill('#editTitle', 'اتصل بالمورد بكرة 10 الصبح'); await pg.wait_for_timeout(300)
        ok('countdown shows 8 seconds', 'خلال 8 ثواني' in await pg.inner_text('#autoAddChip'))
        await pg.wait_for_timeout(5000)
        ok('not added after 5 s (old limit was 3 s)', await count(pg) == 0)
        await pg.wait_for_timeout(3500)
        ok('added after 8 s', await count(pg) == 1)
        # Pause by touching the title
        await pg.click('[data-act=addTask]'); await pg.fill('#editTitle', 'اجتماع الإدارة بكرة 11 الصبح'); await pg.wait_for_timeout(1000)
        await pg.tap('#editTitle'); await pg.wait_for_timeout(200)
        ok('touching the title pauses', 'اتوقف' in await pg.inner_text('#autoAddChip'))
        await pg.wait_for_timeout(9000)
        ok('paused: nothing added', await count(pg) == 1)
        await pg.type('#editTitle', ' في المكتب'); await pg.wait_for_timeout(300)
        ok('next word restarts the countdown', 'خلال 8 ثواني' in await pg.inner_text('#autoAddChip'))
        await pg.click('[data-act=autoCancel]'); await pg.click('#saveBtn'); await pg.wait_for_timeout(300)
        # Settings choice
        await pg.click('[data-act=tab][data-v=settings]'); await pg.wait_for_timeout(200)
        ok('settings shows 8 s selected', await pg.input_value('[data-set=autoAddMode]') == '8')
        await pg.select_option('[data-set=autoAddMode]', '12'); await pg.wait_for_timeout(200)
        await pg.click('[data-act=tab][data-v=home]'); await pg.click('[data-act=addTask]'); await pg.fill('#editTitle', 'مراجعة العقد بكرة 1 الظهر'); await pg.wait_for_timeout(300)
        ok('12 s choice used', 'خلال 12 ثانية' in await pg.inner_text('#autoAddChip'))
        await pg.click('[data-act=taskBack]'); await pg.wait_for_timeout(200)
        await pg.click('[data-act=tab][data-v=settings]'); await pg.select_option('[data-set=autoAddMode]', '0'); await pg.wait_for_timeout(200)
        await pg.click('[data-act=tab][data-v=home]'); await pg.click('[data-act=addTask]'); await pg.fill('#editTitle', 'مهمة يدوية بكرة 2 الظهر'); await pg.wait_for_timeout(300)
        ok('«بدون» turns auto-add off', (await pg.inner_text('#autoAddChip')).strip() == '')
        ok('no JS errors', not errs)
        await b.close()
asyncio.run(main()); srv.shutdown(); print(sum(r), '/', len(r))
