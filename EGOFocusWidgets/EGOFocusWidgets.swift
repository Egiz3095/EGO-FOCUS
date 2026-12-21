import SwiftUI
import WidgetKit
import AppIntents
import ActivityKit

/// Interactive completion from the widget. The extension does not write the
/// SwiftData store: it queues the completion in the App Group and the app
/// applies it on next launch/foreground. The widget hides the task at once.
struct CompleteTaskFromWidgetIntent: AppIntent {
    static var title: LocalizedStringResource = "إكمال مهمة"

    @Parameter(title: "معرف المهمة")
    var taskID: String

    init() { self.taskID = "" }
    init(taskID: UUID) { self.taskID = taskID.uuidString }

    func perform() async throws -> some IntentResult {
        if let id = UUID(uuidString: taskID), let store = SharedDataStore.groupOnly() {
            store.enqueueCompletion(PendingCompletion(taskID: id))
        }
        WidgetCenter.shared.reloadAllTimelines()
        return .result()
    }
}

struct TodayEntry: TimelineEntry {
    var date: Date
    var snapshot: WidgetSnapshot
}

struct TodayProvider: TimelineProvider {
    func placeholder(in context: Context) -> TodayEntry {
        TodayEntry(date: .now, snapshot: WidgetSnapshot(
            generatedAt: .now, todayCount: 2, overdueCount: 1,
            tasks: [WidgetTaskSnapshot(id: UUID(), title: "مراجعة الفواتير",
                                       dueDate: .now, isOverdue: false, priorityRank: 2)]))
    }

    func getSnapshot(in context: Context, completion: @escaping (TodayEntry) -> Void) {
        completion(TodayEntry(date: .now, snapshot: currentSnapshot()))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<TodayEntry>) -> Void) {
        let now = Date.now
        let entry = TodayEntry(date: now, snapshot: currentSnapshot())
        // Refresh at least every 30 minutes; the app also reloads timelines
        // after every change.
        let next = Calendar.current.date(byAdding: .minute, value: 30, to: now) ?? now.addingTimeInterval(1800)
        completion(Timeline(entries: [entry], policy: .after(next)))
    }

    private func currentSnapshot() -> WidgetSnapshot {
        guard let store = SharedDataStore.groupOnly() else { return .empty }
        let queued = Set(store.readCompletions().map(\.taskID))
        return WidgetSnapshotBuilder.filteringQueued(store.readSnapshot(), queuedTaskIDs: queued)
    }
}

struct TodayWidgetView: View {
    @Environment(\.widgetFamily) private var family
    var entry: TodayEntry

    private var snapshot: WidgetSnapshot { entry.snapshot }

    var body: some View {
        Group {
            switch family {
            case .accessoryCircular:
                ZStack {
                    Circle().stroke(Color.teal.opacity(0.35), lineWidth: 5)
                    VStack(spacing: 0) {
                        Text("\(snapshot.todayCount + snapshot.overdueCount)")
                            .font(.headline.bold())
                        Image(systemName: "checkmark")
                            .font(.caption2)
                    }
                }
                .widgetURL(SharedDeepLink.today.url)
            case .accessoryInline:
                Text("EGO FOCUS: \(snapshot.todayCount) اليوم · \(snapshot.overdueCount) متأخرة")
                    .widgetURL(SharedDeepLink.today.url)
            case .accessoryRectangular:
                VStack(alignment: .leading, spacing: 2) {
                    Text("مهام اليوم \(snapshot.todayCount) · متأخرة \(snapshot.overdueCount)")
                        .font(.caption.bold())
                    if let first = snapshot.tasks.first {
                        Text(first.title).font(.caption).lineLimit(1)
                    } else {
                        Text("لا مهام مفتوحة").font(.caption)
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .widgetURL(SharedDeepLink.today.url)
            default:
                homeScreenView
            }
        }
        .containerBackground(.clear, for: .widget)
        .environment(\.layoutDirection, .rightToLeft)
        .environment(\.locale, Locale(identifier: "ar@numbers=latn"))
    }

    private var homeScreenView: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack {
                Text("EGO FOCUS").font(.caption.bold()).foregroundStyle(.teal)
                Spacer()
                Text("اليوم \(snapshot.todayCount)")
                    .font(.caption2).foregroundStyle(.secondary)
                if snapshot.overdueCount > 0 {
                    Text("متأخرة \(snapshot.overdueCount)")
                        .font(.caption2.bold()).foregroundStyle(.red)
                }
            }
            if snapshot.tasks.isEmpty {
                Spacer()
                Text("لا مهام مفتوحة. أحسنت.")
                    .font(.subheadline).foregroundStyle(.secondary)
                Spacer()
            } else {
                ForEach(snapshot.tasks.prefix(family == .systemSmall ? 2 : 4)) { task in
                    HStack(spacing: 8) {
                        Button(intent: CompleteTaskFromWidgetIntent(taskID: task.id)) {
                            Image(systemName: "circle")
                                .foregroundStyle(task.isOverdue ? .red : .teal)
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel("إكمال \(task.title)")
                        Link(destination: SharedDeepLink.task(task.id).url) {
                            HStack(spacing: 4) {
                                Text(task.title)
                                    .font(.subheadline)
                                    .lineLimit(1)
                                    .foregroundStyle(.primary)
                                Spacer(minLength: 0)
                                Text(task.dueDate, style: .time)
                                    .font(.caption2)
                                    .foregroundStyle(task.isOverdue ? .red : .secondary)
                            }
                        }
                    }
                }
                Spacer(minLength: 0)
            }
        }
        .padding(12)
        .widgetURL(SharedDeepLink.today.url)
        .containerBackground(.background, for: .widget)
    }
}

struct EGOFocusTodayWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "EGOFocusTodayWidget", provider: TodayProvider()) { entry in
            TodayWidgetView(entry: entry)
        }
        .configurationDisplayName("مهام اليوم")
        .description("مهام اليوم والمتأخرة، مع إكمال سريع من الودجت.")
        .supportedFamilies([.systemSmall, .systemMedium,
                            .accessoryCircular, .accessoryRectangular, .accessoryInline])
    }
}

