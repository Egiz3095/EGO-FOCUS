import Foundation
import SwiftData
import SwiftUI
import UniformTypeIdentifiers

/// JSON backup compatible with the web PWA envelope:
/// `{ app, version, exportedAt, data: { tasks, events, settings, notes, noteTrash, noteFolders } }`.
/// Secrets and device-bound values (push subscription state, deviceId, notes PIN)
/// are never exported and are ignored on import.
enum BackupService {
    struct Summary: Equatable {
        var tasks: Int
        var events: Int
        var notes: Int
        var trashedNotes: Int
        var folders: Int
        var skippedLockedNotes: Int
    }

    enum BackupError: LocalizedError {
        case invalid(String)
        case unsupportedVersion(Int)

        var errorDescription: String? {
            switch self {
            case .invalid(let message): return message
            case .unsupportedVersion(let version):
                return "إصدار النسخة الاحتياطية \(version) أحدث مما يدعمه هذا التطبيق."
            }
        }
    }

    // MARK: DTOs

    struct Envelope: Codable {
        var app: String
        var version: Int
        var exportedAt: String
        var data: DataPayload
    }

    struct DataPayload: Codable {
        var tasks: [TaskDTO]
        var events: [EventDTO]
        var fired: [String]
        var settings: SettingsDTO
        var notes: [NoteDTO]?
        var noteTrash: [NoteDTO]?
        var noteFolders: [FolderDTO]?
    }

    struct TaskDTO: Codable {
        var id: String
        var title: String
        var details: String?
        var notes: String?
        var due: String
        var priority: String?
        var category: String?
        var recurrence: String?
        var anchorDay: Int?
        var offsets: [Int]?
        var completed: Bool?
        var completedAt: String?
        var createdAt: String?
        var updatedAt: String?
        var noteId: String?
    }

    struct EventDTO: Codable {
        var id: String?
        var taskId: String
        var category: String?
        var completedAt: String
        var scheduledFor: String
    }

    struct SettingsDTO: Codable {
        var appearance: String?
        var remindersEnabled: Bool?
        var defaultReminder: Int?
        var briefEnabled: Bool?
        var briefTime: String?
        var lastBrief: String?
        var onboarded: Bool?
        // Exported as inert values for web compatibility; never imported.
        var deviceId: String?
        var pushEnabled: Bool?
        var pushShowTitles: Bool?
        // Deliberately no notesPin field: importing it is impossible by construction.
    }

    struct FolderDTO: Codable {
        var id: String
        var name: String
        var color: String?
    }

    struct NoteDTO: Codable {
        var id: String
        var title: String?
        var html: String?
        /// Native plain-text body (extra field; web ignores unknown fields).
        var body: String?
        var legacyHTML: String?
        var folderId: String?
        var color: String?
        var pinned: Bool?
        var locked: Bool?
        var date: String?
        var createdAt: String?
        var updatedAt: String?
        var deletedAt: String?
    }

    // MARK: Dates

    private static let isoFormatter: ISO8601DateFormatter = {
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return formatter
    }()

