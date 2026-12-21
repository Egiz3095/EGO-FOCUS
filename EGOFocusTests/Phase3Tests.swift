import XCTest
import SwiftData
@testable import EGOFocus

@MainActor
final class Phase3Tests: XCTestCase {
    private func makeStore() throws -> TaskStore {
        let container = try Persistence.makeInMemoryContainer()
        return TaskStore(container: container, syncsNotifications: false)
    }

    // MARK: Pure logic

    func testElapsedRemainingProgressFromDates() {
        let start = TestClock.now
        let session = FocusSessionRecord(titleSnapshot: "مهمة", plannedSeconds: 1500,
                                         startedAt: start, status: .running)
        let later = start.addingTimeInterval(600)
        XCTAssertEqual(session.elapsedSeconds(now: later), 600, accuracy: 0.001)
        XCTAssertEqual(session.remainingSeconds(now: later), 900, accuracy: 0.001)
        XCTAssertEqual(session.progress(now: later), 0.4, accuracy: 0.001)
        // Past the end everything clamps.
        let past = start.addingTimeInterval(99_999)
        XCTAssertEqual(session.elapsedSeconds(now: past), 1500, accuracy: 0.001)
        XCTAssertEqual(session.remainingSeconds(now: past), 0, accuracy: 0.001)
        XCTAssertEqual(session.progress(now: past), 1, accuracy: 0.001)
        XCTAssertEqual(FocusSessionLogic.clockText(seconds: 900), "15:00")
        XCTAssertEqual(FocusSessionLogic.clockText(seconds: 3661), "1:01:01")
        XCTAssertEqual(FocusSessionLogic.clampedPlannedSeconds(minutes: 1), 300)
        XCTAssertEqual(FocusSessionLogic.clampedPlannedSeconds(minutes: 999), 180 * 60)
        XCTAssertEqual(FocusSessionLogic.clampedPlannedSeconds(minutes: 27), 25 * 60)
    }

    func testPauseResumeFreezesAndContinues() {
        let start = TestClock.now
        let session = FocusSessionRecord(titleSnapshot: "مهمة", plannedSeconds: 1500,
                                         startedAt: start, status: .running)
        XCTAssertTrue(FocusSessionLogic.pause(session, now: start.addingTimeInterval(300)))
        XCTAssertEqual(session.status, .paused)
        // Time passing while paused does not count.
        XCTAssertEqual(session.elapsedSeconds(now: start.addingTimeInterval(3600)),
                       300, accuracy: 0.001)
        XCTAssertFalse(FocusSessionLogic.pause(session, now: start), "Double pause is a no-op")
        let resumedAt = start.addingTimeInterval(3600)
        XCTAssertTrue(FocusSessionLogic.resume(session, now: resumedAt))
        XCTAssertEqual(session.elapsedSeconds(now: resumedAt.addingTimeInterval(120)),
                       420, accuracy: 0.001)
        XCTAssertEqual(FocusSessionLogic.endDate(plannedSeconds: session.plannedSeconds,
                                                 accumulatedSeconds: session.accumulatedSeconds,
                                                 runningSince: session.runningSince),
                       resumedAt.addingTimeInterval(1200))
    }

    func testAutoCompleteAtPlannedDurationKeepsTrueEnd() {
        let start = TestClock.now
        let session = FocusSessionRecord(titleSnapshot: "مهمة", plannedSeconds: 1500,
                                         startedAt: start, status: .running)
        let reopened = start.addingTimeInterval(7200)
        XCTAssertTrue(FocusSessionLogic.isDue(plannedSeconds: session.plannedSeconds,
                                              accumulatedSeconds: session.accumulatedSeconds,
                                              runningSince: session.runningSince,
                                              status: session.status, now: reopened))
        XCTAssertTrue(FocusSessionLogic.complete(session, now: reopened))
        XCTAssertEqual(session.status, .completed)
        XCTAssertEqual(session.endedAt, start.addingTimeInterval(1500),
                       "Ended at the true wall-clock end, not the reopen time")
        XCTAssertEqual(session.accumulatedSeconds, 1500, accuracy: 0.001)
        XCTAssertNil(session.runningSince)
    }

