import SwiftUI
import UIKit

struct NotesView: View {
    @EnvironmentObject private var store: TaskStore
    @State private var search = ""
    @State private var selectedFolderID: UUID?
    @State private var editingNote: NoteRecord?
    @State private var showTrash = false
    @State private var showFolders = false

    private var filtered: [NoteRecord] {
        let query = search.trimmingCharacters(in: .whitespaces)
        return store.activeNotes.filter { note in
            if let selectedFolderID, note.folder?.id != selectedFolderID { return false }
            guard !query.isEmpty else { return true }
            return note.title.localizedCaseInsensitiveContains(query) ||
                   note.body.localizedCaseInsensitiveContains(query)
        }
    }

    private struct NoteGroup: Identifiable {
        var title: String
        var notes: [NoteRecord]
        var id: String { title }
    }

    private var groups: [NoteGroup] {
        let calendar = AppCalendar.calendar
        let today = calendar.startOfDay(for: store.now)
        let weekAgo = calendar.date(byAdding: .day, value: -6, to: today) ?? today
        let monthAgo = calendar.date(byAdding: .day, value: -29, to: today) ?? today
        let pinned = filtered.filter(\.isPinned)
        let rest = filtered.filter { !$0.isPinned }
        let sections = [
            NoteGroup(title: "مثبتة", notes: pinned),
            NoteGroup(title: "اليوم", notes: rest.filter { $0.updatedAt >= today }),
            NoteGroup(title: "هذا الأسبوع",
                      notes: rest.filter { $0.updatedAt >= weekAgo && $0.updatedAt < today }),
            NoteGroup(title: "هذا الشهر",
                      notes: rest.filter { $0.updatedAt >= monthAgo && $0.updatedAt < weekAgo }),
            NoteGroup(title: "أقدم", notes: rest.filter { $0.updatedAt < monthAgo })
        ]
        return sections.filter { !$0.notes.isEmpty }
    }

    var body: some View {
        NavigationStack {
            List {
                folderChips
                    .listRowBackground(Color.clear)
                    .listRowSeparator(.hidden)
                    .listRowInsets(EdgeInsets(top: 4, leading: 0, bottom: 4, trailing: 0))

                if filtered.isEmpty {
                    EmptyStateCard(icon: "note.text",
                                   title: search.isEmpty ? "لا ملاحظات بعد" : "لا نتائج",
                                   message: search.isEmpty
                                       ? "أنشئ ملاحظة أو ابدأ من قالب جاهز."
                                       : "جرّب كلمة بحث أخرى أو غيّر المجلد.")
                        .listRowBackground(Color.clear)
                        .listRowSeparator(.hidden)
                        .listRowInsets(EdgeInsets(top: 8, leading: 0, bottom: 8, trailing: 0))
                }

                ForEach(groups) { group in
                    Section(group.title) {
                        ForEach(group.notes) { note in
                            NoteRow(note: note) { editingNote = note }
                                .listRowBackground(Color.clear)
                                .listRowSeparator(.hidden)
                                .listRowInsets(EdgeInsets(top: 5, leading: 0, bottom: 5, trailing: 0))
                                .swipeActions(edge: .leading) {
                                    Button { store.togglePin(note) } label: {
                                        Label(note.isPinned ? "إلغاء التثبيت" : "تثبيت",
                                              systemImage: note.isPinned ? "pin.slash" : "pin")
                                    }
                                    .tint(Brand.gold)
                                }
                                .swipeActions(edge: .trailing) {
                                    Button(role: .destructive) { store.trashNote(note) } label: {
                                        Label("حذف", systemImage: "trash")
                                    }
                                }
                        }
                    }
                }
            }
            .listStyle(.plain)
            .padding(.horizontal, 16)
            .background(Brand.canvas.ignoresSafeArea())
            .scrollContentBackground(.hidden)
            .searchable(text: $search, prompt: "ابحث في الملاحظات")
            .navigationTitle("الملاحظات")
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Menu {
                        Button { showFolders = true } label: { Label("المجلدات", systemImage: "folder") }
                        Button { showTrash = true } label: {
                            Label("المحذوفات (\(store.trashedNotes.count))", systemImage: "trash")
                        }
                    } label: {
                        Image(systemName: "ellipsis.circle")
                    }
                    .accessibilityLabel("خيارات الملاحظات")
                }
                ToolbarItem(placement: .topBarTrailing) {
                    Menu {
                        ForEach(NoteTemplate.allCases) { template in
                            Button {
                                editingNote = store.createNote(
                                    template: template,
                                    folder: store.noteFolders.first { $0.id == selectedFolderID })
                            } label: {
                                Label(template.name, systemImage: template.symbol)
                            }
                        }
                    } label: {
                        Image(systemName: "square.and.pencil")
                    }
                    .accessibilityLabel("ملاحظة جديدة")
                    .accessibilityIdentifier("notes.new")
                }
            }
            .sheet(item: $editingNote) { note in
                NoteEditorView(note: note).environmentObject(store)
            }
            .sheet(isPresented: $showTrash) {
                NoteTrashView().environmentObject(store)
            }
            .sheet(isPresented: $showFolders) {
                NoteFoldersView().environmentObject(store)
            }
            .onAppear { store.ensureDefaultNoteFolders() }
            .onReceive(NotificationCenter.default.publisher(for: .egoOpenNote)) { notification in
                guard let id = notification.object as? UUID else { return }
                store.refresh()
                if let note = store.activeNotes.first(where: { $0.id == id }) {
                    editingNote = note
                }
            }
        }
    }

    private var folderChips: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                chip(title: "الكل", color: Brand.accent, selected: selectedFolderID == nil) {
                    selectedFolderID = nil
                }
                ForEach(store.noteFolders) { folder in
                    chip(title: folder.name, color: Brand.color(hex: folder.colorHex),
                         selected: selectedFolderID == folder.id) {
                        selectedFolderID = folder.id
                    }
                }
            }
            .padding(.vertical, 2)
        }
    }

    private func chip(title: String, color: Color, selected: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(spacing: 6) {
                Circle().fill(color).frame(width: 8, height: 8)
                Text(title).font(.subheadline.weight(selected ? .bold : .medium))
            }
            .padding(.horizontal, 12).padding(.vertical, 7)
            .background(selected ? color.opacity(0.16) : Brand.card, in: Capsule())
            .overlay(Capsule().stroke(selected ? color : Color.clear, lineWidth: 1))
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(selected ? .isSelected : [])
    }
}