    private static let isoPlainFormatter: ISO8601DateFormatter = {
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime]
        return formatter
    }()

    static func iso(_ date: Date) -> String { isoFormatter.string(from: date) }

    static func parseDate(_ value: String?) -> Date? {
        guard let value, !value.isEmpty else { return nil }
        if let date = isoFormatter.date(from: value) ?? isoPlainFormatter.date(from: value) {
            return date
        }
        // The web notes module stores a linked calendar day as yyyy-MM-dd.
        let parts = value.split(separator: "-").compactMap { Int($0) }
        guard parts.count == 3 else { return nil }
        var components = DateComponents()
        components.year = parts[0]
        components.month = parts[1]
        components.day = parts[2]
        return AppCalendar.calendar.date(from: components)
    }

    /// Web-compatible yyyy-MM-dd representation for a note's linked day.
    static func dayString(_ date: Date) -> String {
        let components = AppCalendar.calendar.dateComponents([.year, .month, .day], from: date)
        return String(format: "%04d-%02d-%02d",
                      components.year ?? 0, components.month ?? 0, components.day ?? 0)
    }

    // MARK: Export

    @MainActor
    static func exportData(tasks: [TaskRecord], events: [CompletionEvent],
                           notes: [NoteRecord], folders: [NoteFolderRecord],
                           defaults: UserDefaults = .standard, now: Date = .now) throws -> Data {
        let active = notes.filter { $0.deletedAt == nil }
        let trashed = notes.filter { $0.deletedAt != nil }
        let briefHour = defaults.integer(forKey: SettingsKey.dailyBriefHour)
        let briefMinute = defaults.integer(forKey: SettingsKey.dailyBriefMinute)
        let envelope = Envelope(
            app: "EGO FOCUS",
            version: 1,
            exportedAt: iso(now),
            data: DataPayload(
                tasks: tasks.map(taskDTO),
                events: events.compactMap(eventDTO),
                fired: [],
                settings: SettingsDTO(
                    appearance: defaults.string(forKey: SettingsKey.appearance) ?? "system",
                    remindersEnabled: defaults.bool(forKey: SettingsKey.remindersEnabled),
                    defaultReminder: defaults.integer(forKey: SettingsKey.defaultReminder),
                    briefEnabled: defaults.bool(forKey: SettingsKey.dailyBriefEnabled),
                    briefTime: String(format: "%02d:%02d", briefHour, briefMinute),
                    lastBrief: "",
                    onboarded: defaults.bool(forKey: SettingsKey.onboarded),
                    deviceId: "",
                    pushEnabled: false,
                    pushShowTitles: true
                ),
                notes: active.map(noteDTO),
                noteTrash: trashed.map(noteDTO),
                noteFolders: folders.map {
                    FolderDTO(id: $0.id.uuidString, name: $0.name, color: $0.colorHex)
                }
            )
        )
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
        return try encoder.encode(envelope)
    }

    private static func taskDTO(_ task: TaskRecord) -> TaskDTO {
        TaskDTO(id: task.id.uuidString, title: task.title, details: task.details,
                notes: task.notes, due: iso(task.dueDate),
                priority: priorityKey(task.priority), category: categoryKey(task.category),
                recurrence: recurrenceKey(task.recurrence), anchorDay: task.recurrenceAnchorDay,
                offsets: task.reminderOffsets, completed: task.isCompleted,
                completedAt: task.completedAt.map(iso), createdAt: iso(task.createdAt),
                updatedAt: iso(task.updatedAt), noteId: task.linkedNoteID?.uuidString)
    }

    private static func eventDTO(_ event: CompletionEvent) -> EventDTO? {
        guard let task = event.task else { return nil }
        return EventDTO(id: UUID().uuidString, taskId: task.id.uuidString,
                        category: categoryKey(task.category),
                        completedAt: iso(event.completedAt), scheduledFor: iso(event.scheduledFor))
    }

    private static func noteDTO(_ note: NoteRecord) -> NoteDTO {
        NoteDTO(id: note.id.uuidString, title: note.title,
                html: note.legacyHTML ?? HTMLText.html(fromPlainText: note.body),
                body: note.body, legacyHTML: note.legacyHTML,
                folderId: note.folder?.id.uuidString, color: "",
                pinned: note.isPinned, locked: false,
                date: note.linkedDay.map(dayString), createdAt: iso(note.createdAt),
                updatedAt: iso(note.updatedAt), deletedAt: note.deletedAt.map(iso))
    }

    // MARK: Import

    static func preview(_ data: Data) throws -> Summary {
        let payload = try decode(data)
        let notes = payload.notes ?? []
        let trash = payload.noteTrash ?? []
        let locked = (notes + trash).filter { $0.locked == true }.count
        return Summary(tasks: payload.tasks.count, events: payload.events.count,
                       notes: notes.filter { $0.locked != true }.count,
                       trashedNotes: trash.filter { $0.locked != true }.count,
                       folders: payload.noteFolders?.count ?? 0,
                       skippedLockedNotes: locked)
    }

    /// Validates the whole payload before touching the store, then replaces all
    /// local content in one save. On failure the context is rolled back.
    @MainActor
    @discardableResult
    static func importData(_ data: Data, into context: ModelContext,
                           defaults: UserDefaults = .standard, now: Date = .now) throws -> Summary {
        let payload = try decode(data)
        let summary = try preview(data)

        // Map every external string id to a UUID, preserving links even when the
        // web used non-UUID ids such as "work" for default folders.
        var folderIDs: [String: UUID] = [:]
        var noteIDs: [String: UUID] = [:]
        var taskIDs: [String: UUID] = [:]
        func mapped(_ raw: String, _ map: inout [String: UUID]) -> UUID {
            if let existing = map[raw] { return existing }
            let value = UUID(uuidString: raw) ?? UUID()
            map[raw] = value
            return value
        }

        // Build objects first (validation of dates happens here).
        var folders: [NoteFolderRecord] = []
        for (index, dto) in (payload.noteFolders ?? []).enumerated() {
            folders.append(NoteFolderRecord(id: mapped(dto.id, &folderIDs), name: dto.name,
                                            colorHex: dto.color ?? "#0E7C66", sortOrder: index,
                                            createdAt: now))
        }
        let foldersByID = Dictionary(uniqueKeysWithValues: folders.map { ($0.id, $0) })

        func makeNote(_ dto: NoteDTO, trashed: Bool) throws -> NoteRecord? {
            if dto.locked == true { return nil } // PIN/encrypted content is not imported.
            let created = parseDate(dto.createdAt) ?? now
            let legacy = dto.legacyHTML ?? dto.html
            let body = dto.body ?? HTMLText.plainText(fromHTML: dto.html ?? "")
            return NoteRecord(
                id: mapped(dto.id, &noteIDs),
                title: dto.title ?? "",
                body: body,
                legacyHTML: legacy,
                folder: dto.folderId.flatMap { foldersByID[mapped($0, &folderIDs)] },
                isPinned: dto.pinned ?? false,
                linkedDay: parseDate(dto.date),
                createdAt: created,
                updatedAt: parseDate(dto.updatedAt) ?? created,
                deletedAt: trashed ? (parseDate(dto.deletedAt) ?? now) : nil
            )
        }

        var notes: [NoteRecord] = []
        for dto in payload.notes ?? [] { if let note = try makeNote(dto, trashed: false) { notes.append(note) } }
        for dto in payload.noteTrash ?? [] { if let note = try makeNote(dto, trashed: true) { notes.append(note) } }

        var tasks: [TaskRecord] = []
        for dto in payload.tasks {
            guard let due = parseDate(dto.due) else {
                throw BackupError.invalid("مهمة «\(dto.title)» لها تاريخ غير صالح، فلم يتم الاستيراد.")
            }
            let created = parseDate(dto.createdAt) ?? now
            let task = TaskRecord(
                id: mapped(dto.id, &taskIDs), title: dto.title,
                details: dto.details ?? "", notes: dto.notes ?? "", dueDate: due,
                priority: priority(from: dto.priority), category: category(from: dto.category),
                isCompleted: dto.completed ?? false,
                recurrence: recurrence(from: dto.recurrence),
                recurrenceAnchorDay: dto.anchorDay ?? 0,
                reminderOffsets: (dto.offsets ?? []).filter { ReminderOption.all.contains($0) },
                createdAt: created
            )
            task.completedAt = parseDate(dto.completedAt)
            task.updatedAt = parseDate(dto.updatedAt) ?? created
            if let noteId = dto.noteId { task.linkedNoteID = mapped(noteId, &noteIDs) }
            tasks.append(task)
        }
        let tasksByID = Dictionary(uniqueKeysWithValues: tasks.map { ($0.id, $0) })

        var events: [CompletionEvent] = []
        for dto in payload.events {
            guard let completed = parseDate(dto.completedAt),
                  let scheduled = parseDate(dto.scheduledFor) else {
                throw BackupError.invalid("سجل إنجاز له تاريخ غير صالح، فلم يتم الاستيراد.")
            }
            guard let task = tasksByID[mapped(dto.taskId, &taskIDs)] else { continue }
            let event = CompletionEvent(completedAt: completed, scheduledFor: scheduled)
            event.task = task
            events.append(event)
        }

        do {
            for task in try context.fetch(FetchDescriptor<TaskRecord>()) { context.delete(task) }
            for event in try context.fetch(FetchDescriptor<CompletionEvent>()) { context.delete(event) }
            for note in try context.fetch(FetchDescriptor<NoteRecord>()) { context.delete(note) }
            for folder in try context.fetch(FetchDescriptor<NoteFolderRecord>()) { context.delete(folder) }
            folders.forEach(context.insert)
            notes.forEach(context.insert)
            tasks.forEach(context.insert)
            events.forEach(context.insert)
            try context.save()
        } catch {
            context.rollback()
            throw error
        }

        if payload.noteFolders != nil {
            defaults.set(true, forKey: SettingsKey.seededNoteFolders)
        }
        applySettings(payload.settings, to: defaults)
        return summary
    }

    private static func applySettings(_ settings: SettingsDTO, to defaults: UserDefaults) {
        if let appearance = settings.appearance, ["system", "light", "dark"].contains(appearance) {
            defaults.set(appearance, forKey: SettingsKey.appearance)
        }
        if let value = settings.remindersEnabled { defaults.set(value, forKey: SettingsKey.remindersEnabled) }
        if let value = settings.defaultReminder, value == -1 || ReminderOption.all.contains(value) {
            defaults.set(value, forKey: SettingsKey.defaultReminder)
        }
        if let value = settings.briefEnabled { defaults.set(value, forKey: SettingsKey.dailyBriefEnabled) }
        if let time = settings.briefTime {
            let parts = time.split(separator: ":").compactMap { Int($0) }
            if parts.count == 2, (0...23).contains(parts[0]), (0...59).contains(parts[1]) {
                defaults.set(parts[0], forKey: SettingsKey.dailyBriefHour)
                defaults.set(parts[1], forKey: SettingsKey.dailyBriefMinute)
            }
        }
        if let value = settings.onboarded { defaults.set(value, forKey: SettingsKey.onboarded) }
        // deviceId / pushEnabled / notesPin are intentionally never applied.
    }

    private static func decode(_ data: Data) throws -> DataPayload {
        let decoder = JSONDecoder()
        if let envelope = try? decoder.decode(Envelope.self, from: data) {
            guard envelope.version <= 1 else { throw BackupError.unsupportedVersion(envelope.version) }
            try validate(envelope.data)
            return envelope.data
        }
        // Tolerate a bare data payload, as the web importer does.
        do {
            let payload = try decoder.decode(DataPayload.self, from: data)
            try validate(payload)
            return payload
        } catch let error as BackupError {
            throw error
        } catch {
            throw BackupError.invalid("الملف ليس نسخة احتياطية صالحة من EGO FOCUS.")
        }
    }

    private static func validate(_ payload: DataPayload) throws {
        func duplicates(_ ids: [String]) -> Bool { Set(ids).count != ids.count }
        if duplicates(payload.tasks.map(\.id)) ||
           duplicates((payload.notes ?? []).map(\.id) + (payload.noteTrash ?? []).map(\.id)) ||
           duplicates((payload.noteFolders ?? []).map(\.id)) {
            throw BackupError.invalid("النسخة الاحتياطية تحتوي معرفات مكررة، فلم يتم الاستيراد.")
        }
        if payload.tasks.contains(where: { $0.title.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }) {
            throw BackupError.invalid("النسخة الاحتياطية تحتوي مهمة بلا عنوان، فلم يتم الاستيراد.")
        }
    }

    // MARK: Web key mapping

    static func priorityKey(_ priority: TaskPriority) -> String {
        switch priority {
        case .low: return "low"
        case .normal: return "normal"
        case .high: return "high"
        case .urgent: return "urgent"
        }
    }

    static func categoryKey(_ category: TaskCategory) -> String {
        switch category {
        case .work: return "work"
        case .finance: return "finance"
        case .personal: return "personal"
        case .learning: return "learning"
        case .health: return "health"
        case .other: return "other"
        }
    }

    static func recurrenceKey(_ recurrence: TaskRecurrence) -> String {
        switch recurrence {
        case .none: return "none"
        case .daily: return "daily"
        case .weekly: return "weekly"
        case .monthly: return "monthly"
        }
    }

    private static func priority(from key: String?) -> TaskPriority {
        switch key {
        case "low": return .low
        case "high": return .high
        case "urgent": return .urgent
        default: return .normal
        }
    }

    private static func category(from key: String?) -> TaskCategory {
        switch key {
        case "work": return .work
        case "finance": return .finance
        case "learning": return .learning
        case "health": return .health
        case "other": return .other
        default: return .personal
        }
    }

    private static func recurrence(from key: String?) -> TaskRecurrence {
        switch key {
        case "daily": return .daily
        case "weekly": return .weekly
        case "monthly": return .monthly
        default: return .none
        }
    }
}

