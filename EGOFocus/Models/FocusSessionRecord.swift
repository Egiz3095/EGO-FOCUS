import Foundation
import SwiftData

enum FocusSessionStatus: String, CaseIterable, Codable, Equatable {
    case running
    case paused
    case completed
    case cancelled

    var isActive: Bool { self == .running || self == .paused }
    var label: String {
        switch self {
        case .running: return "جارية"
        case .paused: return "متوقفة مؤقتًا"
        case .completed: return "مكتملة"
        case .cancelled: return "ملغاة"
        }
    }
}

/// One focus session. The task link is a plain optional UUID plus a title
/// snapshot (no relationship), so deleting the task never deletes history.
/// Truth is derived from dates, never from an in-memory timer: a running
/// session stores `runningSince`, a paused one folds elapsed time into
/// `accumulatedSeconds`. Relaunching the app therefore recovers exactly.
@Model
final class FocusSessionRecord {
    @Attribute(.unique) var id: UUID
    var taskID: UUID?
    var titleSnapshot: String
    var plannedSeconds: Int
    var startedAt: Date
    var accumulatedSeconds: Double
    var runningSince: Date?
    var endedAt: Date?
    var statusRaw: String
    var createdAt: Date
    var updatedAt: Date

    init(id: UUID = UUID(), taskID: UUID? = nil, titleSnapshot: String,
         plannedSeconds: Int, startedAt: Date,
         accumulatedSeconds: Double = 0, runningSince: Date? = nil,
         endedAt: Date? = nil, status: FocusSessionStatus = .running,
         createdAt: Date? = nil, updatedAt: Date? = nil) {
        self.id = id
        self.taskID = taskID
        self.titleSnapshot = titleSnapshot
        self.plannedSeconds = plannedSeconds
        self.startedAt = startedAt
        self.accumulatedSeconds = accumulatedSeconds
        self.runningSince = runningSince ?? (status == .running ? startedAt : nil)
        self.endedAt = endedAt
        self.statusRaw = status.rawValue
        self.createdAt = createdAt ?? startedAt
        self.updatedAt = updatedAt ?? startedAt
    }

    var status: FocusSessionStatus {
        get { FocusSessionStatus(rawValue: statusRaw) ?? .cancelled }
        set { statusRaw = newValue.rawValue }
    }

    var displayTitle: String {
        let trimmed = titleSnapshot.trimmingCharacters(in: .whitespacesAndNewlines)
        return trimmed.isEmpty ? "تركيز حر" : trimmed
    }

    func elapsedSeconds(now: Date) -> Double {
        FocusSessionLogic.elapsed(plannedSeconds: plannedSeconds,
                                  accumulatedSeconds: accumulatedSeconds,
                                  runningSince: runningSince, status: status, now: now)
    }

    func remainingSeconds(now: Date) -> Double {
        FocusSessionLogic.remaining(plannedSeconds: plannedSeconds,
                                    accumulatedSeconds: accumulatedSeconds,
                                    runningSince: runningSince, status: status, now: now)
    }

    func progress(now: Date) -> Double {
        FocusSessionLogic.progress(plannedSeconds: plannedSeconds,
                                   accumulatedSeconds: accumulatedSeconds,
                                   runningSince: runningSince, status: status, now: now)
    }
}

/// Pure session arithmetic and transitions (unit tested, no persistence).
enum FocusSessionLogic {
    static let minMinutes = 5
    static let maxMinutes = 180
    static let minuteStep = 5
    static let presetMinutes = [25, 50]

    static func clampedPlannedSeconds(minutes: Int) -> Int {
        let clamped = min(max(minutes, minMinutes), maxMinutes)
        let stepped = (clamped / minuteStep) * minuteStep
        return max(stepped, minMinutes) * 60
    }

    static func elapsed(plannedSeconds: Int, accumulatedSeconds: Double,
                        runningSince: Date?, status: FocusSessionStatus, now: Date) -> Double {
        var total = max(accumulatedSeconds, 0)
        if status == .running, let runningSince {
            total += max(now.timeIntervalSince(runningSince), 0)
        }
        return min(total, Double(max(plannedSeconds, 0)))
    }

    static func remaining(plannedSeconds: Int, accumulatedSeconds: Double,
                          runningSince: Date?, status: FocusSessionStatus, now: Date) -> Double {
        max(Double(max(plannedSeconds, 0)) - elapsed(plannedSeconds: plannedSeconds,
                                                     accumulatedSeconds: accumulatedSeconds,
                                                     runningSince: runningSince,
                                                     status: status, now: now), 0)
    }

    static func progress(plannedSeconds: Int, accumulatedSeconds: Double,
                         runningSince: Date?, status: FocusSessionStatus, now: Date) -> Double {
        guard plannedSeconds > 0 else { return 0 }
        return min(max(elapsed(plannedSeconds: plannedSeconds,
                               accumulatedSeconds: accumulatedSeconds,
                               runningSince: runningSince, status: status, now: now)
                       / Double(plannedSeconds), 0), 1)
    }

