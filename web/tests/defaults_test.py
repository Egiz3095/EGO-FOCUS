import asyncio, functools, http.server, threading
from playwright.async_api import async_playwright
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
srv=http.server.ThreadingHTTPServer(("127.0.0.1",8789),functools.partial(Q,directory=__import__("os").path.join(__import__("os").path.dirname(__file__), ".."))); threading.Thread(target=srv.serve_forever,daemon=True).start()
r=[]
def ok(n,c): r.append(c); print(('PASS ' if c else 'FAIL ')+n)
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
        pg=await (await b.new_context(viewport={'width':393,'height':852},is_mobile=True,has_touch=True,locale='ar')).new_page()
        await pg.goto("http://127.0.0.1:8789/index.html"); await pg.wait_for_timeout(1200); await pg.click('[data-act=onbSkip]')
        await pg.click('[data-act=addTask]'); await pg.fill('#editTitle','مراجعة العقود'); await pg.click('#saveBtn'); await pg.wait_for_timeout(300)
        ok('new task defaults to work', await pg.evaluate("window.EGO_API.db.tasks[0].category") == 'work')
        ok('row shows العمل', 'العمل' in await pg.inner_text('.task'))
        await pg.click('[data-act=addTask]'); await pg.fill('#editTitle','موعد الدكتور تصنيف صحة بكرة 5 مساء'); await pg.click('#saveBtn'); await pg.wait_for_timeout(300)
        ok('spoken category still wins', await pg.evaluate("window.EGO_API.db.tasks.find(t=>t.title.includes('الدكتور')).category") == 'health')
        await pg.click('[data-act=tab][data-v=notes]'); await pg.click('[data-act=noteNew]'); await pg.wait_for_selector('#noteTitle')
        await pg.fill('#noteTitle', 'ملاحظة شغل'); await pg.wait_for_timeout(600); await pg.click('[data-act=noteBack]'); await pg.wait_for_timeout(300)
        ok('new note defaults to work folder', await pg.evaluate("window.EGO_API.db.notes.find(n=>n.title==='ملاحظة شغل').folderId") == 'work')
        await pg.click('[data-act=noteFolder][data-v=personal]'); await pg.click('[data-act=noteNew]'); await pg.wait_for_selector('#noteTitle')
        await pg.fill('#noteTitle', 'ملاحظة شخصية'); await pg.wait_for_timeout(600); await pg.click('[data-act=noteBack]'); await pg.wait_for_timeout(300)
        ok('open folder filter still wins', await pg.evaluate("window.EGO_API.db.notes.find(n=>n.title==='ملاحظة شخصية').folderId") == 'personal')
        await b.close()
asyncio.run(main()); srv.shutdown(); print(sum(r),'/',len(r))
