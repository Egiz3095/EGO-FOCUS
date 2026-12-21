import Foundation
import SwiftUI
import SwiftData

/// Editable copy of a task used by the editor and the assistant preview.
struct TaskDraft: Equatable {
    var title: String = ""
    var details: String = ""
    var notes: String = ""
    var dueDate: Date
    var priority: TaskPriority = .normal
    var category: TaskCategory = .personal
    var recurrence: TaskRecurrence = .none
    var reminderOffsets: [Int] = [0]
    var linkedNoteID: UUID?

    init(dueDate: Date, reminderOffsets: [Int] = SettingsKey.defaultReminderOffsets) {
        self.dueDate = dueDate
        self.reminderOffsets = reminderOffsets
    }

    init(task: TaskRecord) {
        title = task.title
        details = task.details
        notes = task.notes
        dueDate = task.dueDate
        priority = task.priority
        category = task.category
        recurrence = task.recurrence
        reminderOffsets = task.reminderOffsets
        linkedNoteID = task.linkedNoteID
    }

    var trimmedTitle: String { title.trimmingCharacters(in: .whitespacesAndNewlines) }
    var isValid: Bool { !trimmedTitle.isEmpty }

    /// Next full hour (today), or 9:00 tomorrow when it is late.
    static func suggestedDueDate(now: Date = .now, calendar: Calendar = AppCalendar.calendar) -> Date {
        let hour = calendar.component(.hour, from: now)
        if hour >= 22 {
            let tomorrow = calendar.date(byAdding: .day, value: 1, to: now) ?? now
            return calendar.date(bySettingHour: 9, minute: 0, second: 0, of: tomorrow) ?? now
        }
        let start = calendar.date(bySettingHour: hour, minute: 0, second: 0, of: now) ?? now
        return calendar.date(byAdding: .hour, value: 1, to: start) ?? now
    }
}

/// Persistence-level operations shared by the store and notification actions.
@MainActor
enum TaskOperations {
    static func complete(_ task: TaskRecord, in context: ModelContext, now: Date,
                         calendar: Calendar = AppCalendar.calendar) {
        guard !task.isCompleted else { return }
        let event = CompletionEvent(completedAt: now, scheduledFor: task.dueDate)
        context.insert(event)
        event.task = task
        if task.recurrence == .none {
            task.isCompleted = true
            task.completedAt = now
        } else {
            // Move the series to its next occurrence after now — never creates a duplicate task.
            task.dueDate = RecurrenceEngine.nextOccurrence(from: task.dueDate, after: now,
                                                           rule: task.recurrence,
                                                           anchorDay: task.recurrenceAnchorDay,
                                                           calendar: calendar)
            task.isCompleted = false
            task.completedAt = nil
        }
        task.updatedAt = now
    }

    static func reopen(_ task: TaskRecord, in context: ModelContext, now: Date) {
        guard task.isCompleted else { return }
        task.isCompleted = false
        task.completedAt = nil
        task.updatedAt = now
        if let last = task.completions.max(by: { $0.completedAt < $1.completedAt }) {
            context.delete(last)
        }
    }