/// Small, dependency-free HTML ⇄ plain-text conversion for imported web notes.
/// This is not a rich-text engine; the original HTML is kept in `legacyHTML`.
enum HTMLText {
    static func plainText(fromHTML html: String) -> String {
        var text = html
        let replacements: [(String, String)] = [
            ("(?i)<br\\s*/?>", "\n"),
            ("(?i)<hr\\s*/?>", "\n———\n"),
            ("(?i)<li[^>]*>", "\n• "),
            ("(?i)</(p|div|h1|h2|h3|h4|ul|ol|li)>", "\n"),
            ("(?is)<(script|style)[^>]*>.*?</\\1>", ""),
            ("<[^>]+>", "")
        ]
        for (pattern, replacement) in replacements {
            text = text.replacingOccurrences(of: pattern, with: replacement, options: .regularExpression)
        }
        text = decodeEntities(text)
        let lines = text.split(separator: "\n", omittingEmptySubsequences: false)
            .map { $0.trimmingCharacters(in: .whitespaces) }
        var result: [String] = []
        for line in lines {
            if line.isEmpty {
                if let last = result.last, !last.isEmpty { result.append("") }
            } else {
                result.append(line)
            }
        }
        while result.last?.isEmpty == true { result.removeLast() }
        return result.joined(separator: "\n")
    }

