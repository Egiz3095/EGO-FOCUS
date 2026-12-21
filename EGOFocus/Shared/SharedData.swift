import Foundation

/// Data shared between the app, the widget extension and the share extension
/// through the App Group container.
///
/// Architecture note: extensions never open the SwiftData store directly.
/// The app publishes a small JSON snapshot for widgets, and extensions append
/// to JSON queues/inboxes that the app processes on launch / foreground.
/// This avoids multi-process SwiftData writes entirely.
enum AppGroup {
    static let identifier = "group.com.egofocus.tasks"

    static func containerURL(fileManager: FileManager = .default) -> URL? {
        fileManager.containerURL(forSecurityApplicationGroupIdentifier: identifier)
    }

    /// Directory used by the main app. Falls back to Application Support when
    /// the App Group is unavailable (e.g. unsigned simulator builds), so the
    /// app keeps working; extensions simply will not see the files then.
    static func appDirectoryURL(fileManager: FileManager = .default) -> URL? {
        if let group = containerURL(fileManager: fileManager) { return group }
        guard let support = fileManager.urls(for: .applicationSupportDirectory, in: .userDomainMask).first else {
            return nil
        }
        let directory = support.appendingPathComponent("EGOFocusShared", isDirectory: true)
        try? fileManager.createDirectory(at: directory, withIntermediateDirectories: true)
        return directory
    }
}

// MARK: - Widget snapshot

struct WidgetTaskSnapshot: Codable, Equatable, Identifiable {
    var id: UUID
    var title: String
    var dueDate: Date
    var isOverdue: Bool
    var priorityRank: Int
}

struct WidgetSnapshot: Codable, Equatable {
    var generatedAt: Date
    var todayCount: Int
    var overdueCount: Int
    var tasks: [WidgetTaskSnapshot]

    static let empty = WidgetSnapshot(generatedAt: .distantPast, todayCount: 0, overdueCount: 0, tasks: [])
}

/// Pure input for snapshot building so ordering/counts are unit testable
/// without SwiftData models.
struct SharedTaskInput: Equatable {
    var id: UUID
    var title: String
    var dueDate: Date
    var isCompleted: Bool
    var priorityRank: Int
}

enum WidgetSnapshotBuilder {
    static func build(tasks: [SharedTaskInput], now: Date, calendar: Calendar,
                      limit: Int = 8) -> WidgetSnapshot {
        let open = tasks.filter { !$0.isCompleted }
        let overdue = open.filter { $0.dueDate < now }
        let today = open.filter { $0.dueDate >= now && calendar.isDate($0.dueDate, inSameDayAs: now) }
        let sorted = open.sorted { lhs, rhs in
            let lhsOverdue = lhs.dueDate < now
            let rhsOverdue = rhs.dueDate < now
            if lhsOverdue != rhsOverdue { return lhsOverdue }
            if lhs.dueDate != rhs.dueDate { return lhs.dueDate < rhs.dueDate }
            return lhs.priorityRank > rhs.priorityRank
        }
        return WidgetSnapshot(
            generatedAt: now,
            todayCount: today.count,
            overdueCount: overdue.count,
            tasks: sorted.prefix(limit).map {
                WidgetTaskSnapshot(id: $0.id, title: $0.title, dueDate: $0.dueDate,
                                   isOverdue: $0.dueDate < now, priorityRank: $0.priorityRank)
            })
    }

    /// Tasks the user already completed from the widget (queued for the app)
    /// disappear from the widget immediately, before the app processes them.
    static func filteringQueued(_ snapshot: WidgetSnapshot, queuedTaskIDs: Set<UUID>) -> WidgetSnapshot {
        guard !queuedTaskIDs.isEmpty else { return snapshot }
        var copy = snapshot
        copy.tasks = snapshot.tasks.filter { !queuedTaskIDs.contains($0.id) }
        return copy
    }
}

// MARK: - Queues / inbox

struct PendingCompletion: Codable, Equatable, Identifiable {
    var id: UUID
    var taskID: UUID
    var requestedAt: Date

    init(id: UUID = UUID(), taskID: UUID, requestedAt: Date = .now) {
        self.id = id
        self.taskID = taskID
        self.requestedAt = requestedAt
    }
}

enum ShareInboxKind: String, Codable, Equatable {
    case task
    case note
}

struct ShareInboxItem: Codable, Equatable, Identifiable {
    var id: UUID
    var kind: ShareInboxKind
    var text: String
    var urlString: String?
    var createdAt: Date

    init(id: UUID = UUID(), kind: ShareInboxKind, text: String,
         urlString: String? = nil, createdAt: Date = .now) {
        self.id = id
        self.kind = kind
        self.text = text
        self.urlString = urlString
        self.createdAt = createdAt
    }

    /// First non-empty line, capped — used as the task/note title.
    var suggestedTitle: String {
        let first = text.split(whereSeparator: \.isNewline)
            .map { $0.trimmingCharacters(in: .whitespaces) }
            .first { !$0.isEmpty } ?? ""
        if !first.isEmpty { return String(first.prefix(120)) }
        if let urlString, let host = URL(string: urlString)?.host { return host }
        return kind == .task ? "مهمة مشتركة" : "ملاحظة مشتركة"
    }

