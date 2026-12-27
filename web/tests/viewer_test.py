# 5.9.3 — full-screen project viewer: no reload on redraw, status dot, edge swipe, desktop bar, side by side
import asyncio, sys, json, time, http.server, threading, functools
from playwright.async_api import async_playwright
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
OUT=sys.argv[2] if len(sys.argv)>2 else "/tmp"
srv=http.server.ThreadingHTTPServer(("127.0.0.1",8783),functools.partial(Q,directory=sys.argv[1])); threading.Thread(target=srv.serve_forever,daemon=True).start()
now=time.time()*1000
def repo(n,d): return {"name":n,"full_name":"Egiz3095/"+n,"description":d,"homepage":None,"has_pages":True,"owner":{"login":"Egiz3095"},"html_url":"https://github.com/Egiz3095/"+n,"pushed_at":"2026-12-27T10:00:00Z","open_issues_count":0,"private":False,"fork":False,"language":"HTML"}
repos=[repo("Crusher","لوحة الكسارة"),repo("Zahal","داشبورد زحل"),repo("Tajweed","التجويد")]
st={"Egiz3095/Crusher":{"at":now,"run":{"name":"pages","status":"completed","conclusion":"failure","when":"2026-12-27T10:00:00Z","url":""},"prs":0},
    "Egiz3095/Zahal":{"at":now,"run":{"name":"pages","status":"completed","conclusion":"success","when":"2026-12-27T10:00:00Z","url":""},"prs":0}}
data={"tasks":[],"events":[],"settings":{"onboarded":True,"tipsSeen":['lp','ctx','voice','search'],"morningPlan":False,"ghUser":"Egiz3095"}}
init=f"localStorage.setItem('egofocus.data.v1',{json.dumps(json.dumps(data))});localStorage.setItem('egofocus.gh.v1',{json.dumps(json.dumps({'user':'Egiz3095','at':now,'repos':repos}))});localStorage.setItem('egofocus.ghStatus.v1',{json.dumps(json.dumps(st))});"
def site(name,color): return f"<html dir=rtl><body style='margin:0;font:22px sans-serif;background:#eef2f7'><header style='background:{color};color:#fff;padding:22px'><b>{name}</b></header><div style='margin:16px;height:260px;border-radius:20px;background:#fff'></div><script>window.loadedAt=Date.now()</script></body></html>"
P,F=0,[]
def ok(n,c):
    global P
    if c: P+=1
    else: F.append(n); print("FAIL",n)