    func testCancelKeepsHonestElapsed() {
        let start = TestClock.now
        let session = FocusSessionRecord(titleSnapshot: "مهمة", plannedSeconds: 3000,
                                         startedAt: start, status: .running)
        XCTAssertTrue(FocusSessionLogic.cancel(session, now: start.addingTimeInterval(900)))
        XCTAssertEqual(session.status, .cancelled)
        XCTAssertEqual(session.accumulatedSeconds, 900, accuracy: 0.001)
    }

    // MARK: Store behaviour

    func testOnlyOneActiveSessionAndReconcileCompletes() throws {
        let store = try makeStore()
        var current = TestClock.now
        store.clock = { current }

        let first = store.startFocusSession(task: nil, minutes: 25)
        XCTAssertNotNil(first)
        XCTAssertNil(store.startFocusSession(task: nil, minutes: 50),
                     "Second active session is refused, first is not cancelled")
        XCTAssertEqual(store.activeFocusSession?.id, first?.id)
        XCTAssertEqual(store.focusSessions.count, 1)

        store.pauseFocusSession()
        XCTAssertEqual(store.activeFocusSession?.status, .paused)
        current = current.addingTimeInterval(3600)
        store.reconcileFocusSession()
        XCTAssertEqual(store.activeFocusSession?.status, .paused,
                       "Paused session never auto-completes")

        store.resumeFocusSession()
        current = current.addingTimeInterval(1500)
        store.reconcileFocusSession()
        XCTAssertNil(store.activeFocusSession)
        XCTAssertEqual(store.recentFocusSessions.first?.status, .completed)

        XCTAssertNotNil(store.startFocusSession(task: nil, minutes: 25),
                        "A new session can start after completion")
    }

    func testSessionSurvivesTaskDeletionViaSnapshot() throws {
        let store = try makeStore()
        store.clock = { TestClock.now }
        var draft = TaskDraft(dueDate: TestClock.now, reminderOffsets: [])
        draft.title = "مراجعة الفواتير"
        let task = try XCTUnwrap(store.add(draft))
        let session = try XCTUnwrap(store.startFocusSession(task: task, minutes: 25))
        store.delete(task)
        XCTAssertEqual(store.focusSessions.first?.id, session.id)
        XCTAssertEqual(store.focusSessions.first?.displayTitle, "مراجعة الفواتير")
        XCTAssertEqual(store.focusSessions.first?.taskID, task.id)
    }

    // MARK: Reports

    func testReportAggregatesTodayWeekTotalAndPerTask() {
        let calendar = TestClock.calendar
        let now = TestClock.now
        let taskID = UUID()
        let inputs = [
            FocusReportBuilder.Input(taskID: taskID, title: "أ", status: .completed,
                                     elapsedSeconds: 1500, endedAt: now, startedAt: now),
            FocusReportBuilder.Input(taskID: taskID, title: "أ", status: .cancelled,
                                     elapsedSeconds: 600,
                                     endedAt: now.addingTimeInterval(-2 * 86_400),
                                     startedAt: now),
            FocusReportBuilder.Input(taskID: nil, title: "تركيز حر", status: .completed,
                                     elapsedSeconds: 3000,
                                     endedAt: now.addingTimeInterval(-30 * 86_400),
                                     startedAt: now),
        ]
        let report = FocusReportBuilder.build(inputs: inputs, now: now, calendar: calendar)
        XCTAssertEqual(report.todaySeconds, 1500, accuracy: 0.001)
        XCTAssertEqual(report.last7DaysSeconds, 2100, accuracy: 0.001)
        XCTAssertEqual(report.totalSeconds, 5100, accuracy: 0.001)
        XCTAssertEqual(report.completedCount, 2)
        XCTAssertEqual(report.perTask.first?.title, "تركيز حر")
        XCTAssertEqual(report.perTask.first { $0.taskID == taskID }?.seconds ?? 0,
                       2100, accuracy: 0.001)
    }

    // MARK: Live Activity state

