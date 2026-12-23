# 5.5 ease of use: bottom add button, next-up card, long-press actions,
# postpone choices, voice commands on existing tasks, voice start.
# Run: python3 tests/usability_test.py <web-root> <out-dir>
import asyncio, sys, http.server, threading, functools, os, json
from playwright.async_api import async_playwright
ROOT = sys.argv[1]; OUT = sys.argv[2]; os.makedirs(OUT, exist_ok=True)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 8771), functools.partial(Q, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = "http://127.0.0.1:8771/index.html"
res = []; errors = []
def ok(name, cond):
    res.append(bool(cond)); print(("PASS " if cond else "FAIL ") + name)

PRESS = """([sel, ms, move]) => new Promise(done => { const el = document.querySelector(sel); const r = el.getBoundingClientRect();
  const x = r.left + r.width / 3, y = r.top + r.height / 2;
  const t = (cx, cy) => new Touch({ identifier: 7, target: el, clientX: cx, clientY: cy });
  el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [t(x, y)] }));
  if (move) setTimeout(() => el.dispatchEvent(new TouchEvent('touchmove', { bubbles: true, touches: [t(x, y + 30)] })), 100);
  setTimeout(() => { el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [] })); setTimeout(done, 80); }, ms); })"""

SEED = """() => { const A = window.EGO_API, n = new Date(); const at = (h, m = 0, dd = 0) => { const d = new Date(n); d.setDate(d.getDate() + dd); d.setHours(h, m, 0, 0); return d; };
  const ids = {};
  [['اجتماع العملاء', at(23, 0)], ['جرد المخزن', at(23, 30)], ['دفع فاتورة الكهرباء', at(10, 0, 1)], ['اجتماع الإدارة', at(11, 0, 2)]]
    .forEach(([title, due]) => { const t = A.S.add({ title, due, priority: 'normal', category: 'work', recurrence: 'none', offsets: [], subtasks: [] }); ids[title] = t.id; });
  A.db.settings.autoAddDelay = 5; A.save(); A.render(); return ids; }"""

async def fresh(ctx):
    pg = await ctx.new_page()
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    pg.on("dialog", lambda dlg: asyncio.ensure_future(dlg.accept()))
    return pg

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        ctx = await b.new_context(viewport={"width": 393, "height": 852}, device_scale_factor=2, reduced_motion="reduce", is_mobile=True, has_touch=True, locale="ar", timezone_id="Asia/Riyadh")
        await ctx.add_init_script("localStorage.getItem('egofocus.data.v1') || localStorage.setItem('egofocus.data.v1', JSON.stringify({tasks:[],events:[],settings:{onboarded:true}}))")
        pg = await fresh(ctx)
        await pg.clock.set_fixed_time("2026-12-23T09:00:00+03:00")
        await pg.goto(URL); await pg.wait_for_timeout(600)

        # Bottom add button
        ok("phone: bottom + button, no top add button", await pg.locator(".main-fab").count() == 1 and await pg.locator(".add-page-btn:visible").count() == 0)
        ok("empty home: no next-up card, no top-3 hint", await pg.locator(".next-card").count() == 0 and await pg.locator(".top3-hint").count() == 0)
        ids = await pg.evaluate(SEED); await pg.wait_for_timeout(200)
        ok("next-up card shows the next task", await pg.locator(".next-card .next-title", has_text="اجتماع العملاء").count() == 1)
        ok("top-3 hint hidden with only 2 tasks today", await pg.locator(".top3-hint").count() == 0)
        await pg.screenshot(path=f"{OUT}/1-home-next.png")
        fab = await pg.locator(".main-fab").bounding_box(); tb = await pg.locator(".tabbar").bounding_box()
        ok("button sits above the tab bar", fab["y"] + fab["height"] <= tb["y"])

        # Next-up: done + undo, postpone
        await pg.click(".next-card [data-act=nextDone]"); await pg.wait_for_timeout(300)
        ok("«تم» completes it", await pg.evaluate(f"window.EGO_API.S.get('{ids['اجتماع العملاء']}').completed") and await pg.locator(".next-card .next-title", has_text="جرد المخزن").count() == 1)
        await pg.click(".undo button"); await pg.wait_for_timeout(300)
        ok("undo brings it back", await pg.locator(".next-card .next-title", has_text="اجتماع العملاء").count() == 1)
        await pg.click(".next-card [data-act=nextLater]"); await pg.wait_for_timeout(300)
        labels = await pg.locator(".sheet .pp-opt b").all_inner_texts()
        ok("«أجّل» opens postpone choices (no «الليلة» for a task already at night)", [l.strip() for l in labels][:3] == ["بعد ساعة", "بكرة", "الأسبوع الجاي"] and any("اختيار يوم" in l for l in labels))
        await pg.screenshot(path=f"{OUT}/2-postpone.png")
        await pg.click(".sheet [data-act=ppPick][data-o=nextweek]"); await pg.wait_for_timeout(300)
        d = await pg.evaluate(f"(() => {{ const t = window.EGO_API.S.get('{ids['اجتماع العملاء']}'); const d = new Date(t.due); return [d.getDay(), d.getHours(), t.postponeCount]; }})()")
        ok("«الأسبوع الجاي» → Sunday, same time, counted", d == [0, 23, 1])
        await pg.click(".undo button"); await pg.wait_for_timeout(200)

        # Long-press
        await pg.click("[data-act=tab][data-v=tasks]"); await pg.wait_for_timeout(250)
        sel = f'.task[data-id="{ids["جرد المخزن"]}"]'
        await pg.evaluate(PRESS, [sel, 650, False]); await pg.wait_for_timeout(250)
        ok("long-press opens the actions sheet", await pg.locator(".sheet .act-big").count() >= 4 and await pg.locator(".sheet .acts-title", has_text="جرد المخزن").count() == 1)
        await pg.screenshot(path=f"{OUT}/3-longpress.png")
        ok("task page did not open underneath", await pg.locator(".task-page").count() == 0)
        await pg.click(".sheet [data-act=ppPick][data-o=hour]"); await pg.wait_for_timeout(250)
        h = await pg.evaluate(f"new Date(window.EGO_API.S.get('{ids['جرد المخزن']}').due).getHours()")
        ok("«بعد ساعة» moves it an hour (wraps past midnight)", h == 0)
        await pg.click(".undo button"); await pg.wait_for_timeout(200)
        await pg.evaluate(PRESS, [sel, 650, True]); await pg.wait_for_timeout(250)
        ok("moving the finger cancels long-press", await pg.locator(".sheet").count() == 0)
        await pg.tap(sel + " .title"); await pg.wait_for_timeout(300)
        ok("a short tap still opens the task", await pg.locator(".task-page").count() == 1)
        await pg.click("[data-act=taskBack]"); await pg.wait_for_timeout(200)
        await pg.evaluate(PRESS, [sel, 650, False]); await pg.wait_for_timeout(250)
        await pg.click(".sheet [data-act=actDo][data-a=toggle]"); await pg.wait_for_timeout(300)
        ok("sheet «تم» completes", await pg.evaluate(f"window.EGO_API.S.get('{ids['جرد المخزن']}').completed"))
        await pg.click(".undo button"); await pg.wait_for_timeout(200)

        # Voice commands (typed the same way dictation fills the field)
        await pg.click(".main-fab"); await pg.wait_for_timeout(250)
        await pg.fill("#editTitle", "أجّل اجتماع العملاء لبكرة"); await pg.wait_for_timeout(200)
        ok("command preview shown", await pg.locator(".qhint.cmd", has_text="اجتماع العملاء").count() == 1)
        ok("button reads «نفّذ»", (await pg.locator("#saveBtn").inner_text()).strip() == "نفّذ")
        await pg.screenshot(path=f"{OUT}/4-command.png")
        await pg.wait_for_timeout(6500)
        ok("command never runs by itself", await pg.locator(".task-page").count() == 1 and await pg.locator("#autoAddChip .auto-chip").count() == 0)
        await pg.click("#saveBtn"); await pg.wait_for_timeout(300)
        d = await pg.evaluate(f"(() => {{ const d = new Date(window.EGO_API.S.get('{ids['اجتماع العملاء']}').due); return [d.getDate(), d.getHours()]; }})()")
        ok("«نفّذ» moves it to tomorrow, same time", d == [24, 23])
        ok("no new task created", await pg.evaluate("window.EGO_API.db.tasks.length") == 4)
        ok("undo offered", await pg.locator(".undo").count() == 1)
        await pg.click(".undo button"); await pg.wait_for_timeout(200)

        await pg.click(".main-fab"); await pg.fill("#editTitle", "خلصت الاجتماع"); await pg.wait_for_timeout(200)
        ok("ambiguous: offers the matching tasks", await pg.locator(".cmd-pick .chip").count() == 2)
        await pg.click(".cmd-pick .chip >> text=اجتماع الإدارة"); await pg.wait_for_timeout(150)
        await pg.click("#saveBtn"); await pg.wait_for_timeout(300)
        ok("picked one completed, other untouched", await pg.evaluate(f"window.EGO_API.S.get('{ids['اجتماع الإدارة']}').completed && !window.EGO_API.S.get('{ids['اجتماع العملاء']}').completed"))
        await pg.click(".undo button"); await pg.wait_for_timeout(200)

        await pg.click(".main-fab"); await pg.fill("#editTitle", "امسح مهمة الكهرباء"); await pg.wait_for_timeout(200)
        await pg.click("[data-act=cmdAsNew]"); await pg.wait_for_timeout(150)
        ok("«ضيفها مهمة جديدة» switches back to add", (await pg.locator("#saveBtn").inner_text()).strip() == "إضافة" and await pg.locator(".qhint.cmd").count() == 0)
        await pg.click("#saveBtn"); await pg.wait_for_timeout(300)
        ok("…and adds it, nothing deleted", await pg.evaluate("window.EGO_API.db.tasks.length") == 5 and await pg.evaluate(f"!!window.EGO_API.S.get('{ids['دفع فاتورة الكهرباء']}')"))

        await pg.click(".main-fab"); await pg.fill("#editTitle", "امسح مهمة الكهرباء"); await pg.wait_for_timeout(150)
        await pg.click(".cmd-pick .chip >> text=دفع فاتورة الكهرباء"); await pg.wait_for_timeout(100)
        await pg.press("#editTitle", "Enter"); await pg.wait_for_timeout(300)
        ok("delete command removes it (Enter = نفّذ)", not await pg.evaluate(f"!!window.EGO_API.S.get('{ids['دفع فاتورة الكهرباء']}')"))
        await pg.click(".undo button"); await pg.wait_for_timeout(200)
        ok("undo restores deleted task", await pg.evaluate(f"!!window.EGO_API.S.get('{ids['دفع فاتورة الكهرباء']}')"))

        await pg.click(".main-fab"); await pg.fill("#editTitle", "اجتماع العملاء بكرة 10 الصبح"); await pg.wait_for_timeout(150)
        ok("ordinary title is still a new task", await pg.locator(".qhint.cmd").count() == 0 and (await pg.locator("#saveBtn").inner_text()).strip() == "إضافة")
        await pg.click("[data-act=taskBack]"); await pg.wait_for_timeout(200)

        # Notes / settings buttons
        await pg.click("[data-act=tab][data-v=notes]"); await pg.wait_for_timeout(200)
        ok("notes: + makes a note", await pg.locator(".main-fab[data-act=noteNew]").count() == 1)
        await pg.click("[data-act=tab][data-v=settings]"); await pg.wait_for_timeout(200)
        ok("settings: no + button", await pg.locator(".main-fab").count() == 0)

        # Voice start: deep link + start-screen setting
        await pg.goto(URL + "?action=voice-task"); await pg.wait_for_timeout(600)
        ok("?action=voice-task opens the task page with a big mic", await pg.locator(".task-page .voice-start").count() == 1)
        await pg.screenshot(path=f"{OUT}/5-voice-start.png")
        await pg.goto(URL); await pg.wait_for_timeout(500)
        ok("normal start opens home", await pg.locator(".task-page").count() == 0)
        await pg.click("[data-act=tab][data-v=settings]"); await pg.select_option("select[data-set=startScreen]", "voice"); await pg.wait_for_timeout(200)
        await pg.reload(); await pg.wait_for_timeout(600)
        ok("start-screen setting opens voice task", await pg.locator(".task-page .voice-start").count() == 1)
        await pg.evaluate("window.EGO_API.db.settings.startScreen = 'home'; window.EGO_API.save()")
        man = json.load(open(os.path.join(ROOT, "manifest.webmanifest")))
        ok("manifest has the voice shortcut first", man["shortcuts"][0]["url"] == "./?action=voice-task")
        await pg.close()

        # Desktop right-click uses the same postpone list
        dctx = await b.new_context(viewport={"width": 1366, "height": 860}, locale="ar", timezone_id="Asia/Riyadh")
        await dctx.add_init_script("localStorage.getItem('egofocus.data.v1') || localStorage.setItem('egofocus.data.v1', JSON.stringify({tasks:[],events:[],settings:{onboarded:true}}))")
        dp = await fresh(dctx)
        await dp.clock.set_fixed_time("2026-12-23T09:00:00+03:00")
        await dp.goto(URL); await dp.wait_for_timeout(600)
        ids = await dp.evaluate(SEED); await dp.wait_for_timeout(200)
        ok("desktop: no floating +, next-up card on dashboard", await dp.locator(".main-fab").count() == 0 and await dp.locator(".dash .next-card").count() == 1)
        await dp.click("[data-act=tab][data-v=tasks]"); await dp.wait_for_timeout(250)
        await dp.click(f'.task[data-id="{ids["جرد المخزن"]}"] .title', button="right"); await dp.wait_for_timeout(200)
        ok("right-click shows postpone choices", await dp.locator(".ctx .ctx-pp button").count() >= 4)
        await dp.screenshot(path=f"{OUT}/6-desk-ctx.png")
        await dp.click(".ctx [data-ctx=pp][data-o=tomorrow]"); await dp.wait_for_timeout(250)
        d = await dp.evaluate(f"new Date(window.EGO_API.S.get('{ids['جرد المخزن']}').due).getDate()")
        ok("…«بكرة» works", d == 24)
        ok("no JS errors", not errors)
        if errors: print(errors[:5])
        await b.close()
    print(f"{sum(res)} / {len(res)}")
    sys.exit(0 if all(res) else 1)
asyncio.run(main())