async def route(r):
    u=r.request.url
    n="Crusher" if "Crusher" in u else "Zahal" if "Zahal" in u else "Tajweed"
    await r.fulfill(body=site(n,{"Crusher":"#2b4c7e","Zahal":"#1E7B85","Tajweed":"#7a4"}[n]),content_type="text/html; charset=utf-8")
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
        # phone
        c=await b.new_context(viewport={"width":393,"height":852},device_scale_factor=2,is_mobile=True,has_touch=True,locale="ar")
        await c.route("https://api.github.com/**", lambda r: r.abort()); await c.route("https://egiz3095.github.io/**", route)
        await c.add_init_script("if(!sessionStorage.getItem('s')){sessionStorage.setItem('s',1);"+init+"}")
        pg=await c.new_page(); await pg.goto("http://127.0.0.1:8783/index.html"); await pg.wait_for_timeout(800)
        await pg.click("[data-act=tab][data-v=projects]"); await pg.wait_for_timeout(300)
        await pg.click('.pj-card:has-text("Crusher") [data-act=pjOpen]'); await pg.wait_for_timeout(900)
        fr=pg.frame_locator("#pjHost iframe.pj-frame.on")
        t0=await pg.evaluate("document.querySelector('#pjHost iframe.on').contentWindow ? 1 : 0")
        first=await pg.frames[1].evaluate("window.loadedAt") if len(pg.frames)>1 else None
        await pg.evaluate("for(let i=0;i<5;i++) window.EGO_API.render()"); await pg.wait_for_timeout(400)
        again=await pg.frames[1].evaluate("window.loadedAt")
        ok("app redraws don't reload the site", first and first==again and await pg.locator("#pjHost iframe.pj-frame").count()==1)
        ok("red dot on bubble when last deploy failed", await pg.locator(".pj-float .pj-sdot.bad").count()==1)
        await pg.screenshot(path=OUT+"/v_phone1.png")
        # edge swipe (right edge in Arabic)
        await pg.mouse.move(386,420); await pg.mouse.down(); await pg.mouse.move(330,420,steps=5)
        await pg.screenshot(path=OUT+"/v_phone2.png")
        await pg.mouse.move(240,420,steps=5); await pg.mouse.up(); await pg.wait_for_timeout(300)
        ok("edge swipe goes back", await pg.locator(".project-page").count()==0 and not await pg.locator("#pjHost").is_visible())
        # keep-alive: reopen is instant (same frame)
        await pg.click('.pj-card:has-text("Crusher") [data-act=pjOpen]'); await pg.wait_for_timeout(300)
        ok("reopening keeps the same page (no reload)", await pg.frames[1].evaluate("window.loadedAt")==first)
        # short swipe doesn't go back
        await pg.mouse.move(386,420); await pg.mouse.down(); await pg.mouse.move(350,420,steps=4); await pg.mouse.up(); await pg.wait_for_timeout(200)
        ok("short swipe stays", await pg.locator(".project-page.site").count()==1)
        # toggle off
        await pg.click(".pj-float .grip"); await pg.wait_for_timeout(250); await pg.screenshot(path=OUT+"/v_phone3.png")
        await pg.click("[data-act=pjEdgeToggle]"); await pg.wait_for_timeout(200)
        ok("edge swipe can be turned off", await pg.locator(".pj-edge").count()==0 and await pg.evaluate("localStorage.getItem('egofocus.pjEdge')")=="false")
        await c.close()
        # desktop
        c=await b.new_context(viewport={"width":1440,"height":900},locale="ar")
        await c.route("https://api.github.com/**", lambda r: r.abort()); await c.route("https://egiz3095.github.io/**", route)
        await c.add_init_script("if(!sessionStorage.getItem('s')){sessionStorage.setItem('s',1);"+init+"}")
        pg=await c.new_page(); await pg.goto("http://127.0.0.1:8783/index.html"); await pg.wait_for_timeout(800)
        await pg.click("[data-act=tab][data-v=projects]"); await pg.wait_for_timeout(300)
        await pg.click('.pj-card:has-text("Crusher") [data-act=pjOpen]'); await pg.wait_for_timeout(600)
        ok("desk: bar peeks on open", await pg.locator(".pj-dbar.pj-peek").count()==1)
        await pg.screenshot(path=OUT+"/v_desk1.png")
        await pg.wait_for_timeout(2400); await pg.mouse.move(700,500)
        bb=await pg.locator(".pj-dbar").bounding_box(); ok("desk: bar hides after", bb["y"]+bb["height"]<=2)
        await pg.mouse.move(700,4); await pg.wait_for_timeout(450)
        bb=await pg.locator(".pj-dbar").bounding_box(); ok("desk: bar shows on hover at top", bb["y"]>=5)
        await pg.select_option("select[data-pj=split]", "gh-Zahal"); await pg.wait_for_timeout(700)
        boxes=[await f.bounding_box() for f in await pg.locator("#pjHost iframe.pj-frame.on").all()]
        ok("desk: two projects side by side", len(boxes)==2 and abs(boxes[0]["width"]-boxes[1]["width"])<4 and boxes[0]["width"]>600)
        await pg.mouse.move(700,4); await pg.wait_for_timeout(450); await pg.screenshot(path=OUT+"/v_desk2.png")
        ok("desk: loading bar gone after load", not await pg.evaluate("document.getElementById('pjHost').classList.contains('loading')")); await pg.click("[data-act=pjSplitOff]"); await pg.wait_for_timeout(300)
        ok("desk: back to one", await pg.locator("#pjHost iframe.pj-frame.on").count()==1)
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
        ok("desk: Esc goes back", await pg.locator(".project-page").count()==0)
        await b.close()
    print(P,"/",P+len(F))
asyncio.run(main())
