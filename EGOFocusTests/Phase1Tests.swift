import XCTest
import SwiftData
@testable import EGOFocus

@MainActor
final class Phase1Tests: XCTestCase {
    var store: TaskStore!

    override func setUp() async throws {
        let container = try Persistence.makeInMemoryContainer()
        store = TaskStore(container: container, syncsNotifications: false)
        store.clock = { TestClock.now }
        UserDefaults.standard.removeObject(forKey: SettingsKey.seededNoteFolders)
    }

    // MARK: Notes

    func testNoteLifecycleFolderPinTrashRestore() throws {
        store.ensureDefaultNoteFolders()
        XCTAssertEqual(store.noteFolders.count, 3)
        store.ensureDefaultNoteFolders()
        XCTAssertEqual(store.noteFolders.count, 3, "Defaults are seeded once")

        let folder = try XCTUnwrap(store.noteFolders.first)
        let note = store.createNote(template: .idea, folder: folder)
        XCTAssertEqual(note.title, "فكرة جديدة")
        XCTAssertEqual(note.folder?.id, folder.id)
        XCTAssertEqual(store.activeNotes.count, 1)

        store.updateNote(note, title: "فكرة معدلة", body: "سطر أول\nسطر ثانٍ")
        XCTAssertEqual(store.activeNotes.first?.displayTitle, "فكرة معدلة")
        XCTAssertEqual(store.activeNotes.first?.preview, "سطر أول سطر ثانٍ")

        store.togglePin(note)
        XCTAssertTrue(note.isPinned)

        store.moveNote(note, to: nil)
        XCTAssertNil(note.folder)

        store.trashNote(note)
        XCTAssertTrue(store.activeNotes.isEmpty)
        XCTAssertEqual(store.trashedNotes.count, 1)
        XCTAssertFalse(note.isPinned, "Trashing unpins")

        store.restoreNote(note)
        XCTAssertEqual(store.activeNotes.count, 1)

        store.trashNote(note)
        store.deleteNotePermanently(note)
        XCTAssertTrue(store.notes.isEmpty)
    }

    func testDeleteFolderKeepsNotes() throws {
        let folder = try XCTUnwrap(store.createNoteFolder(name: "مشروع"))
        let note = store.createNote(folder: folder)
        store.deleteNoteFolder(folder)
        XCTAssertTrue(store.noteFolders.isEmpty)
        XCTAssertEqual(store.activeNotes.count, 1)
        XCTAssertNil(note.folder)
    }

    func testConvertNoteToTaskLinksBack() throws {
        let note = store.createNote()
        store.updateNote(note, title: "مراجعة العقد", body: "البنود المهمة")
        let task = try XCTUnwrap(store.convertNoteToTask(note))
        XCTAssertEqual(task.title, "مراجعة العقد")
        XCTAssertEqual(task.linkedNoteID, note.id)
        XCTAssertEqual(store.tasks.count, 1)
    }

    // MARK: Undo delete

    func testUndoDeleteRestoresTaskAndHistory() throws {
        var draft = TaskDraft(dueDate: TestClock.date(2026, 11, 21, 12), reminderOffsets: [0])
        draft.title = "مهمة للتراجع"
        let task = try XCTUnwrap(store.add(draft))
        store.toggleCompletion(task)
        XCTAssertEqual(store.events.count, 1)

        store.delete(task)
        XCTAssertTrue(store.tasks.isEmpty)
        XCTAssertTrue(store.events.isEmpty)
        XCTAssertNotNil(store.pendingUndo)

        let restored = try XCTUnwrap(store.undoDelete())
        XCTAssertEqual(restored.id, task.id)
        XCTAssertTrue(restored.isCompleted)
        XCTAssertEqual(store.events.count, 1)
        XCTAssertNil(store.pendingUndo)
    }

    // MARK: HTML conversion

    func testHTMLToPlainText() {
        let html = "<h2>عنوان</h2><p>أول &amp; ثانٍ</p><ul class=\"chk\"><li>بند</li><li>آخر&nbsp;بند</li></ul><script>alert(1)</script>"
        XCTAssertEqual(HTMLText.plainText(fromHTML: html),
                       "عنوان\nأول & ثانٍ\n• بند\n• آخر بند")
        XCTAssertEqual(HTMLText.plainText(fromHTML: "<p>&#1575;&#x644;سلام</p>"), "السلام")
    }

    // MARK: Backup