    static func fetchTask(id: UUID, in context: ModelContext) -> TaskRecord? {
        let taskID = id
        var descriptor = FetchDescriptor<TaskRecord>(predicate: #Predicate { $0.id == taskID })
        descriptor.fetchLimit = 1
        return try? context.fetch(descriptor).first
    }

    static func fetchAllTasks(in context: ModelContext) -> [TaskRecord] {
        (try? context.fetch(FetchDescriptor<TaskRecord>(sortBy: [SortDescriptor(\.dueDate)]))) ?? []
    }
}

enum ReportPeriod: String, CaseIterable, Identifiable {
    case day = "اليوم"
    case week = "الأسبوع"
    case month = "الشهر"
    var id: String { rawValue }
}

struct PeriodStats: Equatable {
    var interval: DateInterval
    var completed: Int
    var pending: Int
    var overdue: Int
    var total: Int { completed + pending + overdue }
    var completionRate: Double { total == 0 ? 0 : Double(completed) / Double(total) }
}

struct DayCount: Identifiable, Equatable {
    var day: Date
    var count: Int
    var id: Date { day }
}

/// An entry on the calendar: a real task, or a projected future occurrence of a recurring one.
struct CalendarItem: Identifiable {
    let task: TaskRecord
    let date: Date
    let isProjection: Bool
    var id: String { "\(task.id.uuidString)-\(date.timeIntervalSince1970)" }
}

@MainActor
final class TaskStore: ObservableObject {
    @Published private(set) var tasks: [TaskRecord] = []
    @Published private(set) var events: [CompletionEvent] = []
    @Published private(set) var notes: [NoteRecord] = []
    @Published private(set) var noteFolders: [NoteFolderRecord] = []
    @Published private(set) var focusSessions: [FocusSessionRecord] = []
    /// Set when the user asks to focus on a task from its context menu;
    /// RootView switches to the focus tab and FocusView preselects it.
    @Published var focusRequestTaskID: UUID?
    @Published private(set) var focusRequestToken = 0
    @Published var lastError: String?
    /// Snapshot of the most recently deleted task, offered for undo in the UI.
    @Published private(set) var pendingUndo: DeletedTaskSnapshot?

    /// Retained so the context stays valid for the store's lifetime.
    let container: ModelContainer
    let context: ModelContext
    let syncsNotifications: Bool
    /// Widget snapshot + Spotlight publishing. Off in unit tests.
    let syncsIntegrations: Bool
    let sharedStore: SharedDataStore?
    var clock: () -> Date = { Date() }
    var calendar: Calendar { AppCalendar.calendar }
    private var observer: NSObjectProtocol?

    init(container: ModelContainer, syncsNotifications: Bool = true,
         sharedStore: SharedDataStore? = nil) {
        self.container = container
        self.context = container.mainContext
        self.syncsNotifications = syncsNotifications
        self.syncsIntegrations = syncsNotifications && !LaunchOptions.isRunningUnitTests
        self.sharedStore = sharedStore ?? SharedDataStore.appDefault()
        refresh()
        observer = NotificationCenter.default.addObserver(forName: .egoTasksDidChange, object: nil, queue: .main) { [weak self] _ in
            Task { @MainActor in self?.refresh() }
        }
    }

    deinit {
        if let observer { NotificationCenter.default.removeObserver(observer) }
    }

    var now: Date { clock() }

    // MARK: Loading

    func refresh() {
        do {
            tasks = try context.fetch(FetchDescriptor<TaskRecord>(sortBy: [SortDescriptor(\.dueDate)]))
            events = try context.fetch(FetchDescriptor<CompletionEvent>(sortBy: [SortDescriptor(\.completedAt, order: .reverse)]))
            notes = try context.fetch(FetchDescriptor<NoteRecord>(sortBy: [SortDescriptor(\.updatedAt, order: .reverse)]))
            noteFolders = try context.fetch(FetchDescriptor<NoteFolderRecord>(
                sortBy: [SortDescriptor(\.sortOrder), SortDescriptor(\.createdAt)]))
            focusSessions = try context.fetch(FetchDescriptor<FocusSessionRecord>(
                sortBy: [SortDescriptor(\.startedAt, order: .reverse)]))
        } catch {
            lastError = "تعذر قراءة المهام: \(error.localizedDescription)"
        }
    }

    func onLaunch() async {
        processSharedInbox()
        reconcileFocusSession()
        if LaunchOptions.seedDemoData && tasks.isEmpty {
            DemoData.seed(into: context, now: now, calendar: calendar)
            persist()
        }
        guard syncsNotifications, !LaunchOptions.isRunningUnitTests else { return }
        NotificationService.shared.scheduleDailyBrief()
        if !LaunchOptions.isUITesting {
            _ = await NotificationService.shared.requestAuthorizationIfNeeded()
        }
        reconcileFocusSession()
        syncNotifications()
    }

