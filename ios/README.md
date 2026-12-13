# Kaise Kiya for iPhone

Open [KaiseKiya.xcodeproj](KaiseKiya.xcodeproj) in Xcode 16 or newer. Select the **KaiseKiya** scheme, choose an iPhone simulator and press **⌘R**. The app targets iOS 17.4 and later. No package installation, local server or Apple Account is needed for the simulator.

## Install on your iPhone

1. In **Xcode → Settings → Accounts**, add your Apple Account.
2. Select the blue **KaiseKiya** project, then **Targets → KaiseKiya → Signing & Capabilities**. Leave automatic signing enabled. Choose your team, including **Personal Team** for a free account. If Xcode says the bundle identifier is taken, choose a unique identifier and keep it for future builds.
3. Connect and unlock the iPhone. Trust the Mac and pair it with Xcode. On the phone, enable **Settings → Privacy & Security → Developer Mode** if prompted, restart and confirm.
4. Choose that iPhone as the run destination and press **⌘R**. If prompted to trust the developer, use **Settings → General → VPN & Device Management** on the phone. Repeat for each device.

A [free Apple Account](https://developer.apple.com/help/account/basics/about-your-developer-account) allows up to three registered devices. Provisioning expires after seven days. Run from Xcode again before the demo to renew it. No App Store submission is needed. See [Apple’s device setup guide](https://developer.apple.com/documentation/xcode/running-your-app-on-simulated-or-physical-devices).

To keep signing settings local, put `DEVELOPMENT_TEAM = YOUR_TEAM_ID` in the ignored file `ios/Signing.local.xcconfig` instead of selecting the team in the project editor. You can also set `PRODUCT_BUNDLE_IDENTIFIER` there if you need a different identifier.

## Before a demo

Open the app online. Start a lesson, check that you hear Chiku, then tap the mic and grant the requested permissions. Test a spoken answer in each language you plan to use. **Type answer** also works. Keep a connection for the tutor, photo transcription, family sync and network speech services.

The app uses Apple Speech for each microphone turn. Wait for **Listening** before speaking. Allow both Microphone and Speech Recognition if iOS asks. The app stops its audio session when the turn ends or the app enters the background. Apple may process speech over the network. The lesson receives the transcript. Test two turns with Chiku's voice enabled, including “48 plus 48” after explaining the mango example. Changes to SpeechInput.swift require rebuilding and reinstalling this app.

The app has its own cookies and storage. Sign in again for family sync. Guest progress from Safari or the installed PWA stays separate.

## Development

[KaiseKiyaApp.swift](KaiseKiya/KaiseKiyaApp.swift) hosts the [deployed lesson](https://kaise-kiya.vercel.app/) in WebKit. Web changes reach the app through the existing deployment. Local edits to the PWA are only visible once deployed. To target a different HTTPS deployment with its own API, replace the host under `WKAppBoundDomains` in [Info.plist](Info.plist) and rebuild.

Add native Swift files under `ios/KaiseKiya/`. Xcode includes them automatically. Debug builds support Safari Web Inspector. Keep API keys on the server.