    func testBackupRoundTripPreservesTasksNotesAndLink() throws {
        store.ensureDefaultNoteFolders()
        let folder = try XCTUnwrap(store.noteFolders.first)
        let note = store.createNote(folder: folder)
        store.updateNote(note, title: "ملاحظة", body: "محتوى")
        store.togglePin(note)
        let task = try XCTUnwrap(store.convertNoteToTask(note))

        let data = try store.exportBackupData()
        let json = try XCTUnwrap(String(data: data, encoding: .utf8))
        XCTAssertFalse(json.contains("notesPin"), "PIN data is never exported")

        let container = try Persistence.makeInMemoryContainer()
        let other = TaskStore(container: container, syncsNotifications: false)
        other.clock = { TestClock.now }
        let summary = try other.importBackup(data)
        XCTAssertEqual(summary.tasks, 1)
        XCTAssertEqual(summary.notes, 1)
        XCTAssertEqual(summary.folders, 3)
        XCTAssertEqual(other.tasks.first?.id, task.id)
        XCTAssertEqual(other.tasks.first?.linkedNoteID, note.id)
        XCTAssertEqual(other.activeNotes.first?.body, "محتوى")
        XCTAssertTrue(other.activeNotes.first?.isPinned == true)
        XCTAssertEqual(other.activeNotes.first?.folder?.name, folder.name)
    }

    func testImportWebBackupSkipsLockedAndSecrets() throws {
        let web = """
        {"app":"EGO FOCUS","version":1,"exportedAt":"2026-12-21T09:00:00.000Z","data":{
          "tasks":[{"id":"t1","title":"من الويب","details":"","notes":"","due":"2026-12-22T09:00:00.000Z",
                    "priority":"high","category":"work","recurrence":"none","anchorDay":0,"offsets":[15],
                    "completed":false,"completedAt":null,"createdAt":"2026-12-21T09:00:00.000Z",
                    "updatedAt":"2026-12-21T09:00:00.000Z","noteId":"n1"}],
          "events":[],
          "settings":{"appearance":"dark","remindersEnabled":true,"defaultReminder":15,
                      "briefEnabled":true,"briefTime":"07:30","deviceId":"secret-device",
                      "pushEnabled":true,"notesPin":{"salt":"x","check":{"iv":"y","ct":"z"}}},
          "notes":[
            {"id":"n1","title":"ملاحظة ويب","html":"<h2>قسم</h2><p>نص</p>","folderId":"work",
             "pinned":true,"locked":false,"date":"2026-12-25","createdAt":"2026-12-21T09:00:00.000Z","updatedAt":"2026-12-21T09:00:00.000Z"},
            {"id":"n2","title":"مقفلة","html":"","folderId":null,"pinned":false,"locked":true,
             "enc":{"iv":"a","ct":"b"},"createdAt":"2026-12-21T09:00:00.000Z","updatedAt":"2026-12-21T09:00:00.000Z"}
          ],
          "noteTrash":[],
          "noteFolders":[{"id":"work","name":"العمل","color":"#3F84B8"}]
        }}
        """
        let defaults = try XCTUnwrap(UserDefaults(suiteName: "phase1-import-test"))
        defaults.removePersistentDomain(forName: "phase1-import-test")
        let summary = try BackupService.importData(Data(web.utf8), into: store.context,
                                                   defaults: defaults, now: TestClock.now)
        store.refresh()
        XCTAssertEqual(summary.tasks, 1)
        XCTAssertEqual(summary.notes, 1)
        XCTAssertEqual(summary.skippedLockedNotes, 1)
        XCTAssertEqual(store.tasks.first?.priority, .high)
        XCTAssertEqual(store.activeNotes.first?.body, "قسم\nنص")
        XCTAssertEqual(store.activeNotes.first?.legacyHTML, "<h2>قسم</h2><p>نص</p>")
        XCTAssertEqual(store.activeNotes.first?.linkedDay.map(BackupService.dayString), "2026-12-25")
        XCTAssertEqual(store.tasks.first?.linkedNoteID, store.activeNotes.first?.id)
        XCTAssertEqual(defaults.string(forKey: SettingsKey.appearance), "dark")
        XCTAssertEqual(defaults.integer(forKey: SettingsKey.dailyBriefHour), 7)
        XCTAssertNil(defaults.object(forKey: "deviceId"), "Device id is not imported")
    }

    func testInvalidImportLeavesDataUntouched() throws {
        var draft = TaskDraft(dueDate: TestClock.now, reminderOffsets: [])
        draft.title = "باقية"
        store.add(draft)
        XCTAssertThrowsError(try store.importBackup(Data("{\"nope\":true}".utf8)))
        XCTAssertEqual(store.tasks.map(\.title), ["باقية"])
    }
}