private struct NoteRow: View {
    @EnvironmentObject private var store: TaskStore
    let note: NoteRecord
    var onEdit: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 5) {
            HStack(spacing: 6) {
                if note.isPinned {
                    Image(systemName: "pin.fill").foregroundStyle(Brand.gold)
                        .accessibilityLabel("مثبتة")
                }
                Text(note.displayTitle)
                    .font(.body.weight(.semibold))
                    .lineLimit(1)
                Spacer(minLength: 0)
                Text(AppFormat.shortDay(note.updatedAt))
                    .font(.caption).foregroundStyle(.secondary)
            }
            if !note.preview.isEmpty {
                Text(note.preview)
                    .font(.footnote).foregroundStyle(.secondary)
                    .lineLimit(2)
            }
            if let folder = note.folder {
                Label(folder.name, systemImage: "folder")
                    .font(.caption)
                    .foregroundStyle(Brand.color(hex: folder.colorHex))
            }
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Brand.card, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        .contentShape(RoundedRectangle(cornerRadius: 16))
        .onTapGesture { onEdit() }
        .contextMenu {
            Button { store.togglePin(note) } label: {
                Label(note.isPinned ? "إلغاء التثبيت" : "تثبيت",
                      systemImage: note.isPinned ? "pin.slash" : "pin")
            }
            Button { UIPasteboard.general.string = note.shareText } label: {
                Label("نسخ النص", systemImage: "doc.on.doc")
            }
            ShareLink(item: note.shareText) { Label("مشاركة", systemImage: "square.and.arrow.up") }
            Button(role: .destructive) { store.trashNote(note) } label: {
                Label("نقل للمحذوفات", systemImage: "trash")
            }
        }
    }
}

struct NoteEditorView: View {
    @EnvironmentObject private var store: TaskStore
    @Environment(\.dismiss) private var dismiss
    let note: NoteRecord

    @State private var title: String
    @State private var bodyText: String
    @State private var message: String?
    @State private var confirmTrash = false

    init(note: NoteRecord) {
        self.note = note
        _title = State(initialValue: note.title)
        _bodyText = State(initialValue: note.body)
    }

