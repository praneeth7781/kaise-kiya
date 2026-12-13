import AVFAudio
import Speech
import WebKit

@MainActor
final class SpeechInput: NSObject, WKScriptMessageHandler {
    private let host: String
    private weak var page: WKWebView?
    private var turn: String?
    private var recognizer: SFSpeechRecognizer?
    private var task: SFSpeechRecognitionTask?
    private var request: SFSpeechAudioBufferRecognitionRequest?
    private var engine: AVAudioEngine?
    private var timeout: Task<Void, Never>?
    private var activeAudio = false

    init(host: String) {
        self.host = host
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        let origin = message.frameInfo.securityOrigin
        guard message.frameInfo.isMainFrame, origin.protocol == "https", origin.host == host,
              origin.port == 0 || origin.port == 443,
              let view = message.webView, view.url?.host == host,
              let body = message.body as? [String: String], let id = body["id"],
              let action = body["action"] else { return }

        if action == "start" {
            guard let language = body["language"], ["hi-IN", "en-IN", "te-IN"].contains(language),
                  view.window?.windowScene?.activationState == .foregroundActive else { return }
            cancel()
            page = view
            turn = id
            Task { await start(id, language: language) }
        } else if turn == id {
            if action == "stop" {
                if request == nil { finish("end") }
                else { stopCapture() }
            } else if action == "abort" {
                cancel()
            }
        }
    }

    private func start(_ id: String, language: String) async {
        let microphone = await AVAudioApplication.requestRecordPermission()
        guard turn == id else { return }
        guard microphone else { return finish("error", "not-allowed") }
        let permission = await withCheckedContinuation { reply in
            SFSpeechRecognizer.requestAuthorization { @Sendable status in
                reply.resume(returning: status)
            }
        }
        guard turn == id else { return }
        guard permission == .authorized else { return finish("error", "service-not-allowed") }
        guard let speech = SFSpeechRecognizer(locale: Locale(identifier: language)) else {
            return finish("error", "language-not-supported")
        }
        guard speech.isAvailable else { return finish("error", "network") }

        let session = AVAudioSession.sharedInstance()
        let input = AVAudioEngine()
        let bufferRequest = SFSpeechAudioBufferRecognitionRequest()
        bufferRequest.shouldReportPartialResults = true
        bufferRequest.taskHint = .dictation
        do {
            try session.setCategory(.playAndRecord, mode: .default, options: [.defaultToSpeaker, .allowBluetoothHFP])
            try session.setActive(true)
            activeAudio = true
            let node = input.inputNode
            let format = node.outputFormat(forBus: 0)
            guard format.sampleRate > 0 && format.channelCount > 0 else {
                return finish("error", "audio-capture")
            }

            recognizer = speech
            request = bufferRequest
            task = speech.recognitionTask(with: bufferRequest) { [weak self] result, error in
                let words = result?.bestTranscription.formattedString ?? ""
                let final = result?.isFinal == true
                let failure = error as NSError?
                Task { @MainActor in
                    guard let self, self.turn == id else { return }
                    if !words.isEmpty { self.send("words", words) }
                    if final { self.finish("end") }
                    else if let failure {
                        if failure.code == 1110 || self.engine == nil { self.finish("end") }
                        else { self.finish("error", failure.domain == NSURLErrorDomain ? "network" : "interrupted") }
                    }
                }
            }
            attach(node, request: bufferRequest)
            engine = input
            input.prepare()
            try input.start()
            send("ready")
            timeout = Task { [weak self] in
                try? await Task.sleep(for: .seconds(55))
                guard !Task.isCancelled, self?.turn == id else { return }
                self?.finish("end")
            }
        } catch {
            finish("error", "audio-capture")
        }
    }

    // The input tap runs on the audio thread, outside the UI actor.
    private nonisolated func attach(_ node: AVAudioInputNode, request: SFSpeechAudioBufferRecognitionRequest) {
        node.installTap(onBus: 0, bufferSize: 1024, format: nil) { buffer, _ in
            request.append(buffer)
        }
    }

    private func stopCapture() {
        if let engine {
            engine.stop()
            engine.inputNode.removeTap(onBus: 0)
            self.engine = nil
        }
        request?.endAudio()
        request = nil
        if activeAudio {
            let audio = AVAudioSession.sharedInstance()
            try? audio.setActive(false, options: .notifyOthersOnDeactivation)
            try? audio.setCategory(.playback)
            activeAudio = false
        }
    }

    func cancel() {
        turn = nil
        timeout?.cancel()
        timeout = nil
        stopCapture()
        task?.cancel()
        task = nil
        recognizer = nil
    }

    private func finish(_ event: String, _ value: String = "") {
        stopCapture()
        send(event, value)
        cancel()
    }

    private func send(_ event: String, _ value: String = "") {
        guard let turn, page?.url?.host == host else { return }
        page?.callAsyncJavaScript(
            "window.dispatchEvent(new CustomEvent('kaise-speech', {detail: {id, event, value}}))",
            arguments: ["id": turn, "event": event, "value": value],
            in: nil, in: .page, completionHandler: nil
        )
    }
}