    /// Wall-clock moment a running session reaches its planned duration.
    static func endDate(plannedSeconds: Int, accumulatedSeconds: Double,
                        runningSince: Date?) -> Date? {
        guard let runningSince else { return nil }
        return runningSince.addingTimeInterval(max(Double(plannedSeconds) - accumulatedSeconds, 0))
    }

    static func isDue(plannedSeconds: Int, accumulatedSeconds: Double,
                      runningSince: Date?, status: FocusSessionStatus, now: Date) -> Bool {
        status == .running
            && elapsed(plannedSeconds: plannedSeconds, accumulatedSeconds: accumulatedSeconds,
                       runningSince: runningSince, status: status, now: now) >= Double(plannedSeconds)
    }

    @discardableResult
    static func pause(_ session: FocusSessionRecord, now: Date) -> Bool {
        guard session.status == .running else { return false }
        session.accumulatedSeconds = session.elapsedSeconds(now: now)
        session.runningSince = nil
        session.status = .paused
        session.updatedAt = now
        return true
    }

    @discardableResult
    static func resume(_ session: FocusSessionRecord, now: Date) -> Bool {
        guard session.status == .paused else { return false }
        session.runningSince = now
        session.status = .running
        session.updatedAt = now
        return true
    }

    /// Completes at the planned duration. `endedAt` is the true wall-clock
    /// end when auto-completing after the fact, otherwise `now`.
    @discardableResult
    static func complete(_ session: FocusSessionRecord, now: Date) -> Bool {
        guard session.status.isActive else { return false }
        if let end = endDate(plannedSeconds: session.plannedSeconds,
                             accumulatedSeconds: session.accumulatedSeconds,
                             runningSince: session.runningSince), end <= now {
            session.endedAt = end
        } else {
            session.endedAt = now
        }
        session.accumulatedSeconds = Double(session.plannedSeconds)
        session.runningSince = nil
        session.status = .completed
        session.updatedAt = now
        return true
    }

    /// Early finish / cancel: keeps the honestly elapsed time for reports.
    @discardableResult
    static func cancel(_ session: FocusSessionRecord, now: Date) -> Bool {
        guard session.status.isActive else { return false }
        session.accumulatedSeconds = session.elapsedSeconds(now: now)
        session.runningSince = nil
        session.endedAt = now
        session.status = .cancelled
        session.updatedAt = now
        return true
    }

    /// mm:ss (or h:mm:ss past an hour), Latin digits for the countdown.
    static func clockText(seconds: Double) -> String {
        let total = Int(seconds.rounded(.up))
        let hours = total / 3600
        let minutes = (total % 3600) / 60
        let secs = total % 60
        if hours > 0 { return String(format: "%d:%02d:%02d", hours, minutes, secs) }
        return String(format: "%02d:%02d", minutes, secs)
    }

    static func durationText(seconds: Double) -> String {
        let minutes = Int((seconds / 60).rounded())
        if minutes < 60 { return "\(minutes) دقيقة" }
        let hours = minutes / 60
        let rest = minutes % 60
        return rest == 0 ? "\(hours) ساعة" : "\(hours) ساعة و\(rest) دقيقة"
    }
}

struct FocusReport: Equatable {
    var todaySeconds: Double = 0
    var last7DaysSeconds: Double = 0
    var totalSeconds: Double = 0
    var completedCount: Int = 0
    /// Focus seconds per task id (title snapshot kept for deleted tasks).
    var perTask: [FocusTaskTotal] = []
}

struct FocusTaskTotal: Equatable, Identifiable {
    var taskID: UUID?
    var title: String
    var seconds: Double
    var id: String { taskID?.uuidString ?? "free-\(title)" }
}

enum FocusReportBuilder {
    /// Counts finished sessions (completed + cancelled with real elapsed
    /// time) by their end day; an active session contributes its elapsed
    /// time so far to today/total. Pure over value inputs for testing.
    struct Input: Equatable {
        var taskID: UUID?
        var title: String
        var status: FocusSessionStatus
        var elapsedSeconds: Double
        var endedAt: Date?
        var startedAt: Date
    }

    static func build(inputs: [Input], now: Date, calendar: Calendar) -> FocusReport {
        var report = FocusReport()
        let todayStart = calendar.startOfDay(for: now)
        let weekStart = calendar.date(byAdding: .day, value: -6, to: todayStart) ?? todayStart
        var totals: [String: FocusTaskTotal] = [:]

        for input in inputs where input.elapsedSeconds > 0 {
            let reference = input.endedAt ?? now
            report.totalSeconds += input.elapsedSeconds
            if reference >= todayStart { report.todaySeconds += input.elapsedSeconds }
            if reference >= weekStart { report.last7DaysSeconds += input.elapsedSeconds }
            if input.status == .completed { report.completedCount += 1 }
            let key = input.taskID?.uuidString ?? "free-\(input.title)"
            var entry = totals[key] ?? FocusTaskTotal(taskID: input.taskID,
                                                      title: input.title, seconds: 0)
            entry.seconds += input.elapsedSeconds
            totals[key] = entry
        }
        report.perTask = totals.values.sorted { $0.seconds > $1.seconds }
        return report
    }
}