    func syncNotifications() {
        guard syncsNotifications, !LaunchOptions.isRunningUnitTests else { return }
        NotificationService.shared.requestSync(tasks: tasks)
    }

    // MARK: Derived lists

    private static func order(_ a: TaskRecord, _ b: TaskRecord) -> Bool {
        if a.dueDate != b.dueDate { return a.dueDate < b.dueDate }
        return a.priority.rank > b.priority.rank
    }

    var pending: [TaskRecord] { tasks.filter { !$0.isCompleted }.sorted(by: Self.order) }
    var overdue: [TaskRecord] { let n = now; return pending.filter { $0.dueDate < n } }
    var todayOpen: [TaskRecord] {
        let n = now
        return pending.filter { $0.dueDate >= n && calendar.isDate($0.dueDate, inSameDayAs: n) }
    }
    var upcoming: [TaskRecord] {
        let end = endOfDay(now)
        return pending.filter { $0.dueDate >= end }
    }
    var completedTasks: [TaskRecord] {
        tasks.filter(\.isCompleted).sorted { ($0.completedAt ?? $0.updatedAt) > ($1.completedAt ?? $1.updatedAt) }
    }

    func task(id: UUID) -> TaskRecord? { tasks.first { $0.id == id } }

    // MARK: Calendar

    func items(on day: Date) -> [CalendarItem] {
        var result: [CalendarItem] = []
        for task in tasks {
            if calendar.isDate(task.dueDate, inSameDayAs: day) {
                result.append(CalendarItem(task: task, date: task.dueDate, isProjection: false))
            } else if !task.isCompleted, task.recurrence != .none,
                      RecurrenceEngine.occurs(on: day, start: task.dueDate, rule: task.recurrence,
                                              anchorDay: task.recurrenceAnchorDay, calendar: calendar) {
                let date = RecurrenceEngine.occurrence(on: day, timeFrom: task.dueDate, calendar: calendar)
                result.append(CalendarItem(task: task, date: date, isProjection: true))
            }
        }
        return result.sorted { $0.date < $1.date }
    }

    /// Highest priority among open items that day (`.low` when only completed items, nil when empty).
    func indicatorPriority(on day: Date) -> TaskPriority? {
        let list = items(on: day)
        guard !list.isEmpty else { return nil }
        return list.filter { !$0.task.isCompleted }.map(\.task.priority).max { $0.rank < $1.rank } ?? .low
    }

    // MARK: Reports

    func interval(for period: ReportPeriod, containing date: Date? = nil) -> DateInterval {
        let reference = date ?? now
        let component: Calendar.Component
        switch period {
        case .day: component = .day
        case .week: component = .weekOfYear
        case .month: component = .month
        }
        return calendar.dateInterval(of: component, for: reference) ?? DateInterval(start: reference, duration: 86_400)
    }

    func stats(for period: ReportPeriod) -> PeriodStats {
        let range = interval(for: period)
        let n = now
        let completed = events.filter { $0.completedAt >= range.start && $0.completedAt < range.end }.count
        let open = pending.filter { $0.dueDate >= range.start && $0.dueDate < range.end }
        let overdue = open.filter { $0.dueDate < n }.count
        return PeriodStats(interval: range, completed: completed, pending: open.count - overdue, overdue: overdue)
    }

    func dailyCompletions(for period: ReportPeriod) -> [DayCount] {
        let range = interval(for: period)
        var days: [DayCount] = []
        var cursor = range.start
        while cursor < range.end {
            let next = calendar.date(byAdding: .day, value: 1, to: cursor) ?? range.end
            let count = events.filter { $0.completedAt >= cursor && $0.completedAt < next }.count
            days.append(DayCount(day: cursor, count: count))
            cursor = next
        }
        return days
    }

    func completionsByCategory(for period: ReportPeriod) -> [(TaskCategory, Int)] {
        let range = interval(for: period)
        var counts: [TaskCategory: Int] = [:]
        for event in events where event.completedAt >= range.start && event.completedAt < range.end {
            let category = event.task?.category ?? .other
            counts[category, default: 0] += 1
        }
        return TaskCategory.allCases.compactMap { c in counts[c].map { (c, $0) } }.sorted { $0.1 > $1.1 }
    }

