import Foundation
import CoreSpotlight
import UniformTypeIdentifiers
import WidgetKit

/// Pure description of one Spotlight entry (unit testable mapping).
struct SpotlightDescriptor: Equatable {
    var uniqueIdentifier: String
    var domainIdentifier: String
    var title: String
    var contentDescription: String
    var keywords: [String]
}

enum SpotlightMapping {
    static let taskDomain = "com.egofocus.tasks.spotlight.tasks"
    static let noteDomain = "com.egofocus.tasks.spotlight.notes"

    /// Open tasks and active (non-trashed) notes only.
    static func descriptors(tasks: [TaskRecord], notes: [NoteRecord]) -> [SpotlightDescriptor] {
        var result: [SpotlightDescriptor] = []
        for task in tasks where !task.isCompleted {
            result.append(SpotlightDescriptor(
                uniqueIdentifier: "task:\(task.id.uuidString)",
                domainIdentifier: taskDomain,
                title: task.title,
                contentDescription: [task.details, task.notes]
                    .filter { !$0.isEmpty }.joined(separator: " — "),
                keywords: [task.category.rawValue, task.priority.rawValue]))
        }
        for note in notes where note.deletedAt == nil && !note.isEmpty {
            result.append(SpotlightDescriptor(
                uniqueIdentifier: "note:\(note.id.uuidString)",
                domainIdentifier: noteDomain,
                title: note.displayTitle,
                contentDescription: String(note.preview.prefix(200)),
                keywords: note.folder.map { [$0.name] } ?? []))
        }
        return result
    }
}

enum SpotlightService {
    /// Replaces both domains with the current set, so deletions, completions
    /// and backup imports are reflected without tracking individual removals.
    static func sync(tasks: [TaskRecord], notes: [NoteRecord]) {
        let descriptors = SpotlightMapping.descriptors(tasks: tasks, notes: notes)
        let index = CSSearchableIndex.default()
        index.deleteSearchableItems(withDomainIdentifiers: [SpotlightMapping.taskDomain,
                                                            SpotlightMapping.noteDomain]) { _ in
            let items = descriptors.map { descriptor -> CSSearchableItem in
                let attributes = CSSearchableItemAttributeSet(contentType: .text)
                attributes.title = descriptor.title
                attributes.contentDescription = descriptor.contentDescription
                attributes.keywords = descriptor.keywords
                return CSSearchableItem(uniqueIdentifier: descriptor.uniqueIdentifier,
                                        domainIdentifier: descriptor.domainIdentifier,
                                        attributeSet: attributes)
            }
            guard !items.isEmpty else { return }
            index.indexSearchableItems(items) { _ in }
        }
    }
}

/// One place that republishes everything extensions/search read after a change:
/// widget snapshot file, Spotlight index, and a WidgetKit timeline reload.
@MainActor
enum IntegrationSync {
    static func sync(tasks: [TaskRecord], notes: [NoteRecord],
                     sharedStore: SharedDataStore? = SharedDataStore.appDefault(),
                     now: Date = .now) {
        if let sharedStore {
            let snapshot = WidgetSnapshotBuilder.build(
                tasks: tasks.map {
                    SharedTaskInput(id: $0.id, title: $0.title, dueDate: $0.dueDate,
                                    isCompleted: $0.isCompleted, priorityRank: $0.priority.rank)
                },
                now: now, calendar: AppCalendar.calendar)
            sharedStore.writeSnapshot(snapshot)
        }
        SpotlightService.sync(tasks: tasks, notes: notes)
        WidgetCenter.shared.reloadAllTimelines()
    }
}
