# Kaise Kiya? · कैसे किया?

<img src="public/mango-crate.webp" alt="A crate of mangoes from the lesson" width="150" align="right">

Kaise Kiya? turns a child's spoken mental maths into classroom multiplication. Use **English** or **हिन्दी** in the top bar to switch languages at any step. Hindi is the default. The app remembers the selection on this device across all three notebooks. Switching keeps the current exercise and the learner’s own words intact.

Start with mangoes, notebooks or bus tickets. Use **My question** or **अपना सवाल** to set a price of ₹11–99 and a quantity of 2–9 by voice or by hand.

1. Explain the purchase in English, Hindi or Hinglish. For a recognised step such as doubling 48, the app invites the child to say the calculation before it shows the notation. Both “48 times two” and “48 plus 48” work. Choose **Show me the step** to see it instead. Tap any checked equation to hear it.
2. Try a new multiplication with the same strategy. For ₹48 × 3, rounding leads to four groups of 40 minus the extra ones. Doubling leads to two pairs of 39. Both solve `4 × 39`.
3. Solve a fresh problem. Give an answer and a method by voice or text. **Show my notebook** optionally compares a photo of the work with the explanation. A photo alone cannot finish the question.
4. After completing a round, choose a method under **Teach Chiku**. Explain which of two calculations fits a different problem and why. In the rounding example for `5 × 49`, try “I counted one extra five times, so I need to subtract five.” A choice alone prompts a follow-up.

The neighbourhood keeps all three places open. The next question uses the last method, requests for assistance, recent prices and recorded errors. For example, a learner who applied a per-item adjustment just once gets another opportunity to count the total extra. Exercise numbers are generated locally. Progress describes observed practice and makes no estimate of mastery.

**My notebook** or **मेरी कॉपी** switches between three local notebooks. Each keeps one in-progress lesson, including its transcript, and up to 24 completed summaries with equations. Completing a lesson drops its transcript from the saved notebook. Visit counts, an example of each independently used strategy and methods taught to Chiku stay in the same browser. Use **Clear this notebook** or **इस कॉपी का अभ्यास मिटाएँ** to clear one notebook.

For photos, choose an image cropped to the arithmetic with no names or faces. The browser resizes it and re-encodes it as JPEG. Only **Read photo** sends the image to the configured OpenAI model with `store: false`. Review the editable transcription before confirming. The app checks arithmetic locally and keeps photos and transcribed lines out of saved notebooks. A model with image input is required for this optional feature. Unclear photos can be skipped.

## Install on a phone

Open [Kaise Kiya](https://kaise-kiya.vercel.app/) online. In Chrome on Android, tap **Install app** on the practice home screen when offered. On iPhone, open the site in Safari, tap **Share**, then **Add to Home Screen**. Enable **Open as Web App** if shown and tap **Add**.

Launch from the Chiku icon once while online. Guided maths and saved practice work offline on that device. Sol explanations and photo transcription require a connection. Speech recognition depends on the browser.

## Run with Docker

```sh
docker compose up
```

Open [http://localhost:5184](http://localhost:5184). Without a key, use **Learn step by step** or **एक-एक कदम सीखो** for guided arithmetic. Common explanations and supported equations are checked locally. To enable free-form interpretation, set `OPENAI_API_KEY` in your shell before starting Compose. You can also set `OPENAI_MODEL` to override the default.

## Run locally

Use Node.js 22.12 or newer.

```sh
npm ci
cp -n .env.example .env.local
```

Set `OPENAI_API_KEY` in `.env.local`. The default tutor, `gpt-6.2-sol`, interprets the transcript and earlier steps, calls a calculator to check the child's method, and writes the reply in both languages. A replacement `OPENAI_MODEL` must support function calling and structured outputs. The key stays on the server.

The browser handles transcription and may use a network speech service. Free-form turns send the transcript and recent lesson context to the tutor. The app does not send microphone recordings to its backend. Some Hindi prompts have bundled recordings. English prompts and dynamic Hindi replies use a device voice in the selected language.

After a successful first online load and service worker installation, production builds can reopen the exercise offline. Guided numeric steps and supported equations still work by typing. Browser recognition and general conversation may need connectivity.

```sh
npm run dev -- --host 127.0.0.1 --port 5184 --strictPort
```

Tap **Start** or **शुरू करें** to hear the question, then tap the mic. Pause for about four seconds or tap again to finish. Try “Give me a hint”, “Teach me doubling” or “Next question”. In Hindi, try “हिंट दो”, “डबल करके सिखाओ” or “अगला सवाल”. Tap **Type answer** or **लिखकर बताएँ** to type. [Open the local app](http://127.0.0.1:5184/)

## Use Android Chrome

With USB debugging enabled and the computer authorized, forward the app’s port over USB.

```sh
adb reverse tcp:5184 tcp:5184
```

Without `adb`, open `chrome://inspect/#devices` in desktop Chrome. Under **Port forwarding**, enable forwarding, map port `5184` to `127.0.0.1:5184`, and click **Done**.

Open the lesson in Android Chrome and allow microphone access. Hosted deployments need HTTPS for the mic. [Open on the phone](http://localhost:5184/)

Tap **Listen again** or **फिर से सुनें** to hear the displayed reply again. Replay happens on the device. If Chrome cannot play the reply, the text stays visible. If a voice is missing, enable one for the selected language in the phone’s text-to-speech settings and try again.

## Test and run in production

```sh
npm test
npm run build
npm start
```

`npm start` serves the app and its API at `127.0.0.1:5184`. Set `HOST` and `PORT` to change the address.

With Chrome installed, run `node scripts/check-pwa.mjs` against that server or pass the deployed URL as an argument. It uses a temporary browser profile to check installability, offline icons and lesson resumption. Run `node scripts/export-icons.mjs` to regenerate the app icons after changing Chiku.

With the app running locally and a tutor key configured, `npm run check:lessons` exercises 20 simulated transcripts, including 10 correct and 10 incorrect or incomplete explanations. It can make billable requests. It checks the decision to advance or ask for more work. It does not test microphone recognition or learning outcomes.

## Deploy on Vercel

Connect the GitHub repository with the Vite preset. The Node function at `/api/interpret` reads `OPENAI_API_KEY` from a production secret and `OPENAI_MODEL` from production configuration.

From the linked project, run `sh scripts/stage-vercel-rate-limit.sh`, review `vercel firewall diff`, then publish with `vercel firewall publish --confirm-name kaise-kiya`. The rule limits each IP to 20 interpretation requests per minute per Vercel region. Verify that repeated invalid JSON-object submissions return HTTP 429 before sharing the deployment.

Bundled Hindi audio prompts use the `hf_alpha` voice from [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M).
