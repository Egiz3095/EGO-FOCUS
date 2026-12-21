import SwiftUI

/// First-launch onboarding. Skippable, and never shown during UI tests
/// (RootView gates presentation on LaunchOptions).
struct OnboardingView: View {
    var onFinish: () -> Void
    @State private var page = 0

    private struct Page {
        var icon: String
        var title: String
        var message: String
        var tint: Color
    }

    private var pages: [Page] {
        [
            Page(icon: "scope", title: "ركّز على ما يهمك",
                 message: "مهامك وملاحظاتك في مكان واحد عربي بالكامل، مصمم للآيفون من الأساس.",
                 tint: Brand.accent),
            Page(icon: "mic.fill", title: "قلها كما تفكر بها",
                 message: "اكتب أو املِ «ذكرني بمراجعة الفواتير بكرة الساعة 10» وسيجهز التطبيق المهمة لمراجعتك قبل الحفظ.",
                 tint: Brand.gold),
            Page(icon: "note.text", title: "ملاحظات تتحول لمهام",
                 message: "نظّم ملاحظاتك في مجلدات، ثبّت المهم منها، وحوّل أي عنوان إلى مهمة مرتبطة بها.",
                 tint: Brand.coral),
            Page(icon: "lock.shield.fill", title: "بياناتك على جهازك",
                 message: "لا حساب ولا تتبع. كل شيء محفوظ محليًا، ويمكنك تصدير نسخة احتياطية JSON من الإعدادات في أي وقت.",
                 tint: Brand.accent)
        ]
    }

    var body: some View {
        VStack(spacing: 20) {
            HStack {
                Spacer()
                Button("تخطي") { onFinish() }
                    .font(.subheadline.weight(.semibold))
                    .accessibilityIdentifier("onboarding.skip")
            }

            TabView(selection: $page) {
                ForEach(Array(pages.enumerated()), id: \.offset) { index, item in
                    ScrollView {
                        VStack(spacing: 18) {
                            Image(systemName: item.icon)
                                .font(.system(size: 54, weight: .semibold))
                                .foregroundStyle(item.tint)
                                .frame(width: 110, height: 110)
                                .background(item.tint.opacity(0.12),
                                            in: RoundedRectangle(cornerRadius: 30, style: .continuous))
                                .accessibilityHidden(true)
                            Text(item.title)
                                .font(.largeTitle.weight(.bold))
                                .multilineTextAlignment(.center)
                            Text(item.message)
                                .font(.body)
                                .foregroundStyle(.secondary)
                                .multilineTextAlignment(.center)
                                .fixedSize(horizontal: false, vertical: true)
                        }
                        .padding(.horizontal, 28)
                        .padding(.top, 36)
                    }
                    .tag(index)
                }
            }
            .tabViewStyle(.page(indexDisplayMode: .always))
            .indexViewStyle(.page(backgroundDisplayMode: .always))

            Button {
                if page < pages.count - 1 {
                    withAnimation { page += 1 }
                } else {
                    onFinish()
                }
            } label: {
                Text(page < pages.count - 1 ? "التالي" : "ابدأ الآن")
                    .font(.headline)
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 6)
            }
            .buttonStyle(.borderedProminent)
            .buttonBorderShape(.roundedRectangle(radius: 16))
            .tint(Brand.accent)
            .accessibilityIdentifier("onboarding.next")
        }
        .padding(22)
        .background(Brand.canvas.ignoresSafeArea())
    }
}