    /// All-time: completions recorded vs. completions + still-open tasks.
    var overallCompletionRate: Double {
        let total = events.count + pending.count
        return total == 0 ? 0 : Double(events.count) / Double(total)
    }

    // MARK: Mutations

    @discardableResult
    func add(_ draft: TaskDraft) -> TaskRecord? {
        guard draft.isValid else { return nil }
        let task = TaskRecord(title: draft.trimmedTitle,
                              details: draft.details.trimmingCharacters(in: .whitespacesAndNewlines),
                              notes: draft.notes.trimmingCharacters(in: .whitespacesAndNewlines),
                              dueDate: Self.clean(draft.dueDate, calendar),
                              priority: draft.priority, category: draft.category,
                              recurrence: draft.recurrence,
                              recurrenceAnchorDay: draft.recurrence == .monthly ? calendar.component(.day, from: draft.dueDate) : 0,
                              reminderOffsets: draft.reminderOffsets, createdAt: now,
                              linkedNoteID: draft.linkedNoteID)
        context.insert(task)
        persist()
        Haptics.added()
        return task
    }

    func update(_ task: TaskRecord, with draft: TaskDraft) {
        guard draft.isValid else { return }
        let newDue = Self.clean(draft.dueDate, calendar)
        let scheduleChanged = newDue != task.dueDate || draft.recurrence != task.recurrence
        task.title = draft.trimmedTitle
        task.details = draft.details.trimmingCharacters(in: .whitespacesAndNewlines)
        task.notes = draft.notes.trimmingCharacters(in: .whitespacesAndNewlines)
        task.dueDate = newDue
        task.priority = draft.priority
        task.category = draft.category
        task.recurrence = draft.recurrence
        if draft.recurrence != .monthly {
            task.recurrenceAnchorDay = 0
        } else if scheduleChanged || task.recurrenceAnchorDay == 0 {
            task.recurrenceAnchorDay = calendar.component(.day, from: newDue)
        }
        task.reminderOffsets = draft.reminderOffsets
        task.linkedNoteID = draft.linkedNoteID
        task.updatedAt = now
        persist()
    }

    func toggleCompletion(_ task: TaskRecord) {
        let wasCompleted = task.isCompleted
        if task.isCompleted {
            TaskOperations.reopen(task, in: context, now: now)
        } else {
            TaskOperations.complete(task, in: context, now: now, calendar: calendar)
        }
        persist()
        if !wasCompleted { Haptics.success() }
    }

    func delete(_ task: TaskRecord) {
        pendingUndo = DeletedTaskSnapshot(task: task)
        context.delete(task) // completion events are removed by the cascade rule
        persist()
        Haptics.deleted()
    }

    /// Restores the task removed by the last `delete`, including its completion history.
    @discardableResult
    func undoDelete() -> TaskRecord? {
        guard let snapshot = pendingUndo else { return nil }
        pendingUndo = nil
        let task = snapshot.makeTask()
        context.insert(task)
        for event in snapshot.events {
            let restored = CompletionEvent(completedAt: event.completedAt, scheduledFor: event.scheduledFor)
            context.insert(restored)
            restored.task = task
        }
        persist()
        Haptics.added()
        return task
    }

    func dismissUndo() { pendingUndo = nil }

    // MARK: Notes

    var activeNotes: [NoteRecord] { notes.filter { $0.deletedAt == nil } }
    var trashedNotes: [NoteRecord] {
        notes.filter { $0.deletedAt != nil }
            .sorted { ($0.deletedAt ?? .distantPast) > ($1.deletedAt ?? .distantPast) }
    }

    func ensureDefaultNoteFolders() {
        guard !UserDefaults.standard.bool(forKey: SettingsKey.seededNoteFolders) else { return }
        UserDefaults.standard.set(true, forKey: SettingsKey.seededNoteFolders)
        guard noteFolders.isEmpty else { return }
        let defaults = [("العمل", "#3F84B8"), ("شخصي", "#0E7C66"), ("أفكار", "#C8932F")]
        for (index, item) in defaults.enumerated() {
            context.insert(NoteFolderRecord(name: item.0, colorHex: item.1,
                                            sortOrder: index, createdAt: now))
        }
        persist()
    }