    /// Full body for a note, or task details: text plus the URL when present.
    var bodyText: String {
        var parts: [String] = []
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        if !trimmed.isEmpty { parts.append(trimmed) }
        if let urlString, !urlString.isEmpty, !trimmed.contains(urlString) {
            parts.append(urlString)
        }
        return parts.joined(separator: "\n\n")
    }
}

/// JSON file store inside the App Group container (or an injected directory
/// in tests). Writes are atomic; queues de-duplicate by item id.
struct SharedDataStore {
    let directory: URL
    var fileManager: FileManager = .default

    static func appDefault() -> SharedDataStore? {
        AppGroup.appDirectoryURL().map { SharedDataStore(directory: $0) }
    }

    /// Extensions must use the real App Group; no fallback.
    static func groupOnly() -> SharedDataStore? {
        AppGroup.containerURL().map { SharedDataStore(directory: $0) }
    }

    private var snapshotURL: URL { directory.appendingPathComponent("widget-snapshot.json") }
    private var completionsURL: URL { directory.appendingPathComponent("pending-completions.json") }
    private var shareInboxURL: URL { directory.appendingPathComponent("share-inbox.json") }
    private var processedShareURL: URL { directory.appendingPathComponent("processed-share-ids.json") }

    // Snapshot
    func writeSnapshot(_ snapshot: WidgetSnapshot) {
        write(snapshot, to: snapshotURL)
    }

    func readSnapshot() -> WidgetSnapshot {
        read(WidgetSnapshot.self, from: snapshotURL) ?? .empty
    }

    // Pending completions (widget → app)
    @discardableResult
    func enqueueCompletion(_ item: PendingCompletion) -> Bool {
        var items = readCompletions()
        guard !items.contains(where: { $0.taskID == item.taskID }) else { return false }
        items.append(item)
        write(items, to: completionsURL)
        return true
    }

    func readCompletions() -> [PendingCompletion] {
        read([PendingCompletion].self, from: completionsURL) ?? []
    }

    func removeCompletions(ids: Set<UUID>) {
        guard !ids.isEmpty else { return }
        write(readCompletions().filter { !ids.contains($0.id) }, to: completionsURL)
    }

    // Share inbox (share extension → app)
    @discardableResult
    func enqueueShare(_ item: ShareInboxItem) -> Bool {
        var items = readShareInbox()
        guard !items.contains(where: { $0.id == item.id }) else { return false }
        items.append(item)
        write(items, to: shareInboxURL)
        return true
    }

    func readShareInbox() -> [ShareInboxItem] {
        read([ShareInboxItem].self, from: shareInboxURL) ?? []
    }

    func removeShareItems(ids: Set<UUID>) {
        guard !ids.isEmpty else { return }
        write(readShareInbox().filter { !ids.contains($0.id) }, to: shareInboxURL)
    }

    func processedShareIDs() -> Set<UUID> {
        Set(read([UUID].self, from: processedShareURL) ?? [])
    }

    func markShareProcessed(_ id: UUID) {
        var ids = processedShareIDs()
        ids.insert(id)
        // Keep the record bounded; inbox items are removed once processed.
        write(Array(ids.suffix(500)), to: processedShareURL)
    }

    func clearAll() {
        for url in [snapshotURL, completionsURL, shareInboxURL, processedShareURL] {
            try? fileManager.removeItem(at: url)
        }
    }

    // MARK: Coding helpers

    private func write<T: Encodable>(_ value: T, to url: URL) {
        let encoder = JSONEncoder()
        encoder.dateEncodingStrategy = .iso8601
        guard let data = try? encoder.encode(value) else { return }
        try? fileManager.createDirectory(at: directory, withIntermediateDirectories: true)
        try? data.write(to: url, options: .atomic)
    }

    private func read<T: Decodable>(_ type: T.Type, from url: URL) -> T? {
        guard let data = try? Data(contentsOf: url) else { return nil }
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .iso8601
        return try? decoder.decode(type, from: data)
    }
}

// MARK: - Deep links

enum SharedDeepLink: Equatable {
    case today
    case focus
    case task(UUID)
    case note(UUID)

    var url: URL {
        switch self {
        case .today: return URL(string: "egofocus://today")!
        case .focus: return URL(string: "egofocus://focus")!
        case .task(let id): return URL(string: "egofocus://task/\(id.uuidString)")!
        case .note(let id): return URL(string: "egofocus://note/\(id.uuidString)")!
        }
    }

    init?(url: URL) {
        guard url.scheme == "egofocus" else { return nil }
        switch url.host {
        case "today":
            self = .today
        case "focus":
            self = .focus
        case "task", "note":
            guard let raw = url.pathComponents.dropFirst().first,
                  let id = UUID(uuidString: raw) else { return nil }
            self = url.host == "task" ? .task(id) : .note(id)
        default:
            return nil
        }
    }

    /// Spotlight unique identifiers use the same "task:<uuid>" / "note:<uuid>" shape.
    init?(spotlightIdentifier: String) {
        let parts = spotlightIdentifier.split(separator: ":", maxSplits: 1)
        guard parts.count == 2, let id = UUID(uuidString: String(parts[1])) else { return nil }
        switch parts[0] {
        case "task": self = .task(id)
        case "note": self = .note(id)
        default: return nil
        }
    }

    var spotlightIdentifier: String? {
        switch self {
        case .today, .focus: return nil
        case .task(let id): return "task:\(id.uuidString)"
        case .note(let id): return "note:\(id.uuidString)"
        }
    }
}