// MARK: - Focus Live Activity

struct FocusLiveActivityView: View {
    let context: ActivityViewContext<FocusActivityAttributes>

    var body: some View {
        HStack(spacing: 12) {
            Image(systemName: context.state.isPaused ? "pause.circle.fill" : "timer")
                .font(.title2)
                .foregroundStyle(.teal)
            VStack(alignment: .leading, spacing: 3) {
                Text(context.attributes.title)
                    .font(.headline)
                    .lineLimit(1)
                Text(context.state.isPaused ? "تركيز متوقف مؤقتًا" : "جلسة تركيز جارية")
                    .font(.caption)
                    .foregroundStyle(.secondary)
                if !context.state.isPaused,
                   let start = context.state.timerStart, let end = context.state.timerEnd {
                    ProgressView(timerInterval: start...end, countsDown: true)
                        .tint(.teal)
                } else {
                    ProgressView(value: context.state.progress)
                        .tint(.teal)
                }
            }
            Spacer(minLength: 0)
            countdown
                .font(.title3.weight(.bold).monospacedDigit())
        }
        .padding(14)
        .environment(\.layoutDirection, .rightToLeft)
        .environment(\.locale, Locale(identifier: "ar@numbers=latn"))
    }

    @ViewBuilder private var countdown: some View {
        if !context.state.isPaused,
           let start = context.state.timerStart, let end = context.state.timerEnd {
            Text(timerInterval: start...end, countsDown: true)
        } else {
            Text(context.state.remainingClockText)
        }
    }
}

struct FocusLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: FocusActivityAttributes.self) { context in
            FocusLiveActivityView(context: context)
                .activityBackgroundTint(Color.black.opacity(0.85))
                .activitySystemActionForegroundColor(.teal)
                .widgetURL(SharedDeepLink.focus.url)
        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    Image(systemName: context.state.isPaused ? "pause.circle.fill" : "timer")
                        .foregroundStyle(.teal)
                }
                DynamicIslandExpandedRegion(.center) {
                    Text(context.attributes.title)
                        .font(.headline)
                        .lineLimit(1)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    islandCountdown(context)
                        .font(.headline.monospacedDigit())
                        .foregroundStyle(.teal)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    if !context.state.isPaused,
                       let start = context.state.timerStart, let end = context.state.timerEnd {
                        ProgressView(timerInterval: start...end, countsDown: true)
                            .tint(.teal)
                    } else {
                        ProgressView(value: context.state.progress)
                            .tint(.teal)
                    }
                }
            } compactLeading: {
                Image(systemName: context.state.isPaused ? "pause.fill" : "timer")
                    .foregroundStyle(.teal)
            } compactTrailing: {
                islandCountdown(context)
                    .font(.caption.weight(.bold).monospacedDigit())
                    .foregroundStyle(.teal)
            } minimal: {
                Image(systemName: context.state.isPaused ? "pause.fill" : "timer")
                    .foregroundStyle(.teal)
            }
            .widgetURL(SharedDeepLink.focus.url)
            .keylineTint(.teal)
        }
    }

    @ViewBuilder
    private func islandCountdown(_ context: ActivityViewContext<FocusActivityAttributes>) -> some View {
        if !context.state.isPaused,
           let start = context.state.timerStart, let end = context.state.timerEnd {
            Text(timerInterval: start...end, countsDown: true)
        } else {
            Text(context.state.remainingClockText)
        }
    }
}

@main
struct EGOFocusWidgets: WidgetBundle {
    var body: some Widget {
        EGOFocusTodayWidget()
        FocusLiveActivity()
    }
}
