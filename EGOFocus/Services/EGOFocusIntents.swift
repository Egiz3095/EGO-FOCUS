import Foundation
import AppIntents
import SwiftData

/// Pure helpers behind the intents (unit tested).
enum IntentHelpers {
    static func resolvedDueDate(_ provided: Date?, now: Date, calendar: Calendar) -> Date {
        if let provided { return provided }
        return TaskDraft.suggestedDueDate(now: now, calendar: calendar)
    }

    static func todaySummary(todayTitles: [String], overdueCount: Int) -> String {
        if todayTitles.isEmpty && overdueCount == 0 {
            return "لا مهام مفتوحة اليوم ولا متأخرة. يومك صافٍ."
        }
        var parts: [String] = []
        if overdueCount > 0 { parts.append("\(overdueCount) متأخرة") }
        if !todayTitles.isEmpty {
            parts.append("مهام اليوم: " + todayTitles.prefix(5).joined(separator: "، "))
        }
        return parts.joined(separator: ". ")
    }
}

// MARK: - Task entity (picker / Siri disambiguation)

struct TaskEntity: AppEntity {
    static var typeDisplayRepresentation: TypeDisplayRepresentation = "مهمة"
    static var defaultQuery = TaskEntityQuery()

    var id: UUID

    @Property(title: "العنوان")
    var title: String

    var displayRepresentation: DisplayRepresentation {
        DisplayRepresentation(title: "\(title)")
    }

    init(id: UUID, title: String) {
        self.id = id
        self.title = title
    }

    init(task: TaskRecord) {
        self.init(id: task.id, title: task.title)
    }
}

struct TaskEntityQuery: EntityQuery, EntityStringQuery {
    func entities(for identifiers: [UUID]) async throws -> [TaskEntity] {
        await MainActor.run {
            let context = Persistence.shared.mainContext
            return identifiers.compactMap { id in
                TaskOperations.fetchTask(id: id, in: context).map(TaskEntity.init(task:))
            }
        }
    }

    func suggestedEntities() async throws -> [TaskEntity] {
        await MainActor.run {
            TaskOperations.fetchAllTasks(in: Persistence.shared.mainContext)
                .filter { !$0.isCompleted }
                .prefix(20)
                .map(TaskEntity.init(task:))
        }
    }

    func entities(matching string: String) async throws -> [TaskEntity] {
        await MainActor.run {
            TaskOperations.fetchAllTasks(in: Persistence.shared.mainContext)
                .filter { !$0.isCompleted && $0.title.localizedCaseInsensitiveContains(string) }
                .map(TaskEntity.init(task:))
        }
    }
}

// MARK: - Intents

struct AddTaskIntent: AppIntent {
    static var title: LocalizedStringResource = "إضافة مهمة"
    static var description = IntentDescription("يضيف مهمة جديدة إلى EGO FOCUS.")

    @Parameter(title: "العنوان")
    var taskTitle: String

    @Parameter(title: "الموعد")
    var dueDate: Date?

    static var parameterSummary: some ParameterSummary {
        Summary("أضف مهمة \(\.$taskTitle)")
    }

    func perform() async throws -> some IntentResult & ProvidesDialog {
        let title = taskTitle.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !title.isEmpty else {
            return .result(dialog: "لم أضف شيئًا؛ عنوان المهمة فارغ.")
        }
        let due = IntentHelpers.resolvedDueDate(dueDate, now: .now, calendar: AppCalendar.calendar)
        await MainActor.run {
            let context = Persistence.shared.mainContext
            var draft = TaskDraft(dueDate: due)
            draft.title = title
            let task = TaskRecord(title: draft.trimmedTitle, dueDate: due,
                                  reminderOffsets: draft.reminderOffsets, createdAt: .now)
            context.insert(task)
            try? context.save()
            let tasks = TaskOperations.fetchAllTasks(in: context)
            let notes = (try? context.fetch(FetchDescriptor<NoteRecord>())) ?? []
            NotificationService.shared.requestSync(tasks: tasks)
            IntegrationSync.sync(tasks: tasks, notes: notes)
            NotificationCenter.default.post(name: .egoTasksDidChange, object: nil)
        }
        return .result(dialog: "أضفت «\(title)» لموعد \(AppFormat.dateTimeShort(due)).")
    }
}

struct TodayTasksIntent: AppIntent {
    static var title: LocalizedStringResource = "مهام اليوم"
    static var description = IntentDescription("يعرض مهام اليوم والمتأخرة في EGO FOCUS.")

    func perform() async throws -> some IntentResult & ProvidesDialog {
        let summary = await MainActor.run { () -> String in
            let now = Date.now
            let calendar = AppCalendar.calendar
            let open = TaskOperations.fetchAllTasks(in: Persistence.shared.mainContext)
                .filter { !$0.isCompleted }
            let today = open.filter { calendar.isDate($0.dueDate, inSameDayAs: now) }
                .sorted { $0.dueDate < $1.dueDate }
                .map(\.title)
            let overdue = open.filter { $0.dueDate < now && !calendar.isDate($0.dueDate, inSameDayAs: now) }.count
            return IntentHelpers.todaySummary(todayTitles: today, overdueCount: overdue)
        }
        return .result(dialog: "\(summary)")
    }
}