    static func html(fromPlainText text: String) -> String {
        text.split(separator: "\n", omittingEmptySubsequences: false)
            .map { line -> String in
                let escaped = escape(String(line))
                return escaped.isEmpty ? "<p><br></p>" : "<p>\(escaped)</p>"
            }
            .joined()
    }

    private static func escape(_ text: String) -> String {
        text.replacingOccurrences(of: "&", with: "&amp;")
            .replacingOccurrences(of: "<", with: "&lt;")
            .replacingOccurrences(of: ">", with: "&gt;")
            .replacingOccurrences(of: "\"", with: "&quot;")
    }

    private static func decodeEntities(_ text: String) -> String {
        var result = text
        let named = ["&nbsp;": " ", "&amp;": "&", "&lt;": "<", "&gt;": ">",
                     "&quot;": "\"", "&#39;": "'", "&apos;": "'"]
        for (entity, value) in named {
            result = result.replacingOccurrences(of: entity, with: value)
        }
        // Numeric entities such as &#1575; or &#x627;
        let pattern = "&#(x[0-9a-fA-F]+|[0-9]+);"
        guard let regex = try? NSRegularExpression(pattern: pattern) else { return result }
        let ns = result as NSString
        var output = ""
        var location = 0
        for match in regex.matches(in: result, range: NSRange(location: 0, length: ns.length)) {
            output += ns.substring(with: NSRange(location: location, length: match.range.location - location))
            let code = ns.substring(with: match.range(at: 1))
            let value = code.hasPrefix("x") ? UInt32(code.dropFirst(), radix: 16) : UInt32(code)
            if let value, let scalar = UnicodeScalar(value) { output.append(Character(scalar)) }
            location = match.range.location + match.range.length
        }
        output += ns.substring(from: location)
        return output
    }
}

/// FileDocument wrapper so Settings can use `fileExporter` for the backup JSON.
struct BackupDocument: FileDocument {
    static var readableContentTypes: [UTType] { [.json] }
    var data: Data

    init(data: Data) { self.data = data }

    init(configuration: ReadConfiguration) throws {
        data = configuration.file.regularFileContents ?? Data()
    }

    func fileWrapper(configuration: WriteConfiguration) throws -> FileWrapper {
        FileWrapper(regularFileWithContents: data)
    }
}
