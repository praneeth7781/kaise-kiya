import Combine
import SwiftUI
import WebKit

@main
struct KaiseKiyaApp: App {
    var body: some Scene {
        WindowGroup {
            PracticeView()
                .preferredColorScheme(.light)
        }
    }
}

private struct PracticeView: View {
    @StateObject private var page = PracticePage()
    @Environment(\.scenePhase) private var phase

    var body: some View {
        ZStack {
            page.background.ignoresSafeArea()
            PracticeBrowser(webView: page.webView)
                .opacity(page.state == .ready ? 1 : 0)
                .allowsHitTesting(page.state == .ready)

            switch page.state {
            case .loading:
                ProgressView("Opening Kaise Kiya…")
            case .failed:
                ContentUnavailableView {
                    Label("Couldn’t open Kaise Kiya", systemImage: "wifi.exclamationmark")
                } description: {
                    Text("Check your connection and try again.")
                } actions: {
                    Button("Try again", action: page.load)
                        .buttonStyle(.borderedProminent)
                }
            case .ready:
                EmptyView()
            }
        }
        .onChange(of: phase) {
            if phase == .background { page.speech.cancel() }
        }
    }
}

private struct PracticeBrowser: UIViewRepresentable {
    let webView: WKWebView

    func makeUIView(context: Context) -> WKWebView { webView }
    func updateUIView(_ uiView: WKWebView, context: Context) {}
}

@MainActor
private final class PracticePage: NSObject, ObservableObject, WKNavigationDelegate, WKUIDelegate {
    enum State { case loading, ready, failed }

    let webView: WKWebView
    @Published private(set) var state = State.loading
    @Published private(set) var background = Color(uiColor: .systemBackground)
    private let home: URL
    let speech: SpeechInput

    override init() {
        let domains = Bundle.main.object(forInfoDictionaryKey: "WKAppBoundDomains") as! [String]
        home = URL(string: "https://\(domains[0])/")!
        speech = SpeechInput(host: domains[0])
        let config = WKWebViewConfiguration()
        config.userContentController.add(speech, name: "kaiseSpeech")
        config.limitsNavigationsToAppBoundDomains = true
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.userContentController.addUserScript(WKUserScript(
            source: "Object.defineProperty(navigator, 'standalone', {value: true})",
            injectionTime: .atDocumentStart, forMainFrameOnly: true
        ))
        webView = WKWebView(frame: .zero, configuration: config)
        super.init()
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.scrollView.bounces = false
        webView.publisher(for: \.underPageBackgroundColor)
            .map { Color(uiColor: $0) }
            .assign(to: &$background)
        #if DEBUG
        webView.isInspectable = true
        #endif
        load()
    }

    func load() {
        speech.cancel()
        state = .loading
        webView.load(URLRequest(url: home))
    }

    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
        speech.cancel()
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard let url = action.request.url, url.scheme == "https", url.host == home.host,
              url.port == nil || url.port == 443 else {
            if state == .loading && action.targetFrame?.isMainFrame == true { state = .failed }
            return .cancel
        }
        return .allow
    }

    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse) async -> WKNavigationResponsePolicy {
        if response.isForMainFrame, let http = response.response as? HTTPURLResponse, http.statusCode >= 400 {
            state = .failed
            return .cancel
        }
        return .allow
    }

    // Telugu answers are recorded by the page, because Apple has no Telugu
    // recognition. Let our own page use the microphone without a second prompt.
    func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin,
                 initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType) async -> WKPermissionDecision {
        type == .microphone && origin.host == home.host ? .grant : .deny
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        state = .ready
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        if (error as NSError).code != NSURLErrorCancelled { state = .failed }
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        state = .failed
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        load()
    }
}
