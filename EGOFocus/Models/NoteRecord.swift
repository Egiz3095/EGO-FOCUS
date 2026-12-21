import Foundation
import SwiftData

@Model
final class NoteFolderRecord {
    @Attribute(.unique) var id: UUID
    var name: String
    var colorHex: String
    var sortOrder: Int
    var createdAt: Date

    @Relationship(deleteRule: .nullify, inverse: \NoteRecord.folder)
    var notes: [NoteRecord] = []

    init(id: UUID = UUID(), name: String, colorHex: String = "#0E7C66",
         sortOrder: Int = 0, createdAt: Date = .now) {
        self.id = id
        self.name = name
        self.colorHex = colorHex
        self.sortOrder = sortOrder
        self.createdAt = createdAt
    }
}

@Model
final class NoteRecord {
    @Attribute(.unique) var id: UUID
    var title: String
    /// Plain-text body for the native editor. Rich-text formatting is intentionally
    /// not claimed in phase 1; imported web HTML is preserved in `legacyHTML`.
    var body: String
    var legacyHTML: String?
    var isPinned: Bool
    var linkedDay: Date?
    var createdAt: Date
    var updatedAt: Date
    /// Non-nil when the note is in trash.
    var deletedAt: Date?
    var folder: NoteFolderRecord?

    init(id: UUID = UUID(), title: String = "", body: String = "", legacyHTML: String? = nil,
         folder: NoteFolderRecord? = nil, isPinned: Bool = false, linkedDay: Date? = nil,
         createdAt: Date = .now, updatedAt: Date? = nil, deletedAt: Date? = nil) {
        self.id = id
        self.title = title
        self.body = body
        self.legacyHTML = legacyHTML
        self.folder = folder
        self.isPinned = isPinned
        self.linkedDay = linkedDay
        self.createdAt = createdAt
        self.updatedAt = updatedAt ?? createdAt
        self.deletedAt = deletedAt
    }

    var displayTitle: String {
        let explicit = title.trimmingCharacters(in: .whitespacesAndNewlines)
        if !explicit.isEmpty { return explicit }
        let first = body.split(whereSeparator: \.isNewline)
            .map { $0.trimmingCharacters(in: .whitespaces) }
            .first { !$0.isEmpty } ?? ""
        return first.isEmpty ? "ملاحظة بدون عنوان" : String(first.prefix(60))
    }

    var preview: String {
        let lines = body.split(whereSeparator: \.isNewline)
            .map { $0.trimmingCharacters(in: .whitespaces) }
            .filter { !$0.isEmpty }
        if title.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
            return lines.dropFirst().joined(separator: " ")
        }
        return lines.joined(separator: " ")
    }

    var shareText: String {
        let heading = title.trimmingCharacters(in: .whitespacesAndNewlines)
        let text = body.trimmingCharacters(in: .whitespacesAndNewlines)
        if heading.isEmpty { return text }
        return text.isEmpty ? heading : "\(heading)\n\n\(text)"
    }

    var isEmpty: Bool {
        title.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty &&
        body.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
    }
}

enum NoteTemplate: String, CaseIterable, Identifiable {
    case blank, meeting, idea, journal, shopping

    var id: String { rawValue }

    var name: String {
        switch self {
        case .blank: return "ملاحظة فارغة"
        case .meeting: return "محضر اجتماع"
        case .idea: return "فكرة مشروع"
        case .journal: return "يوميات"
        case .shopping: return "قائمة مشتريات"
        }
    }

    var symbol: String {
        switch self {
        case .blank: return "note.text"
        case .meeting: return "person.2"
        case .idea: return "lightbulb"
        case .journal: return "book"
        case .shopping: return "cart"
        }
    }

    func makeTitle(now: Date, calendar: Calendar = AppCalendar.calendar) -> String {
        switch self {
        case .blank: return ""
        case .meeting: return "اجتماع \(AppFormat.shortDay(now))"
        case .idea: return "فكرة جديدة"
        case .journal: return AppFormat.fullDate(now)
        case .shopping: return "قائمة المشتريات"
        }
    }

    var body: String {
        switch self {
        case .blank: return ""
        case .meeting: return "الحضور\n\nالنقاط\n• \n\nالقرارات\n\nالمهام\n☐ "
        case .idea: return "الفكرة\n\nالمشكلة التي تحلها\n\nالخطوات\n☐ "
        case .journal: return "أهم ما حدث اليوم\n\nممتن لـ\n• \n\nأولويات الغد\n☐ "
        case .shopping: return "☐ "
        }
    }
}
