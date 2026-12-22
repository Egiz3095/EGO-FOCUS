import asyncio, functools, http.server, threading
from playwright.async_api import async_playwright
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
srv=http.server.ThreadingHTTPServer(("127.0.0.1",8790),functools.partial(Q,directory=__import__("os").path.join(__import__("os").path.dirname(__file__), ".."))); threading.Thread(target=srv.serve_forever,daemon=True).start()
r=[]
def ok(n,c): r.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n)
T = lambda t: f"window.EGO_API.db.tasks.find(x => x.title === '{t}')"
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
        pg=await (await b.new_context(viewport={'width':393,'height':852},is_mobile=True,has_touch=True,locale='ar',timezone_id='Asia/Riyadh')).new_page()
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.clock.set_fixed_time('2026-12-22T08:00:00+03:00')
        await pg.goto("http://127.0.0.1:8790/index.html"); await pg.wait_for_timeout(1200); await pg.click('[data-act=onbSkip]')
        await pg.evaluate("window.EGO_API.db.settings.autoAddAfterDictation = false; window.EGO_API.save()")
        await pg.click('[data-act=addTask]'); await pg.fill('#editTitle','اجتماع المتابعة كل أحد وأربعاء الساعة 10 الصبح'); await pg.wait_for_timeout(200)
        ok('hint shows «كل أحد وأربعاء»', 'كل أحد وأربعاء' in await pg.inner_text('#taskHint'))
        await pg.click('#saveBtn'); await pg.wait_for_timeout(300)
        t = await pg.evaluate(f"(() => {{ const t = {T('اجتماع المتابعة')}; return [t.recurrence, t.recDays, new Date(t.due).getDay(), new Date(t.due).getHours()]; }})()")
        ok('stored weekly Sun+Wed, first due Wed 10:00', t == ['weekly', [0, 3], 3, 10])
        await pg.click('[data-act=tab][data-v=tasks]'); await pg.wait_for_timeout(200)
        ok('row label', 'كل أحد وأربعاء' in await pg.inner_text('.task:has-text("اجتماع المتابعة")'))
        await pg.click('.task:has-text("اجتماع المتابعة") .check'); await pg.wait_for_timeout(600)
        ok('completing moves to Sunday', await pg.evaluate(f"new Date({T('اجتماع المتابعة')}.due).getDay()") == 0)
        # Manual controls: every 2 weeks on Mon+Thu
        await pg.click('[data-act=addTask]'); await pg.fill('#editTitle','تقرير المشتريات'); await pg.click('[data-act=taskDetails]')
        await pg.click('[data-act=taskRec][data-v=weekly]'); await pg.wait_for_timeout(100)
        ok('weekday chips appear', await pg.locator('[data-act=recDay]').count() == 7)
        await pg.click('[data-act=recDay][data-v="1"]'); await pg.click('[data-act=recDay][data-v="4"]'); await pg.click('[data-act=recDay][data-v="2"]')  # add Mon, Thu; remove Tue (due day)
        await pg.select_option('[data-f=recEvery]', '2'); await pg.wait_for_timeout(100)
        await pg.screenshot(path='/tmp/rec_controls.png')
        await pg.click('#saveBtn'); await pg.wait_for_timeout(300)
        t = await pg.evaluate(f"(() => {{ const t = {T('تقرير المشتريات')}; return [t.recurrence, t.recEvery, t.recDays, [1,4].includes(new Date(t.due).getDay())]; }})()")
        ok('manual: every 2 weeks Mon+Thu, due aligned', t == ['weekly', 2, [1, 4], True])
        ok('label for manual rule', 'كل أسبوعين: اثنين وخميس' in await pg.inner_text('.task:has-text("تقرير المشتريات")'))
        # Monthly last day
        await pg.click('[data-act=addTask]'); await pg.fill('#editTitle','صرف الرواتب آخر يوم في كل شهر 10 الصبح'); await pg.wait_for_timeout(150); await pg.click('#saveBtn'); await pg.wait_for_timeout(300)
        t = await pg.evaluate(f"(() => {{ const t = {T('صرف الرواتب')}; return [t.recurrence, t.recLast, new Date(t.due).getDate()]; }})()")
        ok('last day of month', t == ['monthly', True, 31])
        await pg.click('[data-act=goCalendar]'); await pg.click('[data-act=calNext]'); await pg.click('[data-act=calNext]'); await pg.wait_for_timeout(200)
        await pg.click('.day[aria-label*="28 فبراير"]'); await pg.wait_for_timeout(200)
        ok('calendar shows it on 28 Feb', await pg.locator('.task:has-text("صرف الرواتب")').count() == 1)
        # Editing keeps the rule
        await pg.click('[data-act=calToday]'); await pg.click('[data-act=goTasks]'); await pg.wait_for_timeout(200)
        await pg.click('.task:has-text("تقرير المشتريات") .title'); await pg.click('[data-act=taskDetails]')
        ok('editor shows saved rule', await pg.locator('[data-act=recDay].on').count() == 2 and await pg.input_value('[data-f=recEvery]') == '2')
        ok('no errors', not errs)
        await b.close()
asyncio.run(main()); srv.shutdown(); print(sum(r),'/',len(r))