    var body: some View {
        NavigationStack {
            VStack(alignment: .leading, spacing: 12) {
                TextField("العنوان", text: $title, axis: .vertical)
                    .font(.title2.weight(.bold))
                    .accessibilityIdentifier("note.title")
                TextEditor(text: $bodyText)
                    .font(.body)
                    .scrollContentBackground(.hidden)
                    .accessibilityIdentifier("note.body")
                Text("يُحفظ تلقائيًا على هذا الآيفون · آخر تعديل \(AppFormat.dateTimeShort(note.updatedAt))")
                    .font(.caption).foregroundStyle(.secondary)
            }
            .padding(.horizontal, 18)
            .padding(.top, 10)
            .background(Brand.canvas.ignoresSafeArea())
            .navigationTitle("ملاحظة")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("إغلاق") { save(); dismiss() }
                }
                ToolbarItem(placement: .topBarTrailing) {
                    Menu {
                        Button { store.togglePin(note) } label: {
                            Label(note.isPinned ? "إلغاء التثبيت" : "تثبيت في الأعلى",
                                  systemImage: note.isPinned ? "pin.slash" : "pin")
                        }
                        Menu {
                            Button("بدون مجلد") { store.moveNote(note, to: nil) }
                            ForEach(store.noteFolders) { folder in
                                Button(folder.name) { store.moveNote(note, to: folder) }
                            }
                        } label: { Label("نقل إلى مجلد", systemImage: "folder") }
                        Button {
                            save()
                            if store.convertNoteToTask(note) != nil {
                                message = "أُنشئت مهمة مرتبطة بهذه الملاحظة."
                            }
                        } label: { Label("تحويل إلى مهمة", systemImage: "checkmark.circle") }
                        Button { UIPasteboard.general.string = shareText } label: {
                            Label("نسخ النص", systemImage: "doc.on.doc")
                        }
                        ShareLink(item: shareText) {
                            Label("مشاركة", systemImage: "square.and.arrow.up")
                        }
                        Divider()
                        Button(role: .destructive) { confirmTrash = true } label: {
                            Label("نقل للمحذوفات", systemImage: "trash")
                        }
                    } label: {
                        Image(systemName: "ellipsis.circle")
                    }
                    .accessibilityLabel("خيارات الملاحظة")
                }
            }
            .confirmationDialog("نقل هذه الملاحظة إلى المحذوفات؟",
                                isPresented: $confirmTrash, titleVisibility: .visible) {
                Button("نقل للمحذوفات", role: .destructive) {
                    store.trashNote(note)
                    dismiss()
                }
                Button("إلغاء", role: .cancel) {}
            }
            .alert("EGO FOCUS", isPresented: Binding(
                get: { message != nil }, set: { if !$0 { message = nil } })) {
                Button("حسنًا", role: .cancel) {}
            } message: { Text(message ?? "") }
            .task(id: "\(title)\u{1}\(bodyText)") {
                try? await Task.sleep(nanoseconds: 600_000_000)
                guard !Task.isCancelled else { return }
                save()
            }
            .onDisappear {
                save()
                // Discard a brand-new note that was left completely empty.
                if note.isEmpty && note.deletedAt == nil {
                    store.deleteNotePermanently(note)
                }
            }
        }
    }

    private var shareText: String {
        let heading = title.trimmingCharacters(in: .whitespacesAndNewlines)
        let text = bodyText.trimmingCharacters(in: .whitespacesAndNewlines)
        if heading.isEmpty { return text }
        return text.isEmpty ? heading : "\(heading)\n\n\(text)"
    }

    private func save() {
        store.updateNote(note, title: title, body: bodyText)
    }
}

private struct NoteTrashView: View {
    @EnvironmentObject private var store: TaskStore
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            List {
                if store.trashedNotes.isEmpty {
                    EmptyStateCard(icon: "trash", title: "المحذوفات فارغة",
                                   message: "الملاحظات المحذوفة تظهر هنا قبل حذفها نهائيًا.")
                        .listRowBackground(Color.clear)
                }
                ForEach(store.trashedNotes) { note in
                    VStack(alignment: .leading, spacing: 4) {
                        Text(note.displayTitle).font(.body.weight(.semibold)).lineLimit(1)
                        if !note.preview.isEmpty {
                            Text(note.preview).font(.footnote).foregroundStyle(.secondary).lineLimit(2)
                        }
                    }
                    .swipeActions(edge: .leading) {
                        Button { store.restoreNote(note) } label: {
                            Label("استعادة", systemImage: "arrow.uturn.backward")
                        }
                        .tint(Brand.accent)
                    }
                    .swipeActions(edge: .trailing) {
                        Button(role: .destructive) { store.deleteNotePermanently(note) } label: {
                            Label("حذف نهائي", systemImage: "trash")
                        }
                    }
                    .contextMenu {
                        Button { store.restoreNote(note) } label: {
                            Label("استعادة", systemImage: "arrow.uturn.backward")
                        }
                        Button(role: .destructive) { store.deleteNotePermanently(note) } label: {
                            Label("حذف نهائي", systemImage: "trash")
                        }
                    }
                }
            }
            .navigationTitle("المحذوفات")
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("تم") { dismiss() }
                }
            }
        }
    }
}

private struct NoteFoldersView: View {
    @EnvironmentObject private var store: TaskStore
    @Environment(\.dismiss) private var dismiss
    @State private var newName = ""

    var body: some View {
        NavigationStack {
            List {
                Section("مجلد جديد") {
                    HStack {
                        TextField("اسم المجلد", text: $newName)
                        Button("إضافة") {
                            if store.createNoteFolder(name: newName) != nil { newName = "" }
                        }
                        .disabled(newName.trimmingCharacters(in: .whitespaces).isEmpty)
                    }
                }
                Section("المجلدات") {
                    ForEach(store.noteFolders) { folder in
                        HStack {
                            Circle().fill(Brand.color(hex: folder.colorHex))
                                .frame(width: 10, height: 10)
                            Text(folder.name)
                            Spacer()
                            Text("\(store.activeNotes.filter { $0.folder?.id == folder.id }.count)")
                                .foregroundStyle(.secondary).monospacedDigit()
                        }
                        .swipeActions(edge: .trailing) {
                            Button(role: .destructive) { store.deleteNoteFolder(folder) } label: {
                                Label("حذف المجلد", systemImage: "trash")
                            }
                        }
                    }
                }
            }
            .navigationTitle("المجلدات")
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("تم") { dismiss() }
                }
            }
        }
    }
}
