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

/// Schema V3: adds focus sessions. V2 model definitions are unchanged
/// (TaskRecord/NoteRecord shapes did not move), so a V2 store is still
/// recognised exactly and migration is a lightweight additive stage.
enum EGOFocusSchemaV3: VersionedSchema {
    static var versionIdentifier: Schema.Version { Schema.Version(3, 0, 0) }
    static var models: [any PersistentModel.Type] {
        [TaskRecord.self, CompletionEvent.self, NoteRecord.self, NoteFolderRecord.self,
         FocusSessionRecord.self]
    }
}

enum EGOFocusMigrationPlan: SchemaMigrationPlan {
    static var schemas: [any VersionedSchema.Type] {
        [EGOFocusSchemaV1.self, EGOFocusSchemaV2.self, EGOFocusSchemaV3.self]
    }

    static var stages: [MigrationStage] {
        [.lightweight(fromVersion: EGOFocusSchemaV1.self, toVersion: EGOFocusSchemaV2.self),
         .lightweight(fromVersion: EGOFocusSchemaV2.self, toVersion: EGOFocusSchemaV3.self)]
    }
}

/// Single on-disk SwiftData store, shared with extensions through the
/// App Group container (group.com.egofocus.tasks) so widgets/share can be
/// added without moving data again. Phase-1 stores (app sandbox) are copied
/// into the group container on first launch; the original is never deleted.
enum Persistence {
    static let schema = Schema(versionedSchema: EGOFocusSchemaV3.self)
    static let storeFileName = "EGOFocus.store"

    struct Bootstrap {
        let container: ModelContainer
        /// Set when the store could not be opened as intended (recovery or
        /// App Group fallback). Original files are always preserved.
        let recoveryMessage: String?
    }

    @MainActor static let bootstrap: Bootstrap = makeAppContainer()
    @MainActor static var shared: ModelContainer { bootstrap.container }
    @MainActor static var recoveryMessage: String? { bootstrap.recoveryMessage }

    /// Where the store should live: the App Group when available, otherwise
    /// the legacy app-sandbox location. Pure/testable decision.
    enum StoreLocation: Equatable {
        case appGroup(URL)
        case legacy(URL)

        var url: URL {
            switch self {
            case .appGroup(let url), .legacy(let url): return url
            }
        }
    }

    static func chooseStoreLocation(groupDirectory: URL?, legacyURL: URL) -> StoreLocation {
        if let groupDirectory {
            return .appGroup(groupDirectory.appendingPathComponent(storeFileName))
        }
        return .legacy(legacyURL)
    }

    /// Copies a phase-1 store (plus -wal/-shm) into the group container when
    /// the destination does not exist yet. Never deletes or overwrites.
    /// Returns true when a copy happened.
    @discardableResult
    static func copyLegacyStoreIfNeeded(legacyURL: URL, groupStoreURL: URL,
                                        fileManager: FileManager = .default) throws -> Bool {
        guard legacyURL != groupStoreURL else { return false }
        guard !fileManager.fileExists(atPath: groupStoreURL.path) else { return false }
        guard fileManager.fileExists(atPath: legacyURL.path) else { return false }
        try fileManager.createDirectory(at: groupStoreURL.deletingLastPathComponent(),
                                        withIntermediateDirectories: true)
        var copied: [URL] = []
        do {
            for suffix in ["", "-wal", "-shm"] {
                let source = URL(fileURLWithPath: legacyURL.path + suffix)
                let destination = URL(fileURLWithPath: groupStoreURL.path + suffix)
                guard fileManager.fileExists(atPath: source.path),
                      !fileManager.fileExists(atPath: destination.path) else { continue }
                try fileManager.copyItem(at: source, to: destination)
                copied.append(destination)
            }
        } catch {
            // Roll back partial copies; the legacy original stays untouched.
            for url in copied { try? fileManager.removeItem(at: url) }
            throw error
        }
        return true
    }

    @MainActor private static func makeAppContainer() -> Bootstrap {
        let legacyConfiguration = ModelConfiguration("EGOFocus",
                                                     schema: schema,
                                                     isStoredInMemoryOnly: false,
                                                     allowsSave: true,
                                                     groupContainer: .none,
                                                     cloudKitDatabase: .none)
        let legacyURL = legacyConfiguration.url
        let groupDirectory = AppGroup.containerURL()
        let location = chooseStoreLocation(groupDirectory: groupDirectory, legacyURL: legacyURL)

        if LaunchOptions.resetStore {
            removeStoreFiles(at: legacyURL)
            removeStoreFiles(at: location.url)
            SharedDataStore.appDefault()?.clearAll()
            UserDefaults.standard.removeObject(forKey: SettingsKey.dailyBriefEnabled)
            UserDefaults.standard.removeObject(forKey: SettingsKey.onboarded)
        }

        var notice: String?
        if case .appGroup(let groupStoreURL) = location {
            do {
                try copyLegacyStoreIfNeeded(legacyURL: legacyURL, groupStoreURL: groupStoreURL)
            } catch {
                notice = "تعذر نسخ بياناتك إلى حاوية App Group، فتم التشغيل على النسخة المحلية الأصلية دون حذف أي ملف. (\(error.localizedDescription))"
                return open(configuration: legacyConfiguration, notice: notice)
            }
        } else {
            if !LaunchOptions.isUITesting && !LaunchOptions.isRunningUnitTests {
                notice = "تعذر الوصول إلى App Group، فتم التشغيل على التخزين المحلي. قد لا تتحدث الودجت حتى يتوفر التوقيع الصحيح."
            }
        }

        let configuration = ModelConfiguration(schema: schema,
                                               url: location.url,
                                               allowsSave: true,
                                               cloudKitDatabase: .none)
        return open(configuration: configuration, notice: notice)
    }

    @MainActor private static func open(configuration: ModelConfiguration, notice: String?) -> Bootstrap {
        do {
            let container = try ModelContainer(for: schema,
                                               migrationPlan: EGOFocusMigrationPlan.self,
                                               configurations: [configuration])
            return Bootstrap(container: container, recoveryMessage: notice)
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
        return try ModelContainer(for: schema,
                                  migrationPlan: EGOFocusMigrationPlan.self,
                                  configurations: [configuration])
    }

    /// In-memory container — only for unit tests, previews and store recovery.
    static func makeInMemoryContainer() throws -> ModelContainer {
        let configuration = ModelConfiguration(schema: schema, isStoredInMemoryOnly: true, cloudKitDatabase: .none)
        return try ModelContainer(for: schema,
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
