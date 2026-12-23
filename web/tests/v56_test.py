# 5.6: plan your day, deleted tasks, templates in the task page / by voice,
# natural search, one-time tips, text size, notification buttons queue.
# Run: python3 tests/v56_test.py <web-root> <out-dir>
import asyncio, sys, http.server, threading, functools, os
from playwright.async_api import async_playwright
ROOT = sys.argv[1]; OUT = sys.argv[2]; os.makedirs(OUT, exist_ok=True)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 8774), functools.partial(Q, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = "http://127.0.0.1:8774/index.html"
res = []; errors = []
def ok(name, cond):
    res.append(bool(cond)); print(("PASS " if cond else "FAIL ") + name)

PRESS = """([sel, ms]) => new Promise(done => { const el = document.querySelector(sel); const r = el.getBoundingClientRect();
  const t = new Touch({ identifier: 7, target: el, clientX: r.left + r.width / 3, clientY: r.top + r.height / 2 });
  el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [t] }));
  setTimeout(() => { el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [] })); setTimeout(done, 80); }, ms); })"""
SEED = """() => { const A = window.EGO_API; const at = (dd, h) => { const d = new Date(); d.setDate(d.getDate() + dd); d.setHours(h, 0, 0, 0); return d.toISOString(); };
  const mk = (id, title, due, extra) => Object.assign({ id, title, details: '', notes: '', due, priority: 'normal', category: 'work', recurrence: 'none', offsets: [], subtasks: [], completed: false, completedAt: null, createdAt: at(-5, 9), updatedAt: at(-5, 9) }, extra || {});
  const db = A.db;
  db.tasks = [mk('old1', 'متابعة عرض السعر', at(-1, 10)), mk('old2', 'دفع الإيجار', at(-2, 16), { category: 'finance' }), mk('old3', 'تقرير الأسبوع', at(-3, 11)),
    mk('t1', 'جرد مصنع بلجرشي', at(0, 15)), mk('t2', 'زيارة بلجرشي', at(3, 10)),
    mk('d1', 'إرسال الفاتورة', at(-1, 9), { completed: true, completedAt: at(-1, 12) })];
  db.settings.lastPlan = ''; A.save(); }"""
INIT = "localStorage.getItem('egofocus.data.v1') || localStorage.setItem('egofocus.data.v1', JSON.stringify({tasks:[],events:[],settings:{onboarded:true}}))"

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        ctx = await b.new_context(viewport={"width": 393, "height": 852}, device_scale_factor=2, is_mobile=True, has_touch=True, locale="ar", timezone_id="Asia/Riyadh", reduced_motion="reduce")
        await ctx.add_init_script(INIT)
        pg = await ctx.new_page()
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.on("console", lambda m: errors.append(m.text) if m.type == "error" and "navigator.vibrate" not in m.text else None)
        pg.on("dialog", lambda dlg: asyncio.ensure_future(dlg.accept()))
        await pg.clock.set_fixed_time("2026-12-23T09:00:00+03:00")
        await pg.goto(URL); await pg.wait_for_timeout(500)
        await pg.evaluate(SEED); await pg.reload(); await pg.wait_for_timeout(1000)

        # 1) Plan your day
        ok("plan sheet opens with yesterday's leftovers", await pg.locator(".sheet .plan-row").count() == 3)
        await pg.screenshot(path=f"{OUT}/1-plan.png")
        await pg.click('.plan-row:has-text("تقرير الأسبوع") [data-v=today]'); await pg.wait_for_timeout(250)
        d = await pg.evaluate("(() => { const d = new Date(window.EGO_API.S.get('old3').due); return [d.getDate(), d.getHours()]; })()")
        ok("«النهارده» keeps its time today", d == [23, 11])
        await pg.click('.plan-row:has-text("دفع الإيجار") [data-v=done]'); await pg.wait_for_timeout(250)
        ok("«تم» completes", await pg.evaluate("window.EGO_API.S.get('old2').completed"))
        await pg.click(".plan-all [data-v=tomorrow]"); await pg.wait_for_timeout(250)
        d = await pg.evaluate("(() => { const d = new Date(window.EGO_API.S.get('old1').due); return [d.getDate(), d.getHours()]; })()")
        ok("«الكل لبكرة» moves the rest, sheet closes", d == [24, 10] and await pg.locator(".sheet").count() == 0)
        await pg.reload(); await pg.wait_for_timeout(1000)
        ok("shown once a day", await pg.locator(".sheet .plan-row").count() == 0)

        # 2) Tips
        ok("home shows the long-press tip once", await pg.locator(".tip", has_text="اضغط مطوّلاً").count() == 1)
        await pg.screenshot(path=f"{OUT}/2-tip.png")
        await pg.click(".tip [data-act=tipOk]"); await pg.wait_for_timeout(200)
        ok("«فهمت» hides it for good", await pg.locator(".tip").count() == 0 and "lp" in await pg.evaluate("window.EGO_API.db.settings.tipsSeen"))

        # 3) Natural search
        await pg.click("[data-act=homeSearchToggle]"); await pg.wait_for_timeout(200)
        ok("search tip shows", await pg.locator(".tip", has_text="ابحث زي ما بتتكلم").count() == 1)
        await pg.fill("#homeSearch", "بلجرشي الأسبوع ده"); await pg.wait_for_timeout(250)
        ok("«بلجرشي الأسبوع ده» understood", await pg.locator(".understood .chip", has_text="الأسبوع ده").count() == 1
           and await pg.locator(".search-results .task", has_text="جرد مصنع بلجرشي").count() == 1 and await pg.locator(".search-results .task", has_text="زيارة بلجرشي").count() == 1)
        await pg.fill("#homeSearch", "اللي خلصته امبارح"); await pg.wait_for_timeout(250)
        ok("«اللي خلصته امبارح» → yesterday's done task", await pg.locator(".search-results .task").count() == 1 and await pg.locator(".search-results .task", has_text="إرسال الفاتورة").count() == 1)
        await pg.screenshot(path=f"{OUT}/3-search.png")
        await pg.fill("#homeSearch", "الإيجار"); await pg.wait_for_timeout(250)
        ok("plain words still search as before", await pg.locator(".understood").count() == 0 and await pg.locator(".search-results .task", has_text="دفع الإيجار").count() == 1)
        await pg.click("[data-act=homeSearchToggle]"); await pg.wait_for_timeout(200)

        # 4) Templates: save from long-press, use from chips and by voice
        await pg.evaluate("window.EGO_API.S.get('t1').subtasks = [{id:'s1',title:'عد الأسطوانات',done:false},{id:'s2',title:'مطابقة الفواتير',done:false}]; window.EGO_API.save(); window.EGO_API.render()")
        await pg.click("[data-act=tab][data-v=tasks]"); await pg.wait_for_timeout(250)
        await pg.evaluate(PRESS, ['.task[data-id="t1"]', 650]); await pg.wait_for_timeout(250)
        await pg.click(".sheet [data-act=actDo][data-a=tpl]"); await pg.wait_for_timeout(250)
        ok("«حفظ كقالب» from long-press", await pg.evaluate("window.EGO_API.db.templates.length") == 1)
        await pg.click(".main-fab"); await pg.wait_for_timeout(250)
        ok("new task page lists templates", await pg.locator(".tpl-chips .chip", has_text="جرد مصنع بلجرشي").count() == 1)
        ok("voice tip on the task page", await pg.locator(".tip", has_text="من القالب").count() == 1)
        await pg.screenshot(path=f"{OUT}/4-tpl-chips.png")
        await pg.click(".tpl-chips .chip"); await pg.wait_for_timeout(200)
        ok("chip fills the title and shows the template", await pg.input_value("#editTitle") == "جرد مصنع بلجرشي" and await pg.locator(".tpl-line", has_text="2 خطوات").count() == 1)
        await pg.click("#saveBtn"); await pg.wait_for_timeout(300)
        n = await pg.evaluate("window.EGO_API.db.tasks.filter(t => t.title === 'جرد مصنع بلجرشي' && t.id !== 't1').map(t => t.subtasks.map(s => s.title).join('|'))")
        ok("saved with the template's steps", n == ["عد الأسطوانات|مطابقة الفواتير"])
        await pg.click(".main-fab"); await pg.wait_for_timeout(200)
        await pg.fill("#editTitle", "جرد مستودع الدمام بكرة الساعة 10 من القالب"); await pg.wait_for_timeout(250)
        ok("spoken «… من القالب» uses it", await pg.locator(".tpl-line").count() == 1)
        await pg.screenshot(path=f"{OUT}/5-tpl-voice.png")
        await pg.click("#saveBtn"); await pg.wait_for_timeout(300)
        t = await pg.evaluate("(() => { const t = window.EGO_API.db.tasks.find(x => x.title.includes('الدمام')); const d = new Date(t.due); return [t.title, d.getDate(), d.getHours(), t.subtasks.length]; })()")
        ok("…title from the words, date from the words, steps from the template", t == ["جرد مستودع الدمام", 24, 10, 2])

        # 5) Deleted tasks
        await pg.evaluate(PRESS, ['.task[data-id="t2"]', 650]); await pg.wait_for_timeout(250)
        await pg.click(".sheet [data-act=actDo][data-a=delete]"); await pg.wait_for_timeout(300)
        ok("delete moves to trash", await pg.evaluate("window.EGO_API.db.taskTrash.length") == 1 and not await pg.evaluate("!!window.EGO_API.S.get('t2')"))
        await pg.wait_for_timeout(200)
        await pg.click("[data-act=tab][data-v=settings]"); await pg.click("[data-act=taskTrash]"); await pg.wait_for_timeout(250)
        ok("settings lists it with days left", await pg.locator(".sheet .trash-row", has_text="باقي 30 يوم").count() == 1)
        await pg.screenshot(path=f"{OUT}/6-trash.png")
        await pg.click("[data-act=taskTrashRestore]"); await pg.wait_for_timeout(250)
        ok("restore brings it back", await pg.evaluate("!!window.EGO_API.S.get('t2') && window.EGO_API.db.taskTrash.length === 0"))
        await pg.click(".sheet-bar [data-act=close]"); await pg.wait_for_timeout(200)
        await pg.evaluate("(() => { const A = window.EGO_API; A.db.taskTrash = [{ id: 'z', deletedAt: new Date(Date.now() - 31 * 86400000).toISOString(), task: { id: 'z', title: 'قديمة', due: new Date().toISOString(), subtasks: [] }, events: [] }]; A.save(); })()")
        await pg.reload(); await pg.wait_for_timeout(700)
        ok("older than 30 days is gone", await pg.evaluate("window.EGO_API.db.taskTrash.length") == 0)

        # 6) Text size
        await pg.click("[data-act=tab][data-v=settings]"); await pg.click("[data-act=textSize][data-v=xl]"); await pg.wait_for_timeout(200)
        ok("text size sets the page scale", await pg.evaluate("document.documentElement.dataset.text") == "xl")
        await pg.click("[data-act=tab][data-v=home]"); await pg.wait_for_timeout(250)
        await pg.screenshot(path=f"{OUT}/7-text-xl.png")
        w = await pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1")
        ok("no sideways scrolling at the biggest size", w)
        await pg.evaluate("window.EGO_API.db.settings.textSize = 'm'; window.EGO_API.save()")

        # 7) Notification buttons pressed while closed → applied on open
        await pg.evaluate("""() => new Promise(res => { const r = indexedDB.open('egofocus-queue', 1);
          r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('acts', { autoIncrement: true }); };
          r.onsuccess = () => { const tx = r.result.transaction('acts', 'readwrite'); const st = tx.objectStore('acts');
            st.add({ id: 't1', action: 'hour', at: Date.now() }); st.add({ id: 't2', action: 'done', at: Date.now() }); tx.oncomplete = res; }; })""")
        await pg.reload(); await pg.wait_for_timeout(900)
        d = await pg.evaluate("(() => { const d = new Date(window.EGO_API.S.get('t1').due); return [d.getHours(), d.getMinutes(), window.EGO_API.S.get('t2').completed]; })()")
        ok("queued «أجّل ساعة» and «تم» applied on open", d == [10, 0, True])
        ok("queue emptied (not applied twice)", await pg.evaluate("""() => new Promise(res => { const r = indexedDB.open('egofocus-queue', 1); r.onsuccess = () => { const g = r.result.transaction('acts').objectStore('acts').count(); g.onsuccess = () => res(g.result); }; })""") == 0)
        await pg.goto(URL + "?task=t2"); await pg.wait_for_timeout(700)
        ok("?task= opens that task", await pg.locator(".task-page #editTitle").count() == 1 and await pg.input_value("#editTitle") == "زيارة بلجرشي")
        ok("no JS errors", not errors)
        if errors: print(errors[:5])
        await b.close()
    print(f"{sum(res)} / {len(res)}")
    sys.exit(0 if all(res) else 1)
asyncio.run(main())
