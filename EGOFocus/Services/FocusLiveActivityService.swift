import Foundation
import ActivityKit

/// Starts/updates/ends the focus Live Activity. Every failure is swallowed:
/// the session itself lives in SwiftData and works without the activity
/// (disabled in Settings, unsupported device, request refused).
@MainActor
enum FocusLiveActivityService {
    static var isAvailable: Bool {
        ActivityAuthorizationInfo().areActivitiesEnabled
    }

    static func sync(session: FocusSessionRecord, now: Date) {
        guard session.status.isActive else {
            end(sessionID: session.id)
            return
        }
        let state = contentState(session: session, now: now)
        if let activity = activity(for: session.id) {
            let stale = state.timerEnd
            Task {
                await activity.update(ActivityContent(state: state, staleDate: stale))
            }
            return
        }
        guard isAvailable else { return }
        let attributes = FocusActivityAttributes(sessionID: session.id,
                                                 title: session.displayTitle)
        do {
            _ = try Activity.request(
                attributes: attributes,
                content: ActivityContent(state: state, staleDate: state.timerEnd),
                pushType: nil)
        } catch {
            // Graceful: in-app session and end notification still work.
        }
    }

    static func end(sessionID: UUID) {
        for activity in Activity<FocusActivityAttributes>.activities
        where activity.attributes.sessionID == sessionID {
            Task {
                await activity.end(nil, dismissalPolicy: .immediate)
            }
        }
    }

    /// Ends activities whose session is no longer active (e.g. completed
    /// while the app was closed, or restored from a backup without it).
    static func endStale(activeSessionID: UUID?) {
        for activity in Activity<FocusActivityAttributes>.activities
        where activity.attributes.sessionID != activeSessionID {
            Task {
                await activity.end(nil, dismissalPolicy: .immediate)
            }
        }
    }

    private static func activity(for sessionID: UUID) -> Activity<FocusActivityAttributes>? {
        Activity<FocusActivityAttributes>.activities.first {
            $0.attributes.sessionID == sessionID
        }
    }

    static func contentState(session: FocusSessionRecord, now: Date)
        -> FocusActivityAttributes.ContentState {
        let remaining = session.remainingSeconds(now: now)
        if session.status == .paused {
            return .paused(plannedSeconds: session.plannedSeconds,
                           remainingSeconds: remaining)
        }
        return .running(plannedSeconds: session.plannedSeconds,
                        remainingSeconds: remaining, now: now)
    }
}
