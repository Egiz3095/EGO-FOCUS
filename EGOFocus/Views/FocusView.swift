import SwiftUI

/// Focus tab: start a session (optionally on an open task), watch the
/// active countdown, and see focus-time reports. The countdown is derived
/// from stored dates; TimelineView only re-renders it each second.
struct FocusView: View {
    @EnvironmentObject private var store: TaskStore
    @State private var selectedTaskID: UUID?
    @State private var presetMinutes = 25
    @State private var customMinutes = 30
    @State private var confirmCancel = false
    @State private var confirmFinishEarly = false

    private var minutes: Int { presetMinutes == 0 ? customMinutes : presetMinutes }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    if let session = store.activeFocusSession {
                        activeCard(session)
                    } else {
                        startCard
                    }
                    reportSection
                    recentSection
                }
                .padding(.horizontal, 18)
                .padding(.vertical, 8)
                .padding(.bottom, 24)
            }
            .background(Brand.canvas.ignoresSafeArea())
            .navigationTitle("التركيز")
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    NavigationLink {
                        ReportsView()
                    } label: {
                        Image(systemName: "chart.bar.fill")
                    }
                    .accessibilityLabel("تقارير المهام")
                    .accessibilityIdentifier("focus.reports")
                }
            }
        }
        .onAppear {
            applyFocusRequest()
            store.reconcileFocusSession()
        }
        .onChange(of: store.focusRequestToken) { _, _ in applyFocusRequest() }
        .task(id: store.activeFocusSession.map { "\($0.id)-\($0.statusRaw)" }) {
            // Auto-complete in place when the planned duration is reached.
            while let session = store.activeFocusSession, session.status == .running {
                if session.remainingSeconds(now: store.now) <= 0 {
                    store.reconcileFocusSession()
                    break
                }
                try? await Task.sleep(nanoseconds: 1_000_000_000)
                if Task.isCancelled { break }
            }
        }
        .confirmationDialog("إلغاء جلسة التركيز؟", isPresented: $confirmCancel,
                            titleVisibility: .visible) {
            Button("إلغاء الجلسة", role: .destructive) { store.cancelFocusSession() }
            Button("متابعة التركيز", role: .cancel) {}
        } message: {
            Text("سيُحفظ الوقت الذي ركزته فعلًا في التقارير.")
        }
        .confirmationDialog("إنهاء الجلسة قبل وقتها؟", isPresented: $confirmFinishEarly,
                            titleVisibility: .visible) {
            Button("إنهاء الآن") { store.completeFocusSession() }
            Button("متابعة التركيز", role: .cancel) {}
        } message: {
            Text("سيُسجل الوقت الفعلي فقط، ولن تُحسب الجلسة مكتملة بالكامل.")
        }
    }

    private func applyFocusRequest() {
        if let id = store.focusRequestTaskID,
           store.pending.contains(where: { $0.id == id }) {
            selectedTaskID = id
        }
    }

    // MARK: Start

    private var startCard: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text("جلسة تركيز جديدة").font(.headline)
            Picker("المهمة", selection: $selectedTaskID) {
                Text("تركيز حر").tag(UUID?.none)
                ForEach(store.pending) { task in
                    Text(task.title).tag(UUID?.some(task.id))
                }
            }
            .accessibilityIdentifier("focus.taskPicker")

            Picker("المدة", selection: $presetMinutes) {
                Text("25 دقيقة").tag(25)
                Text("50 دقيقة").tag(50)
                Text("مخصصة").tag(0)
            }
            .pickerStyle(.segmented)
            .accessibilityIdentifier("focus.duration")

            if presetMinutes == 0 {
                Stepper("المدة: \(customMinutes) دقيقة",
                        value: $customMinutes,
                        in: FocusSessionLogic.minMinutes...FocusSessionLogic.maxMinutes,
                        step: FocusSessionLogic.minuteStep)
                    .accessibilityIdentifier("focus.customDuration")
            }

            Button {
                let task = store.pending.first { $0.id == selectedTaskID }
                _ = store.startFocusSession(task: task, minutes: minutes)
            } label: {
                Label("ابدأ التركيز \(minutes) دقيقة", systemImage: "timer")
                    .font(.headline)
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 6)
            }
            .buttonStyle(.borderedProminent)
            .buttonBorderShape(.roundedRectangle(radius: 14))
            .accessibilityIdentifier("focus.start")
        }
        .card()
    }

    // MARK: Active session

    private func activeCard(_ session: FocusSessionRecord) -> some View {
        TimelineView(.periodic(from: .now, by: 1)) { context in
            let now = context.date
            let remaining = session.remainingSeconds(now: now)
            VStack(spacing: 14) {
                Text(session.displayTitle)
                    .font(.headline)
                    .multilineTextAlignment(.center)
                    .lineLimit(2)
                ZStack {
                    ProgressRing(progress: session.progress(now: now), lineWidth: 12,
                                 tint: Brand.accent, track: Brand.accent.opacity(0.15))
                        .frame(width: 190, height: 190)
                    VStack(spacing: 2) {
                        Text(FocusSessionLogic.clockText(seconds: remaining))
                            .font(.system(.largeTitle, design: .rounded).weight(.bold).monospacedDigit())
                            .accessibilityLabel("المتبقي \(FocusSessionLogic.durationText(seconds: remaining))")
                        Text(session.status == .paused ? "متوقفة مؤقتًا" : "متبقية")
                            .font(.subheadline)
                            .foregroundStyle(.secondary)
                    }
                }
                .accessibilityElement(children: .combine)
                .accessibilityIdentifier("focus.countdown")

                HStack(spacing: 12) {
                    if session.status == .running {
                        Button {
                            store.pauseFocusSession()
                        } label: {
                            Label("إيقاف مؤقت", systemImage: "pause.fill")
                                .frame(maxWidth: .infinity)
                        }
                        .buttonStyle(.bordered)
                        .accessibilityIdentifier("focus.pause")
                    } else {
                        Button {
                            store.resumeFocusSession()
                        } label: {
                            Label("استئناف", systemImage: "play.fill")
                                .frame(maxWidth: .infinity)
                        }
                        .buttonStyle(.borderedProminent)
                        .accessibilityIdentifier("focus.resume")
                    }
                    Button {
                        if remaining > 0 { confirmFinishEarly = true }
                        else { store.completeFocusSession() }
                    } label: {
                        Label("إنهاء", systemImage: "checkmark")
                            .frame(maxWidth: .infinity)
                    }
                    .buttonStyle(.bordered)
                    .accessibilityIdentifier("focus.finish")
                }
                Button("إلغاء الجلسة", role: .destructive) { confirmCancel = true }
                    .font(.subheadline)
                    .accessibilityIdentifier("focus.cancel")
            }
            .frame(maxWidth: .infinity)
            .card(padding: 18)
        }
    }

    // MARK: Reports

    private var reportSection: some View {
        let report = store.focusReport()
        return VStack(alignment: .leading, spacing: 12) {
            SectionHeader(title: "وقت التركيز")
            LazyVGrid(columns: [GridItem(.flexible(), spacing: 12),
                                GridItem(.flexible(), spacing: 12)], spacing: 12) {
                StatTile(title: "اليوم",
                         value: FocusSessionLogic.durationText(seconds: report.todaySeconds),
                         icon: "sun.max.fill", tint: Brand.accent)
                StatTile(title: "آخر 7 أيام",
                         value: FocusSessionLogic.durationText(seconds: report.last7DaysSeconds),
                         icon: "calendar", tint: .blue)
                StatTile(title: "الإجمالي",
                         value: FocusSessionLogic.durationText(seconds: report.totalSeconds),
                         icon: "timer", tint: Brand.gold)
                StatTile(title: "جلسات مكتملة", value: "\(report.completedCount)",
                         icon: "checkmark.circle.fill", tint: .green)
            }
            if !report.perTask.isEmpty {
                VStack(alignment: .leading, spacing: 8) {
                    Text("حسب المهمة").font(.headline)
                    ForEach(report.perTask.prefix(5)) { entry in
                        HStack {
                            Text(entry.title).lineLimit(1)
                            Spacer()
                            Text(FocusSessionLogic.durationText(seconds: entry.seconds))
                                .foregroundStyle(.secondary)
                                .monospacedDigit()
                        }
                        .font(.subheadline)
                    }
                }
                .card()
            }
        }
    }

    private var recentSection: some View {
        VStack(alignment: .leading, spacing: 12) {
            SectionHeader(title: "آخر الجلسات")
            if store.recentFocusSessions.isEmpty {
                EmptyStateCard(icon: "timer",
                               title: "لا جلسات بعد",
                               message: "ابدأ أول جلسة تركيز، وستظهر هنا مع تقارير وقتك.")
            } else {
                ForEach(store.recentFocusSessions.prefix(10)) { session in
                    HStack(spacing: 12) {
                        Image(systemName: session.status == .completed
                              ? "checkmark.circle.fill" : "xmark.circle")
                            .foregroundStyle(session.status == .completed ? Brand.accent : .secondary)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(session.displayTitle).font(.subheadline.weight(.semibold)).lineLimit(1)
                            Text("\(AppFormat.dateTimeShort(session.endedAt ?? session.startedAt)) · \(session.status.label)")
                                .font(.caption).foregroundStyle(.secondary)
                        }
                        Spacer()
                        Text(FocusSessionLogic.durationText(
                            seconds: session.elapsedSeconds(now: store.now)))
                            .font(.subheadline.monospacedDigit())
                            .foregroundStyle(.secondary)
                    }
                    .card(padding: 12)
                    .accessibilityElement(children: .combine)
                }
            }
        }
    }
}
