import Foundation
import ActivityKit

/// Live Activity for a running/paused focus session. Defined in Shared so
/// the app (which starts/updates/ends it) and the widget extension (which
/// renders it) agree on the type. No push updates in this phase: the
/// countdown is rendered by the system from `timerStart...timerEnd`.
struct FocusActivityAttributes: ActivityAttributes {
    struct ContentState: Codable, Hashable {
        /// "running" or "paused" (FocusSessionStatus raw values).
        var statusRaw: String
        var plannedSeconds: Int
        /// Remaining seconds at the moment of this state (paused display,
        /// progress). While running the live countdown uses the timer range.
        var remainingSeconds: Int
        /// Timer range for Text(timerInterval:) while running; nil paused.
        var timerStart: Date?
        var timerEnd: Date?

        var isPaused: Bool { statusRaw == "paused" }

        var progress: Double {
            guard plannedSeconds > 0 else { return 0 }
            let done = Double(plannedSeconds - remainingSeconds)
            return min(max(done / Double(plannedSeconds), 0), 1)
        }

        static func running(plannedSeconds: Int, remainingSeconds: Double,
                            now: Date) -> ContentState {
            let remaining = max(remainingSeconds, 0)
            let elapsed = max(Double(plannedSeconds) - remaining, 0)
            return ContentState(statusRaw: "running",
                                plannedSeconds: plannedSeconds,
                                remainingSeconds: Int(remaining.rounded()),
                                timerStart: now.addingTimeInterval(-elapsed),
                                timerEnd: now.addingTimeInterval(remaining))
        }

        static func paused(plannedSeconds: Int, remainingSeconds: Double) -> ContentState {
            ContentState(statusRaw: "paused",
                         plannedSeconds: plannedSeconds,
                         remainingSeconds: Int(max(remainingSeconds, 0).rounded()),
                         timerStart: nil, timerEnd: nil)
        }

        var remainingClockText: String {
            let total = max(remainingSeconds, 0)
            let hours = total / 3600
            let minutes = (total % 3600) / 60
            let seconds = total % 60
            if hours > 0 { return String(format: "%d:%02d:%02d", hours, minutes, seconds) }
            return String(format: "%02d:%02d", minutes, seconds)
        }
    }

    var sessionID: UUID
    var title: String
}
