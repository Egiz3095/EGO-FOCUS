import UIKit
import UniformTypeIdentifiers

/// Share extension: receives text/URL, lets the user create a task or a note.
/// It never opens the SwiftData store; it appends to the App Group inbox and
/// the app creates the content on next launch/foreground (de-duplicated).
final class ShareViewController: UIViewController {
    private var sharedText = ""
    private var sharedURL: String?
    private let previewLabel = UILabel()
    private let statusLabel = UILabel()

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground
        view.semanticContentAttribute = .forceRightToLeft
        buildUI()
        loadSharedContent()
    }

    private func buildUI() {
        let titleLabel = UILabel()
        titleLabel.text = "حفظ في EGO FOCUS"
        titleLabel.font = .preferredFont(forTextStyle: .headline)
        titleLabel.textAlignment = .center

        previewLabel.numberOfLines = 4
        previewLabel.font = .preferredFont(forTextStyle: .body)
        previewLabel.textColor = .secondaryLabel
        previewLabel.textAlignment = .center
        previewLabel.text = "جارٍ قراءة المحتوى المشترك…"

        statusLabel.numberOfLines = 0
        statusLabel.font = .preferredFont(forTextStyle: .footnote)
        statusLabel.textColor = .systemRed
        statusLabel.textAlignment = .center
        statusLabel.isHidden = true

        let taskButton = makeButton(title: "إنشاء مهمة", systemImage: "checkmark.circle") { [weak self] in
            self?.save(kind: .task)
        }
        let noteButton = makeButton(title: "إنشاء ملاحظة", systemImage: "note.text") { [weak self] in
            self?.save(kind: .note)
        }
        let cancelButton = UIButton(type: .system)
        cancelButton.setTitle("إلغاء", for: .normal)
        cancelButton.addAction(UIAction { [weak self] _ in self?.cancel() }, for: .touchUpInside)

        let stack = UIStackView(arrangedSubviews: [titleLabel, previewLabel, taskButton, noteButton, statusLabel, cancelButton])
        stack.axis = .vertical
        stack.spacing = 16
        stack.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(stack)
        NSLayoutConstraint.activate([
            stack.leadingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.leadingAnchor, constant: 24),
            stack.trailingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.trailingAnchor, constant: -24),
            stack.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor, constant: 32)
        ])
    }

    private func makeButton(title: String, systemImage: String, action: @escaping () -> Void) -> UIButton {
        var configuration = UIButton.Configuration.filled()
        configuration.title = title
        configuration.image = UIImage(systemName: systemImage)
        configuration.imagePadding = 8
        configuration.cornerStyle = .large
        let button = UIButton(configuration: configuration)
        button.addAction(UIAction { _ in action() }, for: .touchUpInside)
        return button
    }

    private func loadSharedContent() {
        guard let item = extensionContext?.inputItems.first as? NSExtensionItem,
              let providers = item.attachments, !providers.isEmpty else {
            previewLabel.text = "لا محتوى قابل للحفظ."
            return
        }
        let group = DispatchGroup()
        for provider in providers {
            if provider.hasItemConformingToTypeIdentifier(UTType.url.identifier) {
                group.enter()
                provider.loadItem(forTypeIdentifier: UTType.url.identifier, options: nil) { [weak self] value, _ in
                    if let url = value as? URL {
                        DispatchQueue.main.async { self?.sharedURL = url.absoluteString }
                    }
                    group.leave()
                }
            } else if provider.hasItemConformingToTypeIdentifier(UTType.plainText.identifier) {
                group.enter()
                provider.loadItem(forTypeIdentifier: UTType.plainText.identifier, options: nil) { [weak self] value, _ in
                    if let text = value as? String {
                        DispatchQueue.main.async { self?.sharedText = text }
                    }
                    group.leave()
                }
            }
        }
        group.notify(queue: .main) { [weak self] in
            guard let self else { return }
            let preview = [self.sharedText, self.sharedURL ?? ""]
                .filter { !$0.isEmpty }.joined(separator: "\n")
            self.previewLabel.text = preview.isEmpty ? "لا محتوى قابل للحفظ." : preview
        }
    }

    private func save(kind: ShareInboxKind) {
        let text = sharedText.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !text.isEmpty || sharedURL != nil else {
            showStatus("لا يوجد نص أو رابط لحفظه.")
            return
        }
        guard let store = SharedDataStore.groupOnly() else {
            showStatus("تعذر الوصول إلى App Group. تحقق من توقيع التطبيق.")
            return
        }
        let item = ShareInboxItem(kind: kind, text: text, urlString: sharedURL)
        guard store.enqueueShare(item) else {
            showStatus("تعذر الحفظ في صندوق الوارد المشترك.")
            return
        }
        extensionContext?.completeRequest(returningItems: nil, completionHandler: nil)
    }

    private func showStatus(_ message: String) {
        statusLabel.text = message
        statusLabel.isHidden = false
    }

    private func cancel() {
        let error = NSError(domain: "com.egofocus.tasks.share", code: NSUserCancelledError)
        extensionContext?.cancelRequest(withError: error)
    }
}