struct CompleteTaskIntent: AppIntent {
    static var title: LocalizedStringResource = "إكمال مهمة"
    static var description = IntentDescription("يكمل مهمة مفتوحة تختارها في EGO FOCUS.")

    @Parameter(title: "المهمة")
    var task: TaskEntity

    static var parameterSummary: some ParameterSummary {
        Summary("أكمل \(\.$task)")
    }

    func perform() async throws -> some IntentResult & ProvidesDialog {
        let outcome = await MainActor.run { () -> String in
            let context = Persistence.shared.mainContext
            guard let record = TaskOperations.fetchTask(id: task.id, in: context) else {
                return "لم أجد هذه المهمة؛ ربما حُذفت."
            }
            guard !record.isCompleted else {
                return "«\(record.title)» مكتملة أصلًا."
            }
            TaskOperations.complete(record, in: context, now: .now)
            try? context.save()
            let tasks = TaskOperations.fetchAllTasks(in: context)
            let notes = (try? context.fetch(FetchDescriptor<NoteRecord>())) ?? []
            NotificationService.shared.requestSync(tasks: tasks)
            IntegrationSync.sync(tasks: tasks, notes: notes)
            NotificationCenter.default.post(name: .egoTasksDidChange, object: nil)
            return "أكملت «\(record.title)». أحسنت."
        }
        return .result(dialog: "\(outcome)")
    }
}

struct StartFocusIntent: AppIntent {
    static var title: LocalizedStringResource = "بدء تركيز"
    static var description = IntentDescription("يبدأ جلسة تركيز في EGO FOCUS.")

    @Parameter(title: "المهمة")
    var task: TaskEntity?

    @Parameter(title: "الدقائق", default: 25)
    var minutes: Int

    static var parameterSummary: some ParameterSummary {
        Summary("ابدأ تركيزًا \(\.$minutes) دقيقة")
    }

    func perform() async throws -> some IntentResult & ProvidesDialog {
        let outcome = await MainActor.run { () -> String in
            let context = Persistence.shared.mainContext
            let sessions = (try? context.fetch(FetchDescriptor<FocusSessionRecord>())) ?? []
            if let active = sessions.first(where: { $0.status.isActive }) {
                return "لديك جلسة تركيز نشطة أصلًا: «\(active.displayTitle)»."
            }
            var record: TaskRecord?
            if let task {
                record = TaskOperations.fetchTask(id: task.id, in: context)
                guard let record, !record.isCompleted else {
                    return "لم أجد مهمة مفتوحة بهذا الاسم لبدء التركيز عليها."
                }
            }
            let planned = FocusSessionLogic.clampedPlannedSeconds(minutes: minutes)
            let now = Date.now
            let session = FocusSessionRecord(
                taskID: record?.id,
                titleSnapshot: record?.title ?? "تركيز حر",
                plannedSeconds: planned, startedAt: now, status: .running)
            context.insert(session)
            try? context.save()
            FocusLiveActivityService.sync(session: session, now: now)
            if let end = FocusSessionLogic.endDate(
                plannedSeconds: planned, accumulatedSeconds: 0,
                runningSince: session.runningSince) {
                NotificationService.shared.scheduleFocusEnd(
                    title: session.displayTitle, fireDate: end, now: now)
            }
            NotificationCenter.default.post(name: .egoTasksDidChange, object: nil)
            return "بدأت تركيزًا \(planned / 60) دقيقة على «\(session.displayTitle)»."
        }
        return .result(dialog: "\(outcome)")
    }
}

struct EGOFocusShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(intent: AddTaskIntent(),
                    phrases: ["أضف مهمة في \(.applicationName)",
                              "مهمة جديدة في \(.applicationName)"],
                    shortTitle: "إضافة مهمة",
                    systemImageName: "plus.circle")
        AppShortcut(intent: TodayTasksIntent(),
                    phrases: ["مهام اليوم في \(.applicationName)",
                              "ماذا لدي اليوم في \(.applicationName)"],
                    shortTitle: "مهام اليوم",
                    systemImageName: "sun.max")
        AppShortcut(intent: StartFocusIntent(),
                    phrases: ["ابدأ تركيزًا في \(.applicationName)",
                              "جلسة تركيز في \(.applicationName)"],
                    shortTitle: "بدء تركيز",
                    systemImageName: "timer")
        AppShortcut(intent: CompleteTaskIntent(),
                    phrases: ["أكمل مهمة في \(.applicationName)"],
                    shortTitle: "إكمال مهمة",
                    systemImageName: "checkmark.circle")
    }
}