    func testActivityContentStateCodingAndProgress() throws {
        let now = TestClock.now
        let running = FocusActivityAttributes.ContentState.running(
            plannedSeconds: 1500, remainingSeconds: 900, now: now)
        XCTAssertFalse(running.isPaused)
        XCTAssertEqual(running.timerEnd, now.addingTimeInterval(900))
        XCTAssertEqual(running.progress, 0.4, accuracy: 0.001)

        let paused = FocusActivityAttributes.ContentState.paused(
            plannedSeconds: 1500, remainingSeconds: 900)
        XCTAssertTrue(paused.isPaused)
        XCTAssertNil(paused.timerStart)
        XCTAssertEqual(paused.remainingClockText, "15:00")

        let data = try JSONEncoder().encode(running)
        let decoded = try JSONDecoder().decode(
            FocusActivityAttributes.ContentState.self, from: data)
        XCTAssertEqual(decoded, running)
        XCTAssertEqual(SharedDeepLink.focus.url.absoluteString, "egofocus://focus")
        XCTAssertEqual(SharedDeepLink(url: SharedDeepLink.focus.url), .focus)
    }

    // MARK: Backup

    func testBackupRoundTripFocusSessions() throws {
        let store = try makeStore()
        store.clock = { TestClock.now }
        var draft = TaskDraft(dueDate: TestClock.now, reminderOffsets: [])
        draft.title = "مهمة تركيز"
        let task = try XCTUnwrap(store.add(draft))
        _ = store.startFocusSession(task: task, minutes: 50)
        store.pauseFocusSession()

        let data = try store.exportBackupData()
        let other = try makeStore()
        other.clock = { TestClock.now }
        let summary = try other.importBackup(data)
        XCTAssertEqual(summary.focusSessions, 1)
        XCTAssertEqual(summary.skippedFocusSessions, 0)
        XCTAssertEqual(other.focusSessions.count, 1)
        XCTAssertEqual(other.focusSessions.first?.status, .paused)
        XCTAssertEqual(other.focusSessions.first?.plannedSeconds, 3000)
        XCTAssertEqual(other.focusSessions.first?.taskID, task.id)
        XCTAssertEqual(other.focusSessions.first?.displayTitle, "مهمة تركيز")
    }

    func testBackupWithoutFocusFieldAndInvalidEntries() throws {
        let store = try makeStore()
        store.clock = { TestClock.now }
        let old = """
        {"app":"EGO FOCUS","version":1,"exportedAt":"2026-12-21T09:00:00.000Z","data":{
          "tasks":[],"events":[],"settings":{},"notes":[],"noteTrash":[],"noteFolders":[]}}
        """
        var summary = try store.importBackup(Data(old.utf8))
        XCTAssertEqual(summary.focusSessions, 0)
        XCTAssertTrue(store.focusSessions.isEmpty)

        let mixed = """
        {"app":"EGO FOCUS","version":1,"exportedAt":"2026-12-21T09:00:00.000Z","data":{
          "tasks":[],"events":[],"settings":{},"notes":[],"noteTrash":[],"noteFolders":[],
          "focusSessions":[42,{"id":"bad","plannedSeconds":-5,"startedAt":"x","status":"running"},
            {"id":"\(UUID().uuidString)","taskId":null,"title":"صالحة","plannedSeconds":1500,
             "startedAt":"2026-11-21T08:00:00.000Z","accumulatedSeconds":1500,
             "runningSince":null,"endedAt":"2026-11-21T08:25:00.000Z","status":"completed",
             "createdAt":"2026-11-21T08:00:00.000Z","updatedAt":"2026-11-21T08:25:00.000Z"}]}}
        """
        summary = try BackupService.preview(Data(mixed.utf8))
        XCTAssertEqual(summary.focusSessions, 1)
        XCTAssertEqual(summary.skippedFocusSessions, 2)
        summary = try store.importBackup(Data(mixed.utf8))
        XCTAssertEqual(summary.focusSessions, 1, "Invalid entries do not fail the import")
        XCTAssertEqual(store.focusSessions.first?.displayTitle, "صالحة")
        XCTAssertEqual(store.focusSessions.first?.status, .completed)
    }
}
