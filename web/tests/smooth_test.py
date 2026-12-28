# 5.10 — smoothness: partial redraw keeps scroll/focus, capped lists, smart dates,
# overdue → tomorrow, Undo instead of dialogs, pull-down search, shortcuts.
import asyncio, sys, json, time, http.server, threading, functools, os
from playwright.async_api import async_playwright
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
ROOT=sys.argv[1] if len(sys.argv)>1 else os.path.join(os.path.dirname(__file__),'..')
OUT=sys.argv[2] if len(sys.argv)>2 else '/tmp'
srv=http.server.ThreadingHTTPServer(("127.0.0.1",8792),functools.partial(Q,directory=ROOT)); threading.Thread(target=srv.serve_forever,daemon=True).start()
P,F=0,[]
def ok(n,c):
    global P
    if c: P+=1
    else: F.append(n); print("FAIL",n)
NOON="2026-12-28T12:00:00+03:00"
def seed():
    base=time.mktime(time.strptime("2026-12-28 12:00","%Y-%m-%d %H:%M"))
    def iso(h): return time.strftime('%Y-%m-%dT%H:%M:%S.000Z', time.gmtime(base-3*3600+h*3600))
    tasks=[{"id":"u%d"%i,"title":"مهمة قادمة %d"%i,"due":iso(30+i),"priority":"normal","category":"work","recurrence":"none","offsets":[],"subtasks":[],"completed":False,"createdAt":iso(-50),"updatedAt":iso(-1)} for i in range(120)]
    tasks+=[{"id":"o%d"%i,"title":"متأخرة %d"%i,"due":iso(-5-i),"priority":"normal","category":"work","recurrence":"none","offsets":[],"subtasks":[],"completed":False,"createdAt":iso(-50),"updatedAt":iso(-1)} for i in range(3)]
    notes=[{"id":"n%d"%i,"title":"ملاحظة %d"%i,"html":"نص","folderId":"work","createdAt":iso(-300),"updatedAt":iso(-i)} for i in range(150)]
    return {"tasks":tasks,"events":[],"notes":notes,"settings":{"onboarded":True,"tipsSeen":['lp','ctx','voice','search'],"morningPlan":False,"userName":"محمد"}}
