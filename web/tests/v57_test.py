# 5.7: personal greeting (name, time of day, next task / overdue / all done).
import asyncio, sys, http.server, threading, functools, os
from playwright.async_api import async_playwright
ROOT = sys.argv[1]; OUT = sys.argv[2]; os.makedirs(OUT, exist_ok=True)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 8777), functools.partial(Q, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = "http://127.0.0.1:8777/index.html"
res = []; errors = []
def ok(n, c): res.append(bool(c)); print(("PASS " if c else "FAIL ") + n)
INIT = "localStorage.getItem('egofocus.data.v1') || localStorage.setItem('egofocus.data.v1', JSON.stringify({tasks:[],events:[],settings:{onboarded:true,tipsSeen:['lp','ctx','voice','search'],morningPlan:false}}))"
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        ctx = await b.new_context(viewport={"width": 393, "height": 852}, device_scale_factor=2, is_mobile=True, has_touch=True, locale="ar", timezone_id="Asia/Riyadh", reduced_motion="reduce")
        await ctx.add_init_script(INIT)
        pg = await ctx.new_page(); pg.on("pageerror", lambda e: errors.append(str(e)))
        await pg.clock.set_fixed_time("2026-12-23T09:00:00+03:00")
        await pg.goto(URL); await pg.wait_for_timeout(500)
        ok("asks for a name once", await pg.locator(".name-ask").count() == 1)
        await pg.fill("#nameAsk", "محمد"); await pg.press("#nameAsk", "Enter"); await pg.wait_for_timeout(250)
        ok("greets by name in the morning", (await pg.inner_text(".home-head h1")).strip() == "صباح الخير يا محمد" and await pg.locator(".name-ask").count() == 0)
        await pg.evaluate("""() => { const A = window.EGO_API, d = h => { const x = new Date(); x.setHours(h, 0, 0, 0); return x; };
          A.S.add({ title: 'اجتماع العملاء', due: d(11), priority: 'normal', category: 'work', recurrence: 'none', offsets: [], subtasks: [] });
          A.S.add({ title: 'جرد المخزن', due: d(15), priority: 'normal', category: 'work', recurrence: 'none', offsets: [], subtasks: [] }); }""")
        await pg.wait_for_timeout(200)
        ok("tells the first thing today", "أول حاجة النهارده" in await pg.inner_text(".personal-line") and "اجتماع العملاء" in await pg.inner_text(".personal-line"))
        await pg.screenshot(path=f"{OUT}/1-morning.png")
        await pg.evaluate("window.EGO_API.db.tasks.forEach(t => { t.completed = true; t.completedAt = new Date().toISOString(); }); window.EGO_API.save(); window.EGO_API.render()")
        ok("praises when all done", "برافو يا محمد" in await pg.inner_text(".personal-line"))
        await pg.screenshot(path=f"{OUT}/2-done.png")
        await pg.click("[data-act=tab][data-v=settings]"); await pg.fill("input[data-set=userName]", "أحمد"); await pg.press("input[data-set=userName]", "Tab"); await pg.wait_for_timeout(200)
        await pg.click("[data-act=tab][data-v=home]"); await pg.wait_for_timeout(200)
        ok("name changeable in settings", "يا أحمد" in await pg.inner_text(".home-head h1"))
        await pg.clock.set_fixed_time("2026-12-25T10:00:00+03:00"); await pg.reload(); await pg.wait_for_timeout(500)
        ok("Friday greeting", (await pg.inner_text(".home-head h1")).strip() == "جمعة مباركة يا أحمد")
        ok("no JS errors", not errors)
        await b.close()
    print(f"{sum(res)} / {len(res)}"); sys.exit(0 if all(res) else 1)
asyncio.run(main())
