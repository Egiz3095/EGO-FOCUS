import SwiftUI
import CoreSpotlight

enum AppTab: String, CaseIterable, Hashable {
    case home, focus, notes, calendar, settings

    var title: String {
        switch self {
        case .home: return "الرئيسية"
        case .focus: return "التركيز"
        case .notes: return "الملاحظات"
        case .calendar: return "التقويم"
        case .settings: return "الإعدادات"
        }
    }

    var icon: String {
        switch self {
        case .home: return "house.fill"
        case .focus: return "timer"
        case .notes: return "note.text"
        case .calendar: return "calendar"
        case .settings: return "gearshape.fill"
        }
    }
}

/// Request to open the task editor for a new task (optionally on a given date).
struct NewTaskRequest: Identifiable {
    let id = UUID()
    var date: Date?
}

struct RootView: View {
    @EnvironmentObject private var store: TaskStore
    @Environment(\.scenePhase) private var scenePhase
    @State private var selectedTab: AppTab = AppTab(rawValue: LaunchOptions.initialTab ?? "") ?? .home
    @State private var newTask: NewTaskRequest?
    @State private var showAssistant = false
    @State private var openedTask: TaskRecord?
    @AppStorage(SettingsKey.onboarded) private var onboarded = false
    @State private var showOnboarding = false
    @State private var recoveryMessage: String?

    var body: some View {
        TabView(selection: $selectedTab) {
            HomeView(onAdd: { newTask = NewTaskRequest(date: nil) },
                     onAssistant: { showAssistant = true })
                .tabItem { Label(AppTab.home.title, systemImage: AppTab.home.icon) }
                .tag(AppTab.home)

            FocusView()
                .tabItem { Label(AppTab.focus.title, systemImage: AppTab.focus.icon) }
                .tag(AppTab.focus)

            NotesView()
                .tabItem { Label(AppTab.notes.title, systemImage: AppTab.notes.icon) }
                .tag(AppTab.notes)

            CalendarView(onAdd: { date in newTask = NewTaskRequest(date: date) })
                .tabItem { Label(AppTab.calendar.title, systemImage: AppTab.calendar.icon) }
                .tag(AppTab.calendar)

            SettingsView()
                .tabItem { Label(AppTab.settings.title, systemImage: AppTab.settings.icon) }
                .tag(AppTab.settings)
        }
        .overlay(alignment: .bottom) { undoBar }
        .fullScreenCover(isPresented: $showOnboarding) {
            OnboardingView {
                onboarded = true
                showOnboarding = false
            }
        }
        .alert("وضع الاسترداد", isPresented: Binding(
            get: { recoveryMessage != nil }, set: { if !$0 { recoveryMessage = nil } })) {
            Button("فهمت", role: .cancel) {}
        } message: { Text(recoveryMessage ?? "") }
        .sheet(item: $newTask) { request in
            TaskEditorView(existingTask: nil, initialDate: request.date)
                .environmentObject(store)
        }
        .sheet(isPresented: $showAssistant) {
            AssistantView().environmentObject(store)
        }
        .sheet(item: $openedTask) { task in
            TaskEditorView(existingTask: task).environmentObject(store)
        }
        .onReceive(NotificationCenter.default.publisher(for: .egoOpenFocus)) { _ in
            open(.focus)
        }
        .onChange(of: store.focusRequestToken) { _, _ in
            selectedTab = .focus
        }
        .onReceive(NotificationCenter.default.publisher(for: .egoOpenTask)) { note in
            guard let id = note.object as? UUID else { return }
            open(.task(id))
        }
        .onOpenURL { url in
            if let link = SharedDeepLink(url: url) { open(link) }
        }
        .onContinueUserActivity(CSSearchableItemActionType) { activity in
            guard let identifier = activity.userInfo?[CSSearchableItemActivityIdentifier] as? String,
                  let link = SharedDeepLink(spotlightIdentifier: identifier) else { return }
            open(link)
        }
        .onChange(of: scenePhase) { _, phase in
            if phase == .active {
                store.processSharedInbox()
                store.reconcileFocusSession()
                store.refresh()
                store.syncNotifications()
            }
        }
        .onAppear {
            recoveryMessage = Persistence.recoveryMessage
            if !onboarded && !LaunchOptions.isUITesting && !LaunchOptions.isRunningUnitTests {
                if store.tasks.isEmpty && store.activeNotes.isEmpty {
                    showOnboarding = true
                } else {
                    onboarded = true // existing users are not onboarded again
                }
            }
            if LaunchOptions.openAssistant { showAssistant = true }
            if LaunchOptions.openEditor {
                if let first = store.pending.first { openedTask = first } else { newTask = NewTaskRequest(date: nil) }
            }
        }
    }

    private func open(_ link: SharedDeepLink) {
        store.processSharedInbox()
        store.refresh()
        switch link {
        case .today:
            selectedTab = .home
        case .focus:
            store.reconcileFocusSession()
            selectedTab = .focus
        case .task(let id):
            if let task = store.task(id: id) {
                selectedTab = .home
                openedTask = task
            }
        case .note(let id):
            selectedTab = .notes
            NotificationCenter.default.post(name: .egoOpenNote, object: id)
        }
    }
}


extension RootView {
    @ViewBuilder
    var undoBar: some View {
        if let snapshot = store.pendingUndo {
            HStack(spacing: 12) {
                Text("حُذفت «\(snapshot.title)»")
                    .font(.subheadline.weight(.medium))
                    .lineLimit(1)
                Spacer(minLength: 0)
                Button("تراجع") {
                    withAnimation { _ = store.undoDelete() }
                }
                .font(.subheadline.weight(.bold))
                .foregroundStyle(Brand.gold)
                .accessibilityIdentifier("undo.delete")
            }
            .padding(.horizontal, 16).padding(.vertical, 12)
            .background(Brand.charcoal, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
            .foregroundStyle(.white)
            .padding(.horizontal, 16)
            .padding(.bottom, 58)
            .transition(.move(edge: .bottom).combined(with: .opacity))
            .task(id: snapshot.id) {
                try? await Task.sleep(nanoseconds: 5_000_000_000)
                guard !Task.isCancelled else { return }
                withAnimation { store.dismissUndo() }
            }
        }
    }
}