    @discardableResult
    func createNote(template: NoteTemplate = .blank, folder: NoteFolderRecord? = nil) -> NoteRecord {
        let note = NoteRecord(title: template.makeTitle(now: now), body: template.body,
                              folder: folder, createdAt: now)
        context.insert(note)
        persist()
        Haptics.added()
        return note
    }

    func updateNote(_ note: NoteRecord, title: String, body: String) {
        guard note.title != title || note.body != body else { return }
        note.title = title
        note.body = body
        note.updatedAt = now
        persist()
    }

    func togglePin(_ note: NoteRecord) {
        note.isPinned.toggle()
        note.updatedAt = now
        persist()
    }

    func moveNote(_ note: NoteRecord, to folder: NoteFolderRecord?) {
        note.folder = folder
        note.updatedAt = now
        persist()
    }

    func setNoteLinkedDay(_ note: NoteRecord, day: Date?) {
        note.linkedDay = day.map { calendar.startOfDay(for: $0) }
        note.updatedAt = now
        persist()
    }

    func trashNote(_ note: NoteRecord) {
        note.deletedAt = now
        note.isPinned = false
        persist()
        Haptics.deleted()
    }

    func restoreNote(_ note: NoteRecord) {
        note.deletedAt = nil
        note.updatedAt = now
        persist()
    }

    func deleteNotePermanently(_ note: NoteRecord) {
        context.delete(note)
        persist()
        Haptics.deleted()
    }

    @discardableResult
    func createNoteFolder(name: String, colorHex: String = "#0E7C66") -> NoteFolderRecord? {
        let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return nil }
        let folder = NoteFolderRecord(name: trimmed, colorHex: colorHex,
                                      sortOrder: (noteFolders.map(\.sortOrder).max() ?? -1) + 1,
                                      createdAt: now)
        context.insert(folder)
        persist()
        return folder
    }

    func deleteNoteFolder(_ folder: NoteFolderRecord) {
        for note in notes where note.folder?.id == folder.id { note.folder = nil }
        context.delete(folder)
        persist()
    }

    /// Creates a task from the note title (or first body line), linked back to the note.
    @discardableResult
    func convertNoteToTask(_ note: NoteRecord) -> TaskRecord? {
        var draft = TaskDraft(dueDate: TaskDraft.suggestedDueDate(now: now, calendar: calendar))
        draft.title = note.displayTitle
        draft.details = note.preview
        draft.linkedNoteID = note.id
        return add(draft)
    }

    // MARK: Focus sessions

    var activeFocusSession: FocusSessionRecord? {
        focusSessions.first { $0.status.isActive }
    }

    var recentFocusSessions: [FocusSessionRecord] {
        focusSessions.filter { !$0.status.isActive }
    }

    func requestFocus(on task: TaskRecord) {
        focusRequestTaskID = task.id
        focusRequestToken += 1
    }

    /// Starts a session. Refuses (returns nil) while another is active —
    /// the active one is never silently cancelled.
    @discardableResult
    func startFocusSession(task: TaskRecord?, minutes: Int) -> FocusSessionRecord? {
        reconcileFocusSession()
        guard activeFocusSession == nil else { return nil }
        let planned = FocusSessionLogic.clampedPlannedSeconds(minutes: minutes)
        let session = FocusSessionRecord(
            taskID: task?.id,
            titleSnapshot: task?.title ?? "تركيز حر",
            plannedSeconds: planned, startedAt: now, status: .running)
        context.insert(session)
        persist()
        syncFocusSideEffects()
        Haptics.added()
        return session
    }

    func pauseFocusSession() {
        guard let session = activeFocusSession,
              FocusSessionLogic.pause(session, now: now) else { return }
        persist()
        syncFocusSideEffects()
    }

