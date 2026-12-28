# 5.11 — opening screen: E·G·O + greeting + today's summary, first open of the day only.
import asyncio, sys, json, os, http.server, threading, functools
from playwright.async_api import async_playwright
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
ROOT=sys.argv[1] if len(sys.argv)>1 else os.path.join(os.path.dirname(__file__),'..'); OUT=sys.argv[2] if len(sys.argv)>2 else '/tmp'
srv=http.server.ThreadingHTTPServer(("127.0.0.1",8795),functools.partial(Q,directory=ROOT)); threading.Thread(target=srv.serve_forever,daemon=True).start()
P,F=0,[]
def ok(n,c):
    global P
    if c: P+=1
    else: F.append(n); print("FAIL",n)
data={"tasks":[{"id":"a","title":"اجتماع","due":"2026-12-28T14:00:00.000Z","priority":"normal","category":"work","recurrence":"none","offsets":[],"subtasks":[],"completed":False,"createdAt":"2026-12-27T10:00:00.000Z","updatedAt":"2026-12-27T10:00:00.000Z"},
  {"id":"b","title":"تقرير","due":"2026-12-28T15:00:00.000Z","priority":"normal","category":"work","recurrence":"none","offsets":[],"subtasks":[],"completed":False,"createdAt":"2026-12-27T10:00:00.000Z","updatedAt":"2026-12-27T10:00:00.000Z"},
  {"id":"c","title":"فاتورة","due":"2026-12-27T08:00:00.000Z","priority":"normal","category":"work","recurrence":"none","offsets":[],"subtasks":[],"completed":False,"createdAt":"2026-12-26T10:00:00.000Z","updatedAt":"2026-12-26T10:00:00.000Z"}],
  "events":[],"settings":{"onboarded":True,"tipsSeen":['lp','ctx','voice','search'],"morningPlan":False,"userName":"محمد"}}
init=f"if(!sessionStorage.getItem('s')){{sessionStorage.setItem('s',1);localStorage.setItem('egofocus.data.v1',{json.dumps(json.dumps(data))});}}"
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
        c=await b.new_context(service_workers="block",viewport={"width":393,"height":852},device_scale_factor=3,is_mobile=True,has_touch=True,locale="ar",timezone_id="Asia/Riyadh")
        await c.clock.install(time="2026-12-28T09:30:00+03:00"); await c.add_init_script(init)
        pg=await c.new_page(); errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto("http://127.0.0.1:8795/index.html?splash=1"); await pg.wait_for_timeout(200)
        ok("opening screen shows on first open of the day", await pg.locator("#splash").is_visible())
        await pg.wait_for_timeout(1100); await pg.screenshot(path=OUT+"/splash.png")
        ok("greeting with name", await pg.inner_text("#spHello")=="صباح الخير يا محمد")
        s=await pg.inner_text("#spSum"); ok("today's summary: "+s, "مهمتين" in s and "واحدة متأخرة" in s)
        x=await pg.locator("#splash").bounding_box(); w=await pg.locator(".sp-word").bounding_box()
        ok("logo centred", abs((w["x"]+w["width"]/2)-196.5) < 6)
        await pg.wait_for_timeout(1500)
        ok("slides away by itself (~2s)", await pg.locator("#splash").count()==0)
        await pg.goto("http://127.0.0.1:8795/index.html?splash=1"); await pg.wait_for_timeout(300)
        ok("not shown again the same day", not await pg.locator("#splash").is_visible())
        await pg.evaluate("localStorage.removeItem('egofocus.splashDay')")
        await pg.goto("http://127.0.0.1:8795/index.html?splash=1"); await pg.wait_for_timeout(400)
        await pg.mouse.click(196, 300); await pg.wait_for_timeout(650)
        ok("a tap skips it", await pg.locator("#splash").count()==0)
        ok("no JS errors "+str(errs[:2]), not errs)
        await b.close()
    print(P,"/",P+len(F))
asyncio.run(main())
