import asyncio, sys, http.server, threading, functools
from playwright.async_api import async_playwright
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
srv=http.server.ThreadingHTTPServer(("127.0.0.1",8773),functools.partial(Q,directory=sys.argv[1])); threading.Thread(target=srv.serve_forever,daemon=True).start()
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
        for vp in [{"width":1366,"height":860},{"width":393,"height":852}]:
            c=await b.new_context(viewport=vp, reduced_motion="reduce", locale="ar")
            await c.add_init_script("localStorage.setItem('egofocus.data.v1', JSON.stringify({tasks:[],events:[],settings:{onboarded:true}})); window.__picked=[]; HTMLInputElement.prototype.showPicker=function(){window.__picked.push(this.id||this.dataset.ppDay)}")
            pg=await c.new_page(); errs=[]; pg.on("pageerror",lambda e: errs.append(str(e)))
            await pg.goto("http://127.0.0.1:8773/index.html"); await pg.wait_for_timeout(500)
            await pg.evaluate("window.EGO_API.openTaskPage()"); await pg.wait_for_timeout(300)
            await pg.click("#taskDueChip"); await pg.wait_for_timeout(200)
            print(vp["width"], "chip opens picker:", await pg.evaluate("window.__picked"), errs)
            await c.close()
        await b.close()
asyncio.run(main())