    func resumeFocusSession() {
        guard let session = activeFocusSession,
              FocusSessionLogic.resume(session, now: now) else { return }
        persist()
        syncFocusSideEffects()
        Haptics.added()
    }

    /// Manual early completion counts the full planned duration only when
    /// it was actually reached; otherwise use cancel (honest elapsed).
    func completeFocusSession() {
        guard let session = activeFocusSession else { return }
        if session.remainingSeconds(now: now) > 0 {
            FocusSessionLogic.cancel(session, now: now)
        } else {
            FocusSessionLogic.complete(session, now: now)
        }
        persist()
        syncFocusSideEffects()
        Haptics.success()
    }

    func cancelFocusSession() {
        guard let session = activeFocusSession,
              FocusSessionLogic.cancel(session, now: now) else { return }
        persist()
        syncFocusSideEffects()
        Haptics.deleted()
    }

    /// On launch/foreground: auto-complete a running session whose planned
    /// duration elapsed while away, then align Live Activity + end
    /// notification with whatever session is active now.
    func reconcileFocusSession() {
        refresh()
        if let session = activeFocusSession,
           FocusSessionLogic.isDue(plannedSeconds: session.plannedSeconds,
                                   accumulatedSeconds: session.accumulatedSeconds,
                                   runningSince: session.runningSince,
                                   status: session.status, now: now) {
            FocusSessionLogic.complete(session, now: now)
            try? context.save()
            refresh()
        }
        syncFocusSideEffects()
    }

    private func syncFocusSideEffects() {
        guard syncsNotifications, !LaunchOptions.isRunningUnitTests else { return }
        if let session = activeFocusSession {
            FocusLiveActivityService.sync(session: session, now: now)
            if session.status == .running,
               let end = FocusSessionLogic.endDate(
                   plannedSeconds: session.plannedSeconds,
                   accumulatedSeconds: session.accumulatedSeconds,
                   runningSince: session.runningSince) {
                NotificationService.shared.scheduleFocusEnd(
                    title: session.displayTitle, fireDate: end, now: now)
            } else {
                NotificationService.shared.cancelFocusEnd()
            }
        } else {
            FocusLiveActivityService.endStale(activeSessionID: nil)
            NotificationService.shared.cancelFocusEnd()
        }
    }

    func focusReport() -> FocusReport {
        let inputs = focusSessions.map { session in
            FocusReportBuilder.Input(
                taskID: session.taskID, title: session.displayTitle,
                status: session.status,
                elapsedSeconds: session.elapsedSeconds(now: now),
                endedAt: session.endedAt, startedAt: session.startedAt)
        }
        return FocusReportBuilder.build(inputs: inputs, now: now, calendar: calendar)
    }

    // MARK: Backup

    func exportBackupData() throws -> Data {
        try BackupService.exportData(tasks: tasks, events: events, notes: notes,
                                     folders: noteFolders, focusSessions: focusSessions,
                                     now: now)
    }

    @discardableResult
    func importBackup(_ data: Data) throws -> BackupService.Summary {
        let summary = try BackupService.importData(data, into: context, now: now)
        pendingUndo = nil
        refresh()
        reconcileFocusSession()
        syncNotifications()
        syncIntegrations()
        NotificationService.shared.scheduleDailyBrief()
        return summary
    }

    /// Quick add from the home screen: title only, due at the next full hour.
    @discardableResult
    func quickAdd(title: String) -> TaskRecord? {
        var draft = TaskDraft(dueDate: TaskDraft.suggestedDueDate(now: now, calendar: calendar))
        draft.title = title
        return add(draft)
    }

    private func persist() {
        do {
            try context.save()
        } catch {
            lastError = "تعذر حفظ التغييرات: \(error.localizedDescription)"
        }
        refresh()
        syncNotifications()
        syncIntegrations()
    }

    func syncIntegrations() {
        guard syncsIntegrations else { return }
        IntegrationSync.sync(tasks: tasks, notes: notes, sharedStore: sharedStore, now: now)
    }