init=f"if(!sessionStorage.getItem('s')){{sessionStorage.setItem('s',1);localStorage.setItem('egofocus.data.v1',{json.dumps(json.dumps(seed()))});}}"
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
        c=await b.new_context(viewport={"width":393,"height":852},is_mobile=True,has_touch=True,locale="ar",timezone_id="Asia/Riyadh")
        await c.clock.install(time=NOON); await c.add_init_script(init)
        pg=await c.new_page(); errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto("http://127.0.0.1:8792/index.html"); await pg.wait_for_timeout(800)
        # capped task list
        await pg.click("[data-act=tab][data-v=tasks]"); await pg.wait_for_timeout(500)
        ok("tasks: only first 40 upcoming drawn", await pg.locator(".task").count() <= 50 and await pg.locator("[data-act=moreTasks]").count()==1)
        await pg.click("[data-act=moreTasks]"); await pg.wait_for_timeout(300)
        ok("tasks: «عرض المزيد» draws more", await pg.locator(".task").count() >= 100)
        # partial redraw keeps scroll and the same nodes
        await pg.evaluate("window.scrollTo(0, 1500)"); await pg.wait_for_timeout(100)
        mark=await pg.evaluate("(()=>{const el=document.querySelectorAll('.task')[20]; el.__mark=1; return window.scrollY})()")
        await pg.evaluate("window.EGO_API.render()"); await pg.wait_for_timeout(100)
        ok("redraw keeps scroll position", abs(await pg.evaluate("window.scrollY")-mark) < 2)
        ok("redraw keeps unchanged rows (no rebuild)", await pg.evaluate("document.querySelectorAll('.task')[20].__mark===1"))
        # a change updates just that row
        await pg.evaluate("(()=>{const t=window.EGO_API.db.tasks.find(t=>t.id==='u5'); t.title='اتغيّر العنوان'; window.EGO_API.persist()})()"); await pg.wait_for_timeout(200)
        ok("a changed task updates on screen", await pg.locator(".task:has-text('اتغيّر العنوان')").count()==1)
        # notes capped
        await pg.click("[data-act=tab][data-v=notes]"); await pg.wait_for_timeout(500)
        ok("notes: first 60 drawn + more", await pg.locator(".note-row, .nrow, [data-act=noteOpen]").count() <= 70 and await pg.locator("[data-act=moreNotes]").count()==1)
        # typing survives a background redraw
        await pg.fill("#notesSearch", "ملاحظة 1"); await pg.focus("#notesSearch")
        await pg.evaluate("window.EGO_API.render()"); await pg.wait_for_timeout(100)
        ok("focus + typed text survive a redraw", await pg.evaluate("document.activeElement.id")=="notesSearch" and await pg.input_value("#notesSearch")=="ملاحظة 1")
        await pg.fill("#notesSearch", "")
        # overdue → tomorrow with undo
        await pg.click("[data-act=tab][data-v=home]"); await pg.wait_for_timeout(500)
        h0=await pg.evaluate("new Date(window.EGO_API.db.tasks.find(t=>t.id==='o0').due).getHours()")
        await pg.click(".overdue-banner [data-act=rescheduleOverdue][data-v='1']"); await pg.wait_for_timeout(300)
        d=await pg.evaluate("(()=>{const t=window.EGO_API.db.tasks.find(t=>t.id==='o0'); const d=new Date(t.due); return [d.getDate(), d.getHours()]})()")
        ok("overdue → tomorrow keeps its time", d==[29,h0])
        await pg.click(".undo button"); await pg.wait_for_timeout(200)
        d=await pg.evaluate("new Date(window.EGO_API.db.tasks.find(t=>t.id==='o0').due).getDate()")
        ok("undo puts them back", d==28)
        # smart dates
        await pg.click(".main-fab"); await pg.wait_for_selector("#editTitle")
        await pg.fill("#editTitle","اتصل بالمحاسب")
        ok("smart date chips shown", await pg.locator("[data-act=smartDate]").count()==3)
        await pg.click("[data-act=smartDate][data-v=tmrAm]"); await pg.wait_for_timeout(200)
        ok("«بكرة الصبح» = tomorrow 9:00 and highlighted", await pg.evaluate("(()=>{const d=window.EGO_API.ui.editDraft.due; return d.getDate()===29 && d.getHours()===9})()") and await pg.locator("[data-act=smartDate][data-v=tmrAm].on").count()==1)
        ok("title kept focus-free typing intact", await pg.input_value("#editTitle")=="اتصل بالمحاسب")
        # discard with undo (no dialog)
        dialogs=[]; pg.on("dialog", lambda d: (dialogs.append(d.message), asyncio.ensure_future(d.dismiss())))
        await pg.click("[data-act=taskBack]"); await pg.wait_for_timeout(300)
        ok("leaving an edited task: no dialog, Undo shown", not dialogs and await pg.locator(".undo").count()==1 and await pg.locator("#editTitle").count()==0)
        await pg.click(".undo button"); await pg.wait_for_timeout(300)
        ok("Undo reopens the draft as it was", await pg.input_value("#editTitle")=="اتصل بالمحاسب")
        await pg.click("[data-act=taskBack]"); await pg.wait_for_timeout(300)
        # pull to search
        await pg.evaluate("window.scrollTo(0,0)")
        cdp=await c.new_cdp_session(pg)
        async def touch(t, y): await cdp.send("Input.dispatchTouchEvent",{"type":t,"touchPoints":[] if t=="touchEnd" else [{"x":200,"y":y}]})
        await touch("touchStart",200)
        for y in range(210,330,12): await touch("touchMove",y)
        ok("pull shows the search hint", await pg.locator(".pull-search.ready").count()==1)
        await touch("touchEnd",0); await pg.wait_for_timeout(300)
        ok("release opens search", await pg.locator(".palette #palInput").count()==1)
        await pg.screenshot(path=OUT+"/smooth-search.png")
        await pg.keyboard.type("متأخرة 1"); await pg.wait_for_timeout(200)
        ok("search finds tasks", await pg.locator(".pal-item:has-text('متأخرة 1')").count()>=1)
        # undo instead of confirm in trash
        await pg.evaluate("document.querySelector('.palette-back').remove()")
        ok("no JS errors "+str(errs[:2]), not errs)
        await c.close()
        # shortcuts
        c=await b.new_context(viewport={"width":1440,"height":900},locale="ar"); await c.add_init_script(init); pg=await c.new_page()
        await pg.goto("http://127.0.0.1:8792/index.html?action=search"); await pg.wait_for_timeout(900)
        ok("shortcut ?action=search opens search", await pg.locator("#palInput").count()==1)
        await pg.goto("http://127.0.0.1:8792/index.html?action=projects"); await pg.wait_for_timeout(900)
        ok("shortcut ?action=projects opens projects", await pg.locator(".projects-view").count()==1)
        m=json.load(open(os.path.join(ROOT,"manifest.webmanifest")))
        ok("manifest has 6 shortcuts", len(m["shortcuts"])==6)
        await b.close()
    print(P,"/",P+len(F))
asyncio.run(main())
