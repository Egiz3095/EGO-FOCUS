import XCTest
import SwiftData
@testable import EGOFocus

@MainActor
final class Phase2Tests: XCTestCase {
    private var tempDirectory: URL!

    override func setUpWithError() throws {
        tempDirectory = FileManager.default.temporaryDirectory
            .appendingPathComponent("egofocus-phase2-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: tempDirectory, withIntermediateDirectories: true)
    }

    override func tearDownWithError() throws {
        try? FileManager.default.removeItem(at: tempDirectory)
    }

    // MARK: Widget snapshot

    func testSnapshotOrderingCountsAndQueuedFilter() {
        let calendar = AppCalendar.calendar
        let now = TestClock.now
        let overdue = SharedTaskInput(id: UUID(), title: "متأخرة",
                                      dueDate: now.addingTimeInterval(-3600),
                                      isCompleted: false, priorityRank: 1)
        let today = SharedTaskInput(id: UUID(), title: "اليوم",
                                    dueDate: now.addingTimeInterval(3600),
                                    isCompleted: false, priorityRank: 3)
        let tomorrow = SharedTaskInput(id: UUID(), title: "غدًا",
                                       dueDate: now.addingTimeInterval(86_400),
                                       isCompleted: false, priorityRank: 0)
        let done = SharedTaskInput(id: UUID(), title: "منجزة",
                                   dueDate: now, isCompleted: true, priorityRank: 3)

        let snapshot = WidgetSnapshotBuilder.build(
            tasks: [tomorrow, today, done, overdue], now: now, calendar: calendar)
        XCTAssertEqual(snapshot.tasks.map(\.title), ["متأخرة", "اليوم", "غدًا"])
        XCTAssertEqual(snapshot.overdueCount, 1)
        XCTAssertEqual(snapshot.todayCount, 1)

        let filtered = WidgetSnapshotBuilder.filteringQueued(snapshot, queuedTaskIDs: [overdue.id])
        XCTAssertEqual(filtered.tasks.map(\.title), ["اليوم", "غدًا"])
    }

    // MARK: Shared queues / inbox

    func testSharedStoreDedupAndProcessedIDs() {
        let store = SharedDataStore(directory: tempDirectory)
        let taskID = UUID()
        XCTAssertTrue(store.enqueueCompletion(PendingCompletion(taskID: taskID)))
        XCTAssertFalse(store.enqueueCompletion(PendingCompletion(taskID: taskID)),
                       "Same task queued twice is de-duplicated")
        XCTAssertEqual(store.readCompletions().count, 1)

        let item = ShareInboxItem(kind: .note, text: "عنوان\nجسم", urlString: "https://example.com")
        XCTAssertTrue(store.enqueueShare(item))
        XCTAssertFalse(store.enqueueShare(item))
        XCTAssertEqual(item.suggestedTitle, "عنوان")
        XCTAssertTrue(item.bodyText.contains("https://example.com"))

        store.markShareProcessed(item.id)
        XCTAssertTrue(store.processedShareIDs().contains(item.id))
        store.removeShareItems(ids: [item.id])
        XCTAssertTrue(store.readShareInbox().isEmpty)
    }

    func testShareItemTitleFallsBackToHost() {
        let item = ShareInboxItem(kind: .task, text: "", urlString: "https://example.com/page")
        XCTAssertEqual(item.suggestedTitle, "example.com")
        XCTAssertEqual(item.bodyText, "https://example.com/page")
    }

    func testProcessSharedInboxCreatesOnceAndCompletes() throws {
        let shared = SharedDataStore(directory: tempDirectory)
        let container = try Persistence.makeInMemoryContainer()
        let store = TaskStore(container: container, syncsNotifications: false, sharedStore: shared)
        store.clock = { TestClock.now }

        var draft = TaskDraft(dueDate: TestClock.now, reminderOffsets: [])
        draft.title = "لإكمالها من الودجت"
        let task = try XCTUnwrap(store.add(draft))

        shared.enqueueCompletion(PendingCompletion(taskID: task.id))
        shared.enqueueShare(ShareInboxItem(kind: .task, text: "مهمة مشتركة\nتفاصيل"))
        shared.enqueueShare(ShareInboxItem(kind: .note, text: "ملاحظة مشتركة\nجسم"))

        store.processSharedInbox()
        XCTAssertTrue(store.tasks.first { $0.id == task.id }?.isCompleted == true)
        XCTAssertEqual(store.tasks.filter { $0.title == "مهمة مشتركة" }.count, 1)
        XCTAssertEqual(store.activeNotes.filter { $0.title == "ملاحظة مشتركة" }.count, 1)
        XCTAssertTrue(shared.readCompletions().isEmpty)
        XCTAssertTrue(shared.readShareInbox().isEmpty)

        // Re-processing (e.g. next foreground) must not duplicate anything.
        store.processSharedInbox()
        XCTAssertEqual(store.tasks.filter { $0.title == "مهمة مشتركة" }.count, 1)
        XCTAssertEqual(store.activeNotes.filter { $0.title == "ملاحظة مشتركة" }.count, 1)
        XCTAssertEqual(store.events.count, 1)
    }

    // MARK: Deep links / Spotlight mapping

    func testDeepLinkParsing() {
        let id = UUID()
        XCTAssertEqual(SharedDeepLink(url: URL(string: "egofocus://today")!), .today)
        XCTAssertEqual(SharedDeepLink(url: SharedDeepLink.task(id).url), .task(id))
        XCTAssertEqual(SharedDeepLink(url: SharedDeepLink.note(id).url), .note(id))
        XCTAssertNil(SharedDeepLink(url: URL(string: "https://example.com")!))
        XCTAssertEqual(SharedDeepLink(spotlightIdentifier: "task:\(id.uuidString)"), .task(id))
        XCTAssertEqual(SharedDeepLink.note(id).spotlightIdentifier, "note:\(id.uuidString)")
        XCTAssertNil(SharedDeepLink(spotlightIdentifier: "bogus"))
    }

    func testSpotlightDescriptorsOnlyOpenAndActive() throws {
        let container = try Persistence.makeInMemoryContainer()
        let store = TaskStore(container: container, syncsNotifications: false,
                              sharedStore: SharedDataStore(directory: tempDirectory))
        store.clock = { TestClock.now }
        var draft = TaskDraft(dueDate: TestClock.now, reminderOffsets: [])
        draft.title = "مفتوحة"
        let open = try XCTUnwrap(store.add(draft))
        draft.title = "مكتملة"
        let done = try XCTUnwrap(store.add(draft))
        store.toggleCompletion(done)

        let note = store.createNote()
        store.updateNote(note, title: "ملاحظة نشطة", body: "جسم")
        let trashed = store.createNote()
        store.updateNote(trashed, title: "محذوفة", body: "جسم")
        store.trashNote(trashed)

        let descriptors = SpotlightMapping.descriptors(tasks: store.tasks, notes: store.notes)
        XCTAssertEqual(Set(descriptors.map(\.uniqueIdentifier)),
                       ["task:\(open.id.uuidString)", "note:\(note.id.uuidString)"])
    }

    // MARK: Store location / legacy copy

    func testChooseStoreLocation() {
        let legacy = URL(fileURLWithPath: "/tmp/legacy/EGOFocus.store")
        XCTAssertEqual(Persistence.chooseStoreLocation(groupDirectory: nil, legacyURL: legacy),
                       .legacy(legacy))
        let group = URL(fileURLWithPath: "/tmp/group")
        XCTAssertEqual(Persistence.chooseStoreLocation(groupDirectory: group, legacyURL: legacy),
                       .appGroup(group.appendingPathComponent("EGOFocus.store")))
    }

    func testCopyLegacyStoreIfNeeded() throws {
        let legacyDirectory = tempDirectory.appendingPathComponent("legacy", isDirectory: true)
        let groupDirectory = tempDirectory.appendingPathComponent("group", isDirectory: true)
        try FileManager.default.createDirectory(at: legacyDirectory, withIntermediateDirectories: true)
        let legacy = legacyDirectory.appendingPathComponent("EGOFocus.store")
        try Data("store".utf8).write(to: legacy)
        try Data("wal".utf8).write(to: URL(fileURLWithPath: legacy.path + "-wal"))
        let destination = groupDirectory.appendingPathComponent("EGOFocus.store")

        XCTAssertTrue(try Persistence.copyLegacyStoreIfNeeded(legacyURL: legacy,
                                                              groupStoreURL: destination))
        XCTAssertEqual(try String(contentsOf: destination, encoding: .utf8), "store")
        XCTAssertTrue(FileManager.default.fileExists(atPath: destination.path + "-wal"))
        XCTAssertTrue(FileManager.default.fileExists(atPath: legacy.path),
                      "Original is never deleted")

        // Second run: destination exists, no overwrite.
        try Data("newer".utf8).write(to: destination)
        XCTAssertFalse(try Persistence.copyLegacyStoreIfNeeded(legacyURL: legacy,
                                                               groupStoreURL: destination))
        XCTAssertEqual(try String(contentsOf: destination, encoding: .utf8), "newer")
    }

    // MARK: Intent helpers

    func testIntentHelpers() {
        let calendar = AppCalendar.calendar
        let provided = TestClock.now.addingTimeInterval(7200)
        XCTAssertEqual(IntentHelpers.resolvedDueDate(provided, now: TestClock.now, calendar: calendar),
                       provided)
        XCTAssertGreaterThan(IntentHelpers.resolvedDueDate(nil, now: TestClock.now, calendar: calendar),
                             TestClock.now)
        XCTAssertTrue(IntentHelpers.todaySummary(todayTitles: [], overdueCount: 0).contains("لا مهام"))
        let summary = IntentHelpers.todaySummary(todayTitles: ["أ", "ب"], overdueCount: 2)
        XCTAssertTrue(summary.contains("2 متأخرة"))
        XCTAssertTrue(summary.contains("أ"))
    }
}