    /// Applies widget completions and share-extension items queued in the
    /// App Group. Idempotent: processed share ids are recorded and queue
    /// entries are removed, so re-running never duplicates content.
    func processSharedInbox() {
        guard let sharedStore else { return }
        var changed = false

        let completions = sharedStore.readCompletions()
        if !completions.isEmpty {
            for item in completions {
                if let task = tasks.first(where: { $0.id == item.taskID }), !task.isCompleted {
                    TaskOperations.complete(task, in: context, now: now, calendar: calendar)
                    changed = true
                }
            }
            sharedStore.removeCompletions(ids: Set(completions.map(\.id)))
        }

        let shareItems = sharedStore.readShareInbox()
        if !shareItems.isEmpty {
            let processed = sharedStore.processedShareIDs()
            for item in shareItems where !processed.contains(item.id) {
                switch item.kind {
                case .task:
                    var draft = TaskDraft(dueDate: TaskDraft.suggestedDueDate(now: now, calendar: calendar))
                    draft.title = item.suggestedTitle
                    draft.details = item.bodyText
                    let task = TaskRecord(title: draft.trimmedTitle, details: draft.details,
                                          dueDate: draft.dueDate,
                                          reminderOffsets: draft.reminderOffsets, createdAt: now)
                    context.insert(task)
                case .note:
                    let note = NoteRecord(title: item.suggestedTitle, body: item.bodyText,
                                          createdAt: now)
                    context.insert(note)
                }
                sharedStore.markShareProcessed(item.id)
                changed = true
            }
            sharedStore.removeShareItems(ids: Set(shareItems.map(\.id)))
        }

        if changed {
            persist()
        } else {
            refresh()
        }
    }

    private func endOfDay(_ date: Date) -> Date {
        let start = calendar.startOfDay(for: date)
        return calendar.date(byAdding: .day, value: 1, to: start) ?? date
    }

    /// Drop seconds so reminders fire on the minute.
    private static func clean(_ date: Date, _ calendar: Calendar) -> Date {
        let c = calendar.dateComponents([.year, .month, .day, .hour, .minute], from: date)
        return calendar.date(from: c) ?? date
    }
}


/// Value snapshot used to undo a task deletion without keeping a deleted model alive.
struct DeletedTaskSnapshot: Identifiable {
    struct EventSnapshot {
        var completedAt: Date
        var scheduledFor: Date
    }

    let id: UUID
    var title: String
    var details: String
    var notes: String
    var dueDate: Date
    var priority: TaskPriority
    var category: TaskCategory
    var isCompleted: Bool
    var completedAt: Date?
    var recurrence: TaskRecurrence
    var recurrenceAnchorDay: Int
    var reminderOffsets: [Int]
    var createdAt: Date
    var updatedAt: Date
    var linkedNoteID: UUID?
    var events: [EventSnapshot]

    init(task: TaskRecord) {
        id = task.id
        title = task.title
        details = task.details
        notes = task.notes
        dueDate = task.dueDate
        priority = task.priority
        category = task.category
        isCompleted = task.isCompleted
        completedAt = task.completedAt
        recurrence = task.recurrence
        recurrenceAnchorDay = task.recurrenceAnchorDay
        reminderOffsets = task.reminderOffsets
        createdAt = task.createdAt
        updatedAt = task.updatedAt
        linkedNoteID = task.linkedNoteID
        events = task.completions.map {
            EventSnapshot(completedAt: $0.completedAt, scheduledFor: $0.scheduledFor)
        }
    }

    func makeTask() -> TaskRecord {
        let task = TaskRecord(id: id, title: title, details: details, notes: notes,
                              dueDate: dueDate, priority: priority, category: category,
                              isCompleted: isCompleted, recurrence: recurrence,
                              recurrenceAnchorDay: recurrenceAnchorDay,
                              reminderOffsets: reminderOffsets, createdAt: createdAt,
                              linkedNoteID: linkedNoteID)
        task.completedAt = completedAt
        task.updatedAt = updatedAt
        return task
    }
}
