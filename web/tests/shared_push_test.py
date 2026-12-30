# 5.11.2 — the reminders list: sent with the sync space, only after the first pull,
# and right away when the app is closed (no 4-second wait that never ran).
import asyncio, sys, json, time, os, http.server, threading, functools
from playwright.async_api import async_playwright
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
ROOT=sys.argv[1] if len(sys.argv)>1 else os.path.join(os.path.dirname(__file__),'..')
srv=http.server.ThreadingHTTPServer(("127.0.0.1",8799),functools.partial(Q,directory=ROOT)); threading.Thread(target=srv.serve_forever,daemon=True).start()
P,F=0,[]
def ok(n,c):
    global P
    if c: P+=1
    else: F.append(n); print("FAIL",n)
SPACE="cd"*32
now=time.time()
def iso(h): return time.strftime('%Y-%m-%dT%H:%M:%S.000Z', time.gmtime(now+h*3600))
data={"tasks":[{"id":"task1","title":"مراجعة","due":iso(3),"priority":"normal","category":"work","recurrence":"none","offsets":[0],"subtasks":[],"completed":False,"createdAt":iso(-5),"updatedAt":iso(-5)}],
  "events":[],"settings":{"onboarded":True,"tipsSeen":['lp','ctx','voice','search'],"morningPlan":False,"pushEnabled":True,"remindersEnabled":True,"pushShowTitles":True}}
sync_state={"code":"EGO-TEST-CODE","space":SPACE,"cursor":0,"hashes":{},"dirty":{},"photoDirty":{},"offset":0,"lastSync":0,"since":int(now*1000)}
init=f"""if(!sessionStorage.getItem('s')){{sessionStorage.setItem('s',1);localStorage.setItem('egofocus.data.v1',{json.dumps(json.dumps(data))});localStorage.setItem('egofocus.sync.v1',{json.dumps(json.dumps(sync_state))});}}
Notification.requestPermission=async()=>'granted';"""
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
        c=await b.new_context(viewport={"width":393,"height":852},is_mobile=True,has_touch=True,locale="ar")
        events=[]; t0=[0]
        async def route(r):
            u=r.request.url; path=u.split('workers.dev')[1]
            body=json.loads(r.request.post_data or '{}')
            if path=='/sync/pull':
                await asyncio.sleep(2.5)   # a slow first pull
                events.append(('pull',time.time())); return await r.fulfill(json={"items":[],"cursor":0,"more":False})
            if path=='/sync/push': return await r.fulfill(json={"ok":True,"accepted":[]})
            if path=='/sync': events.append(('list',time.time(),body)); return await r.fulfill(json={"ok":True,"stored":len(body.get('reminders',[])),"shared":bool(body.get('space'))})
            return await r.fulfill(json={"ok":True})
        await c.route("https://ego-focus-push.egofocus-10bf22d6.workers.dev/**", route)
        await c.add_init_script(init)
        pg=await c.new_page(); errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto("http://127.0.0.1:8799/index.html"); await pg.wait_for_timeout(9000)
        lists=[e for e in events if e[0]=='list']; pulls=[e for e in events if e[0]=='pull']
        ok("list was sent", len(lists)>=1)
        ok("list carries the sync space", lists and lists[0][2].get('space')==SPACE)
        ok("list sent only after the first pull finished", lists and pulls and lists[0][1] >= pulls[0][1])
        ok("list has the task reminder", lists and any(x['id'].startswith('task1|') for x in lists[0][2]['reminders']))
        # postpone the task, then close the app immediately: the new list must leave at once
        events.clear()
        await pg.evaluate("(()=>{const t=window.EGO_API.db.tasks[0]; t.due=new Date(Date.now()+30*3600e3).toISOString(); window.EGO_API.persist()})()")
        await pg.wait_for_timeout(300)
        await pg.evaluate("Object.defineProperty(document,'hidden',{configurable:true,get:()=>true}); Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>'hidden'}); document.dispatchEvent(new Event('visibilitychange'))")
        await pg.wait_for_timeout(700)
        lists=[e for e in events if e[0]=='list']
        ok("closing the app sends the new list right away (not after 4 s)", len(lists)==1)
        ok("…with the postponed time", lists and all(x['at'] > (now+29*3600)*1000 for x in lists[0][2]['reminders'] if x['id'].startswith('task1|')))
        ok("no JS errors "+str(errs[:2]), not errs)
        await b.close()
    print(P,"/",P+len(F))
asyncio.run(main())
