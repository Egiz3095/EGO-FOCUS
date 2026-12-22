# End-to-end tests for the Notes module (headless Chrome, iPhone size).
# Usage: python3 notes_e2e_test.py <web-dir> <screenshot-dir>
import asyncio, sys, http.server, threading, functools, os, json
from playwright.async_api import async_playwright
ROOT = sys.argv[1]; OUT = sys.argv[2]; os.makedirs(OUT, exist_ok=True)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 8766), functools.partial(Q, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
errors = []; results = []
def ok(name, cond):
    results.append((name, bool(cond))); print(("PASS " if cond else "FAIL ") + name)

SWIPE = """([sel, dx]) => { const el = document.querySelector(sel); const r = el.getBoundingClientRect();
  const x = r.left + r.width / 2, y = r.top + r.height / 2; const t = cx => new Touch({ identifier: 1, target: el, clientX: cx, clientY: y });
  el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [t(x)] }));
  for (let i = 1; i <= 8; i++) el.dispatchEvent(new TouchEvent('touchmove', { bubbles: true, touches: [t(x + dx * i / 8)] }));
  el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [] })); }"""
LONGPRESS = """async (sel) => { const el = document.querySelector(sel); const r = el.getBoundingClientRect();
  const t = new Touch({ identifier: 2, target: el, clientX: r.left + 40, clientY: r.top + 20 });
  el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [t] }));
  await new Promise(res => setTimeout(res, 650));
  el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [] })); }"""
DB = "JSON.parse(localStorage.getItem('egofocus.data.v1'))"

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        ctx = await b.new_context(viewport={"width": 393, "height": 852}, device_scale_factor=3, is_mobile=True, has_touch=True, locale="ar", timezone_id="Asia/Riyadh", permissions=["clipboard-read", "clipboard-write"])
        await ctx.add_init_script("window.__printed = 0; window.print = () => { window.__printed++; }; navigator.share = async (d) => { window.__shared = d; };")
        pg = await ctx.new_page()
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        pg.on("dialog", lambda d: asyncio.ensure_future(d.accept()))
        await pg.goto("http://127.0.0.1:8766/index.html"); await pg.wait_for_timeout(600)
        await pg.click("[data-act=onbSkip]")

        await pg.click("[data-act=tab][data-v=notes]"); await pg.wait_for_timeout(300)
        ok("notes tab with empty state", await pg.locator(".notes-view .empty").count() == 1)
        ok("four tabs (home, tasks, notes, settings)", await pg.locator(".tabbar button").count() == 4)
        await pg.screenshot(path=f"{OUT}/n0-empty.png")

        # 1) New note with title + body
        await pg.click(".add-page-btn"); await pg.wait_for_timeout(500)
        ok("note page opens", await pg.locator(".page #noteTitle").count() == 1)
        await pg.fill("#noteTitle", "أفكار المشروع")
        await pg.click("#noteBody"); await pg.keyboard.type("تطوير لوحة التقارير"); await pg.keyboard.press("Enter"); await pg.keyboard.type("مراجعة التصميم مع الفريق")
        ok("format toolbar shows while editing", await pg.is_visible("#fmtBar"))
        await pg.wait_for_timeout(700)
        await pg.click("[data-act=noteBack]"); await pg.wait_for_timeout(300)
        ok("row shows the title", await pg.locator(".note-row .nr-title", has_text="أفكار المشروع").count() == 1)
        ok("row shows a preview", await pg.locator(".note-row .nr-prev", has_text="تطوير لوحة التقارير").count() == 1)

        # 2) Auto title from first line, and empty notes are discarded
        await pg.click(".add-page-btn"); await pg.wait_for_timeout(450); await pg.click("#noteBody"); await pg.keyboard.type("رقم المكتب 0112345678")
        await pg.wait_for_timeout(600); await pg.click("[data-act=noteBack]"); await pg.wait_for_timeout(300)
        ok("auto title from first line", await pg.locator(".note-row .nr-title", has_text="رقم المكتب").count() == 1)
        await pg.click(".add-page-btn"); await pg.wait_for_timeout(450); await pg.click("[data-act=noteBack]"); await pg.wait_for_timeout(300)
        ok("empty note discarded", await pg.evaluate(f"{DB}.notes.length") == 2)

        # 3) Rich formatting + checklist that sorts done items to the bottom
        await pg.click(".note-row .nr-title >> text=أفكار المشروع"); await pg.wait_for_timeout(450)
        await pg.click("#noteBody"); await pg.keyboard.press("End"); await pg.keyboard.press("Enter")
        await pg.dispatch_event("#fmtBar [data-fmt=chk]", "pointerdown")
        await pg.keyboard.type("البند الأول"); await pg.keyboard.press("Enter"); await pg.keyboard.type("البند الثاني")
        await pg.wait_for_timeout(200)
        ok("checklist created", await pg.locator("#noteBody ul.chk > li").count() == 2)
        li = pg.locator("#noteBody ul.chk > li").first; box = await li.bounding_box()
        await pg.mouse.click(box["x"] + box["width"] - 12, box["y"] + 12); await pg.wait_for_timeout(200)
        last_done = await pg.evaluate("[...document.querySelectorAll('#noteBody ul.chk > li')].map(l => l.dataset.done || '0').join()")
        ok("checked item moves to the bottom (" + last_done + ")", last_done == "0,1")
        await pg.click("#noteBody h2, #noteBody p, #noteBody div >> nth=0")
        await pg.keyboard.press("Home"); await pg.keyboard.down("Shift"); await pg.keyboard.press("End"); await pg.keyboard.up("Shift")
        await pg.dispatch_event("#fmtBar [data-fmt=b]", "pointerdown"); await pg.wait_for_timeout(700)
        html = await pg.evaluate(f"{DB}.notes.find(n => n.title === 'أفكار المشروع').html")
        ok("formatting saved (bold + checklist)", "<b>" in html and 'class="chk"' in html and 'data-done="1"' in html)
        ok("word count footer", "كلمة" in await pg.inner_text("#noteFoot"))
        await pg.screenshot(path=f"{OUT}/n1-page.png")

        # 4) Version history (first edit burst creates a checkpoint) + restore
        await pg.click("[data-act=noteMenu]"); await pg.wait_for_timeout(250)
        await pg.click("[data-act=noteHistory]"); await pg.wait_for_timeout(250)
        ok("history has a version", await pg.locator("[data-act=versionRestore]").count() >= 1)
        await pg.click("[data-act=versionRestore] >> nth=0"); await pg.wait_for_timeout(300)
        html2 = await pg.evaluate(f"{DB}.notes.find(n => n.title === 'أفكار المشروع').html")
        ok("restored earlier version", 'class="chk"' not in html2)
        await pg.click("[data-act=noteMenu]"); await pg.click("[data-act=noteHistory]"); await pg.click("[data-act=versionRestore] >> nth=0"); await pg.wait_for_timeout(300)
        ok("restore is undoable via history", 'class="chk"' in await pg.evaluate(f"{DB}.notes.find(n => n.title === 'أفكار المشروع').html"))

        # 5) Convert a line to a linked task
        await pg.click("#noteBody ul.chk > li >> nth=0"); await pg.dispatch_event("#fmtBar [data-fmt=task]", "pointerdown"); await pg.wait_for_timeout(400)
        ok("task page prefilled from the line", (await pg.input_value("#editTitle")) == "البند الثاني")
        await pg.click("#saveBtn"); await pg.wait_for_timeout(400)
        ok("linked task shown in note", await pg.locator(".np-linked .np-task", has_text="البند الثاني").count() == 1)
        ok("task stores noteId", await pg.evaluate(f"!!{DB}.tasks.find(t => t.title === 'البند الثاني' && t.noteId)"))

        # 6) Menu: pin, folder, color, day link, share, print
        await pg.click("[data-act=noteMenu]"); await pg.click("[data-act=notePin]"); await pg.wait_for_timeout(200)
        await pg.select_option("[data-nset=folderId]", "work"); await pg.wait_for_timeout(150)
        await pg.click("[data-act=noteColor][data-v='#96650F']"); await pg.wait_for_timeout(150)
        today = await pg.evaluate("(() => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0'); })()")
        await pg.fill("[data-nset=date]", today); await pg.dispatch_event("[data-nset=date]", "change"); await pg.wait_for_timeout(200)
        await pg.screenshot(path=f"{OUT}/n2-menu.png")
        await pg.click("[data-act=noteShare] >> nth=-1"); await pg.wait_for_timeout(200)
        ok("share sends title + text", "أفكار المشروع" in (await pg.evaluate("window.__shared && window.__shared.text") or ""))
        await pg.click("[data-act=notePrint]"); await pg.wait_for_timeout(300)
        ok("PDF export prints the note", await pg.evaluate("window.__printed") == 1 and await pg.locator("#printArea h1", has_text="أفكار المشروع").count() == 1)
        await pg.evaluate("window.dispatchEvent(new Event('afterprint'))")
        await pg.click("[data-act=noteBack]"); await pg.wait_for_timeout(300)
        ok("pinned section", await pg.locator(".nsec", has_text="مثبتة").count() == 1)
        ok("folder chip count (new notes default to Work)", "2" in await pg.inner_text("[data-act=noteFolder][data-v=work]"))
        await pg.click("[data-act=noteFolder][data-v=work]"); await pg.wait_for_timeout(200)
        ok("folder filter", await pg.locator(".note-row").count() == 2)
        await pg.click("[data-act=noteFolder][data-v=personal]"); await pg.wait_for_timeout(200)
        ok("other folder empty", await pg.locator(".note-row").count() == 0)
        await pg.click("[data-act=noteFolder][data-v=all]"); await pg.wait_for_timeout(200)

        # 7) Search with highlight
        await pg.fill("#notesSearch", "المكتب"); await pg.wait_for_timeout(200)
        ok("search filters + highlights", await pg.locator(".note-row").count() == 1 and await pg.locator("mark.hit").count() >= 1)
        await pg.screenshot(path=f"{OUT}/n3-search.png")
        await pg.fill("#notesSearch", ""); await pg.wait_for_timeout(200)

        # 8) Calendar shows the linked note
        await pg.click("[data-act=tab][data-v=tasks]"); await pg.click("[data-act=goCalendar]"); await pg.wait_for_timeout(300)
        ok("calendar day shows note", await pg.locator(".note-row .nr-title", has_text="أفكار المشروع").count() == 1)
        await pg.click("[data-act=tab][data-v=notes]"); await pg.wait_for_timeout(300)

        # 9) Swipe left → trash with undo; trash restore
        nid = await pg.locator(".note-row", has_text="رقم المكتب").get_attribute("data-id")
        await pg.evaluate(SWIPE, [f'[data-swipe-note="{nid}"] .note-row', -140]); await pg.wait_for_timeout(500)
        ok("swipe left moves to trash", await pg.evaluate(f"{DB}.noteTrash.length") == 1)
        await pg.click(".undo button"); await pg.wait_for_timeout(300)
        ok("undo restores", await pg.locator(".note-row", has_text="رقم المكتب").count() == 1)
        await pg.evaluate(SWIPE, [f'[data-swipe-note="{nid}"] .note-row', -140]); await pg.wait_for_timeout(500)
        await pg.click("[data-act=notesMenu]"); await pg.click("[data-act=noteTrash]"); await pg.wait_for_timeout(300)
        ok("trash lists the note", await pg.locator("[data-act=trashRestore]").count() == 1)
        await pg.screenshot(path=f"{OUT}/n4-trash.png")
        await pg.click("[data-act=trashRestore]"); await pg.click(".sheet-bar [data-act=close]"); await pg.wait_for_timeout(300)
        ok("restored from trash", await pg.locator(".note-row", has_text="رقم المكتب").count() == 1)
        # swipe right = pin
        await pg.evaluate(SWIPE, [f'[data-swipe-note="{nid}"] .note-row', 140]); await pg.wait_for_timeout(500)
        ok("swipe right pins", await pg.evaluate(f"{DB}.notes.find(n => n.id === '{nid}').pinned") is True)

        # 10) Long-press preview
        await pg.evaluate(LONGPRESS, f'.note-row[data-id="{nid}"]'); await pg.wait_for_timeout(300)
        ok("long-press preview", await pg.locator(".peek .peek-card").count() == 1)
        await pg.screenshot(path=f"{OUT}/n5-peek.png")
        await pg.click(".peek [data-pk=open]"); await pg.wait_for_timeout(450)
        ok("preview opens the note", await pg.locator(".page #noteBody", has_text="0112345678").count() == 1)

        # 11) PIN lock (encrypted at rest)
        await pg.click("[data-act=noteMenu]"); await pg.click("[data-act=noteLockToggle]"); await pg.wait_for_timeout(200)
        await pg.fill("#pinInput", "2580"); await pg.click("[data-act=pinSubmit]"); await pg.wait_for_timeout(200)
        await pg.fill("#pinInput", "2580"); await pg.click("[data-act=pinSubmit]"); await pg.wait_for_timeout(1500)
        raw = await pg.evaluate("localStorage.getItem('egofocus.data.v1')")
        ok("locked note encrypted at rest", "0112345678" not in raw and '"locked":true' in raw)
        await pg.click("[data-act=noteBack]"); await pg.wait_for_timeout(300)
        ok("list hides locked content", await pg.locator(".note-row", has_text="ملاحظة مقفلة").count() == 1)
        await pg.reload(); await pg.wait_for_timeout(600); await pg.click("[data-act=tab][data-v=notes]"); await pg.wait_for_timeout(300)
        await pg.click(f'.note-row[data-id="{nid}"]'); await pg.wait_for_timeout(300)
        ok("PIN required after reload", await pg.locator("#pinInput").count() == 1)
        await pg.fill("#pinInput", "1111"); await pg.click("[data-act=pinSubmit]"); await pg.wait_for_timeout(1500)
        ok("wrong PIN rejected", "غير صحيح" in await pg.inner_text("#pinErr"))
        await pg.fill("#pinInput", "2580"); await pg.click("[data-act=pinSubmit]"); await pg.wait_for_timeout(1500)
        ok("correct PIN decrypts", await pg.locator(".page #noteBody", has_text="0112345678").count() == 1)
        await pg.click("#noteBody"); await pg.keyboard.press("End"); await pg.keyboard.type(" سري"); await pg.wait_for_timeout(900)
        raw = await pg.evaluate("localStorage.getItem('egofocus.data.v1')")
        ok("edits stay encrypted", "سري" not in raw)
        await pg.click("[data-act=noteMenu]"); await pg.click("[data-act=noteLockToggle]"); await pg.wait_for_timeout(500)
        ok("unlock restores plaintext", "0112345678 سري" in await pg.evaluate(f"{DB}.notes.find(n => n.id === '{nid}').html"))
        await pg.click("[data-act=noteBack]"); await pg.wait_for_timeout(300)

        # 12) Templates + folders
        await pg.click("[data-act=noteTemplates]"); await pg.click("[data-act=noteFromTpl][data-v=meeting]"); await pg.wait_for_timeout(500)
        ok("meeting template", await pg.locator("#noteBody h2", has_text="القرارات").count() == 1 and "اجتماع" in await pg.input_value("#noteTitle"))
        await pg.click("[data-act=noteBack]"); await pg.wait_for_timeout(300)
        await pg.click("[data-act=folders]"); await pg.fill("#folderName", "الأسرة"); await pg.click("[data-act=folderAdd]"); await pg.wait_for_timeout(200)
        await pg.click(".qa [data-act=close]"); await pg.wait_for_timeout(200)
        ok("new folder chip", await pg.locator(".fchip", has_text="الأسرة").count() == 1)
        await pg.screenshot(path=f"{OUT}/n6-list.png", full_page=True)

        # 13) Task editor links back to the note
        await pg.click("[data-act=tab][data-v=home]"); await pg.wait_for_timeout(300)
        await pg.click(".task .title >> text=البند الثاني"); await pg.wait_for_timeout(300)
        ok("task editor links to note", await pg.locator("[data-act=noteOpenFromTask]").count() == 1)
        await pg.click("[data-act=noteOpenFromTask]"); await pg.wait_for_timeout(450)
        ok("opens the note from the task", await pg.input_value("#noteTitle") == "أفكار المشروع")
        await pg.click("[data-act=noteBack]")

        # 14) Dark mode screenshots
        await pg.click("[data-act=tab][data-v=settings]"); await pg.click("[data-act=theme][data-v=dark]"); await pg.click("[data-act=tab][data-v=notes]"); await pg.wait_for_timeout(400)
        await pg.screenshot(path=f"{OUT}/n7-list-dark.png")
        await pg.click(".note-row .nr-title >> text=أفكار المشروع"); await pg.wait_for_timeout(450); await pg.click("#noteBody"); await pg.wait_for_timeout(200)
        await pg.screenshot(path=f"{OUT}/n8-page-dark.png")

        # 15) Clipboard: paste strips foreign colours, copy gives clean text, copy button
        await pg.evaluate("""() => { const b = document.getElementById('noteBody'); b.focus(); const s = getSelection(); s.selectAllChildren(b); s.collapseToEnd();
          const dt = new DataTransfer(); dt.setData('text/html', '<meta charset=utf-8><span style="color:rgb(0,0,0);background:white">نص ملصوق</span>'); dt.setData('text/plain', 'نص ملصوق');
          b.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); }""")
        await pg.wait_for_timeout(300)
        body_html = await pg.inner_html("#noteBody")
        ok("paste inserts text without inline colours", "نص ملصوق" in body_html and "style=" not in body_html)
        copied = await pg.evaluate("""() => { const b = document.getElementById('noteBody'); const s = getSelection(); s.selectAllChildren(b);
          const dt = new DataTransfer(); b.dispatchEvent(new ClipboardEvent('copy', { clipboardData: dt, bubbles: true, cancelable: true }));
          return { text: dt.getData('text/plain'), html: dt.getData('text/html') }; }""")
        ok("copy from dark mode gives clean text (no colours)", "مراجعة التصميم" in copied["text"] and "style" not in copied["html"] and "color" not in copied["html"])
        await pg.click("[data-act=noteMenu]"); await pg.click("[data-act=noteCopy]"); await pg.wait_for_timeout(300)
        clip = await pg.evaluate("navigator.clipboard.readText()")
        ok("copy button puts title + text on clipboard", clip.startswith("أفكار المشروع") and "تطوير لوحة التقارير" in clip)

        ok("sanitizer strips scripts/attrs", await pg.evaluate("__egoNotes.sanitize('<p onclick=x>hi<script>alert(1)</script><img src=x onerror=y><b style=\"c\">b</b></p>')") == "<p>hi<b>b</b></p>")
        ok("no JS errors " + str(errors[:3]), not errors)
        await b.close()
asyncio.run(main()); srv.shutdown()
print(sum(r for _, r in results), "/", len(results))
sys.exit(0 if all(r for _, r in results) else 1)
