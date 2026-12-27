# 5.8 مشاريعي: list from GitHub (mocked), pin/rename/colour/hide (synced data),
# open inside, details with status + PRs, tasks/notes linked, manual link,
# recent on home, Ctrl+K entries.
import asyncio, sys, http.server, threading, functools, os, json
from playwright.async_api import async_playwright
ROOT = sys.argv[1]; OUT = sys.argv[2]; os.makedirs(OUT, exist_ok=True)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 8779), functools.partial(Q, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = "http://127.0.0.1:8779/index.html"
res = []; errors = []; calls = []
def ok(n, c): res.append(bool(c)); print(("PASS " if c else "FAIL ") + n)
REPOS = [
  {"name": "Crusher", "full_name": "Egiz3095/Crusher", "description": "لوحة الكسارة", "homepage": "", "has_pages": True, "owner": {"login": "Egiz3095"}, "html_url": "https://github.com/Egiz3095/Crusher", "pushed_at": "2026-12-26T10:00:00Z", "open_issues_count": 1, "private": False, "fork": False, "language": "HTML"},
  {"name": "EGO-FOCUS", "full_name": "Egiz3095/EGO-FOCUS", "description": "Arabic tasks app", "homepage": "https://egiz3095.github.io/EGO-FOCUS/web/", "has_pages": True, "owner": {"login": "Egiz3095"}, "html_url": "https://github.com/Egiz3095/EGO-FOCUS", "pushed_at": "2026-12-27T09:00:00Z", "open_issues_count": 0, "private": False, "fork": False, "language": "JavaScript"},
  {"name": "scratch", "full_name": "Egiz3095/scratch", "description": None, "homepage": None, "has_pages": False, "owner": {"login": "Egiz3095"}, "html_url": "https://github.com/Egiz3095/scratch", "pushed_at": "2026-10-01T09:00:00Z", "open_issues_count": 0, "private": False, "fork": False, "language": None}]
INIT = "try { if (location.hostname === '127.0.0.1') localStorage.getItem('egofocus.data.v1') || localStorage.setItem('egofocus.data.v1', JSON.stringify({tasks:[],events:[],notes:[{id:'n1',title:'ملاحظات الكسارة',html:'<p>x</p>',folderId:'work',versions:[],createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()}],settings:{onboarded:true,tipsSeen:['lp','ctx','voice','search'],morningPlan:false,userName:'محمد'}})) } catch (e) {}"
async def gh(route):
    u = route.request.url; calls.append(u)
    if '/users/Egiz3095/repos' in u: body = REPOS
    elif '/actions/runs' in u: body = {"workflow_runs": [{"name": "pages build and deployment", "status": "completed", "conclusion": "success" if 'Crusher' in u else "failure", "updated_at": "2026-12-27T08:00:00Z", "html_url": "https://github.com/x"}]}
    elif '/pulls' in u: body = [{"id": 1}, {"id": 2}] if 'Crusher' in u else []
    else: body = {}
    await route.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'}, body=json.dumps(body))
async def site(route): await route.fulfill(status=200, content_type='text/html', body='<html><body><h1>لوحة الكسارة</h1></body></html>')
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        for name, vp, mob in [("phone", {"width": 393, "height": 852}, True), ("desk", {"width": 1366, "height": 860}, False)]:
            ctx = await b.new_context(viewport=vp, device_scale_factor=2 if mob else 1, is_mobile=mob, has_touch=mob, locale="ar", timezone_id="Asia/Riyadh", reduced_motion="reduce")
            await ctx.add_init_script(INIT)
            await ctx.route("https://api.github.com/**", gh)
            pg = await ctx.new_page(); pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.on("dialog", lambda d: asyncio.ensure_future(d.accept()))
            await pg.goto(URL); await pg.wait_for_timeout(2200)
            await pg.click("[data-act=tab][data-v=projects]"); await pg.wait_for_timeout(500)
            ok(f"{name}: projects tab lists GitHub repos", await pg.locator(".pj-card").count() == 3)
            ok(f"{name}: Pages link worked out", await pg.locator('.pj-card:has-text("Crusher") .pj-open').count() == 1 and await pg.locator('.pj-card:has-text("scratch") .pj-open').count() == 0)
            if name == "desk":
                await pg.screenshot(path=f"{OUT}/{name}-list.png")
                await pg.click('.pj-card:has-text("Crusher") [data-act=pjOpen]'); await pg.wait_for_timeout(500)
                bb = await pg.locator(".project-page").bounding_box()
                ok("desk: project opens full page (not the side panel)", bb and bb["width"] >= 1360 and bb["x"] <= 1 and await pg.evaluate("!document.body.classList.contains('panel-open')"))
                await pg.screenshot(path=f"{OUT}/desk-site.png")
                ok("desk: top bar peeks with the project name", await pg.locator(".pj-dbar.pj-peek:has-text('Crusher')").count() == 1 and not await pg.locator(".pj-float").is_visible())
                await pg.mouse.move(700, 3); await pg.wait_for_timeout(400)
                await pg.click(".pj-dbar [data-act=pjBack]"); await pg.wait_for_timeout(200)
                await pg.click('.pj-card:has-text("Crusher") [data-act=pjInfo]'); await pg.wait_for_timeout(400)
                bb = await pg.locator(".project-page").bounding_box()
                ok("desk: details full page too", bb and bb["width"] >= 1360)
                await pg.screenshot(path=f"{OUT}/desk-info.png")
                await pg.click("[data-act=pjBack]"); await pg.wait_for_timeout(200)
                ok("desk: back returns to the list", await pg.locator(".project-page").count() == 0 and await pg.locator(".pj-card").count() == 3)
                continue
            # pin + rename + colour
            await pg.click('.pj-card:has-text("Crusher") [data-act=pjEdit]'); await pg.wait_for_timeout(200)
            await pg.fill("#pjName", "لوحة الكسارة"); await pg.evaluate("document.getElementById('pjPin').checked = true"); await pg.click(".pj-color >> nth=2"); await pg.click("[data-act=pjSave]"); await pg.wait_for_timeout(400)
            d = await pg.evaluate("window.EGO_API.db.projects.find(x => x.id === 'gh-Crusher')")
            ok("pin/rename/colour saved in synced data", d and d['name'] == 'لوحة الكسارة' and d['pinned'] and d['color'] == '#C4561E')
            ok("pinned section on top with deploy status", await pg.locator(".sec-title >> nth=0").inner_text() == "المثبّتة" and await pg.locator('.pj-card:has-text("لوحة الكسارة") .pj-st.ok').count() == 1)
            await pg.screenshot(path=f"{OUT}/1-list.png")
            # hide
            await pg.click('.pj-card:has-text("scratch") [data-act=pjEdit]'); await pg.evaluate("document.getElementById('pjHide').checked = true"); await pg.click("[data-act=pjSave]"); await pg.wait_for_timeout(300)
            ok("hidden one goes away (toggle to show)", await pg.locator('.pj-card:has-text("scratch")').count() == 0 and await pg.locator("[data-act=pjShowHidden]").count() == 1)
            # search
            await pg.fill("#pjSearch", "كسار"); await pg.wait_for_timeout(200)
            ok("search filters", await pg.locator(".pj-card").count() == 1)
            await pg.fill("#pjSearch", ""); await pg.wait_for_timeout(200)
            # open inside
            await pg.click('.pj-card:has-text("لوحة الكسارة") [data-act=pjOpen]'); await pg.wait_for_timeout(800)
            ok("opens inside the app", await pg.locator("iframe.pj-frame").count() == 1)
            ok("frame points at the project's site + new-tab fallback shown", await pg.evaluate("document.querySelector('iframe.pj-frame').src") == "https://egiz3095.github.io/Crusher/" and await pg.locator('.pj-frame-note a[target=_blank]').count() == 1)
            await pg.screenshot(path=f"{OUT}/2-inside.png")
            await pg.click(".pj-float .grip"); await pg.wait_for_timeout(250)
            await pg.click(".pj-fmenu [data-act=pjBack]"); await pg.wait_for_timeout(200)
            # details: status, PRs, linked task & note
            await pg.click('.pj-card:has-text("لوحة الكسارة") [data-act=pjInfo]'); await pg.wait_for_timeout(600)
            txt = await pg.inner_text(".project-page")
            ok("details show deploy status and open PRs", "ناجح" in await pg.locator('.pj-kpi:has-text("آخر نشر")').inner_text() and "2" in await pg.locator('.pj-kpi:has-text("Pull requests") b').inner_text())
            await pg.screenshot(path=f"{OUT}/details.png", full_page=True)
            await pg.click("[data-act=pjNewTask]"); await pg.wait_for_timeout(300)
            await pg.fill("#editTitle", "مراجعة أرقام الكسارة"); await pg.click("#saveBtn"); await pg.wait_for_timeout(400)
            ok("new task from project page is linked", await pg.evaluate("window.EGO_API.db.tasks.find(t => t.title === 'مراجعة أرقام الكسارة').projectId") == 'gh-Crusher')
            await pg.evaluate("window.EGO_API.openEditor(window.EGO_API.db.tasks.find(t => t.title === 'مراجعة أرقام الكسارة'))"); await pg.wait_for_timeout(300)
            if await pg.locator("[data-act=taskDetails][aria-expanded=false]").count(): await pg.click("[data-act=taskDetails]")
            ok("task page shows the project picker", await pg.locator("select[data-f=project]").input_value() == 'gh-Crusher')
            await pg.click("[data-act=taskBack]"); await pg.wait_for_timeout(200)
            await pg.click("[data-act=tab][data-v=projects]"); await pg.click('.pj-card:has-text("لوحة الكسارة") [data-act=pjInfo]'); await pg.wait_for_timeout(400)
            await pg.evaluate("document.querySelector('[data-act=pjNoteLink]').scrollIntoView({block: 'center'})")
            await pg.click("[data-act=pjNoteLink]"); await pg.click("[data-act=pjNoteLinkPick]"); await pg.wait_for_timeout(300)
            ok("note linked and listed", await pg.evaluate("window.EGO_API.db.notes.find(n => n.id === 'n1').projectId") == 'gh-Crusher' and await pg.locator('.project-page .pj-note-row:has-text("ملاحظات الكسارة")').count() == 1)
            ok("task listed on project page", await pg.locator('.project-page .pj-task:has-text("مراجعة أرقام الكسارة")').count() == 1)
            await pg.screenshot(path=f"{OUT}/3-details.png", full_page=True)
            await pg.click("[data-act=pjBack]")
            # manual link
            await pg.click("[data-act=pjAdd]"); await pg.fill("#pjNewName", "CRITIQ"); await pg.fill("#pjNewUrl", "https://egiz3095.github.io/ICU/"); await pg.click("[data-act=pjAddSave]"); await pg.wait_for_timeout(300)
            ok("manual project added", await pg.locator('.pj-card:has-text("CRITIQ")').count() == 1 and await pg.evaluate("window.EGO_API.db.projects.some(p => p.manual && p.name === 'CRITIQ')"))
            # recent on home
            await pg.click("[data-act=tab][data-v=home]"); await pg.wait_for_timeout(300)
            ok("home shows recently opened", await pg.locator('.pj-recent .pj-chip:has-text("لوحة الكسارة")').count() == 1)
            await pg.screenshot(path=f"{OUT}/4-home.png")
            # cache: reload doesn't call GitHub again within the hour
            n0 = len([c for c in calls if '/repos?' in c]); await pg.reload(); await pg.wait_for_timeout(2200)
            ok("GitHub list cached (no new call on reload)", len([c for c in calls if '/repos?' in c]) == n0)
            ok("project settings become sync records", await pg.evaluate("window.EGOCore.Sync.records(window.EGO_API.db).has('pj:gh-Crusher')"))
            # 5.8.2: old ids with «:» are renamed so they can sync
            await pg.evaluate("(() => { const A = window.EGO_API; A.db.projects.push({ id: 'gh:EGO-FOCUS', pinned: true, updatedAt: new Date().toISOString() }); A.db.tasks[0].projectId = 'gh:EGO-FOCUS'; localStorage.setItem('egofocus.data.v1', JSON.stringify(A.db)); })()")
            await pg.reload(); await pg.wait_for_timeout(1500)
            ok("old project ids migrated (project + task)", await pg.evaluate("window.EGO_API.db.projects.some(p => p.id === 'gh-EGO-FOCUS') && !window.EGO_API.db.projects.some(p => /:/.test(p.id)) && window.EGO_API.db.tasks[0].projectId === 'gh-EGO-FOCUS'"))
            await ctx.close()
        ok("no JS errors", not errors)
        if errors: print(errors[:5])
        await b.close()
    print(f"{sum(res)} / {len(res)}"); sys.exit(0 if all(res) else 1)
asyncio.run(main())
