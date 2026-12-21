import Foundation
import SwiftData

/// Schema V1: the original task-only store. The model definitions are frozen
/// here (without `linkedNoteID` or notes) so SwiftData can identify and
/// lightweight-migrate stores created by the first release.
enum EGOFocusSchemaV1: VersionedSchema {
    static var versionIdentifier: Schema.Version { Schema.Version(1, 0, 0) }
    static var models: [any PersistentModel.Type] { [TaskRecord.self, CompletionEvent.self] }

    @Model
    final class TaskRecord {
        @Attribute(.unique) var id: UUID = UUID()
        var title: String = ""
        var details: String = ""
        var notes: String = ""
        var dueDate: Date = Date.now
        var priorityRaw: String = TaskPriority.normal.rawValue
        var categoryRaw: String = TaskCategory.personal.rawValue
        var isCompleted: Bool = false
        var completedAt: Date?
        var recurrenceRaw: String = TaskRecurrence.none.rawValue
        var recurrenceAnchorDay: Int = 0
        var reminderOffsetsRaw: String = "0"
        var createdAt: Date = Date.now
        var updatedAt: Date = Date.now

        @Relationship(deleteRule: .cascade, inverse: \CompletionEvent.task)
        var completions: [CompletionEvent] = []

        init() {}
    }

    @Model
    final class CompletionEvent {
        var completedAt: Date = Date.now
        var scheduledFor: Date = Date.now
        var task: TaskRecord?

        init() {}
    }
}

/// Schema V2: adds native notes/folders and the optional `TaskRecord.linkedNoteID`.
/// All changes are additive, so migration from V1 is lightweight.
enum EGOFocusSchemaV2: VersionedSchema {
    static var versionIdentifier: Schema.Version { Schema.Version(2, 0, 0) }
    static var models: [any PersistentModel.Type] {
        [TaskRecord.self, CompletionEvent.self, NoteRecord.self, NoteFolderRecord.self]
    }
}

enum EGOFocusMigrationPlan: SchemaMigrationPlan {
    static var schemas: [any VersionedSchema.Type] {
        [EGOFocusSchemaV1.self, EGOFocusSchemaV2.self]
    }

    static var stages: [MigrationStage] {
        [.lightweight(fromVersion: EGOFocusSchemaV1.self, toVersion: EGOFocusSchemaV2.self)]
    }
}

/// Single on-disk SwiftData store shared by the UI and by notification actions
/// (which can run while the app is launched in the background).
enum Persistence {
    static let schema = Schema(versionedSchema: EGOFocusSchemaV2.self)

    struct Bootstrap {
        let container: ModelContainer
        /// Set when the on-disk store could not be opened and a temporary
        /// in-memory store is in use instead. The original file is preserved.
        let recoveryMessage: String?
    }

    @MainActor static let bootstrap: Bootstrap = makeAppContainer()
    @MainActor static var shared: ModelContainer { bootstrap.container }
    @MainActor static var recoveryMessage: String? { bootstrap.recoveryMessage }

    @MainActor private static func makeAppContainer() -> Bootstrap {
        // Explicitly local: no CloudKit, no app group, persisted on disk.
        let configuration = ModelConfiguration("EGOFocus",
                                               schema: schema,
                                               isStoredInMemoryOnly: false,
                                               allowsSave: true,
                                               groupContainer: .none,
                                               cloudKitDatabase: .none)
        if LaunchOptions.resetStore {
            removeStoreFiles(at: configuration.url)
            UserDefaults.standard.removeObject(forKey: SettingsKey.dailyBriefEnabled)
            UserDefaults.standard.removeObject(forKey: SettingsKey.onboarded)
        }
        do {
            let container = try ModelContainer(for: EGOFocusSchemaV2.self,
                                               migrationPlan: EGOFocusMigrationPlan.self,
                                               configurations: [configuration])
            return Bootstrap(container: container, recoveryMessage: nil)
        } catch {
            // Do not crash and do not delete the user's store: keep the original
            // file untouched for recovery and run on a temporary in-memory store.
            let message = "تعذر فتح قاعدة البيانات المحلية، فتم التشغيل مؤقتًا دون حفظ دائم. " +
                "ملف البيانات الأصلي محفوظ ولم يُحذف. (\(error.localizedDescription))"
            if let fallback = try? makeInMemoryContainer() {
                return Bootstrap(container: fallback, recoveryMessage: message)
            }
            // Last resort only if even an in-memory container cannot be created.
            fatalError("EGO FOCUS: تعذر إنشاء أي قاعدة بيانات — \(error)")
        }
    }

    /// On-disk container at an explicit URL (used by persistence tests).
    static func makeContainer(storeURL: URL) throws -> ModelContainer {
        let configuration = ModelConfiguration(schema: schema, url: storeURL, allowsSave: true, cloudKitDatabase: .none)
        return try ModelContainer(for: EGOFocusSchemaV2.self,
                                  migrationPlan: EGOFocusMigrationPlan.self,
                                  configurations: [configuration])
    }

    /// In-memory container — only for unit tests, previews and store recovery.
    static func makeInMemoryContainer() throws -> ModelContainer {
        let configuration = ModelConfiguration(schema: schema, isStoredInMemoryOnly: true, cloudKitDatabase: .none)
        return try ModelContainer(for: EGOFocusSchemaV2.self,
                                  migrationPlan: EGOFocusMigrationPlan.self,
                                  configurations: [configuration])
    }

    static func removeStoreFiles(at url: URL) {
        let manager = FileManager.default
        for suffix in ["", "-wal", "-shm"] {
            let path = url.path + suffix
            if manager.fileExists(atPath: path) { try? manager.removeItem(atPath: path) }
        }
    }
}
