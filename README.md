# Kaise Kiya? · कैसे किया?

<img src="public/mango-crate.webp" alt="A crate of mangoes from the lesson" width="150" align="right">

Kaise Kiya? turns a child's spoken mental maths into classroom multiplication. Use **English** or **हिन्दी** in the top bar to switch languages at any step. Hindi is the default. The app remembers the selection on this device across all three notebooks. Switching keeps the current exercise and the learner’s own words intact.

Start with mangoes, notebooks or bus tickets. Use **My question** or **अपना सवाल** to set a price of ₹11–99 and a quantity of 2–9 by voice or by hand.

1. Explain the purchase in English, Hindi or Hinglish. The notebook pairs the child's own words with checked equations. Tap an equation to hear it.
2. Try a new multiplication with the same strategy. For ₹48 × 3, rounding leads to four groups of 40 minus the extra ones. Doubling leads to two pairs of 39. Both solve `4 × 39`.
3. Solve a fresh problem. The app asks for an answer and a method, records hints and retries, and adjusts the next exercise. It checks what the learner reports aloud or types. It cannot see their paper.

**My notebook** or **मेरी कॉपी** switches between three local notebooks. Each keeps one in-progress lesson, including its transcript, and up to 24 completed summaries with equations. Completing a lesson drops its transcript from the saved notebook. Use **Clear this notebook** or **इस कॉपी का अभ्यास मिटाएँ** to clear one notebook.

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

With the app running locally and a tutor key configured, `npm run check:lessons` exercises 20 simulated transcripts, including 10 correct and 10 incorrect or incomplete explanations. It can make billable requests. It checks the decision to advance or ask for more work. It does not test microphone recognition or learning outcomes.

## Deploy on Vercel

Connect the GitHub repository with the Vite preset. The Node function at `/api/interpret` reads `OPENAI_API_KEY` from a production secret and `OPENAI_MODEL` from production configuration.

From the linked project, run `sh scripts/stage-vercel-rate-limit.sh`, review `vercel firewall diff`, then publish with `vercel firewall publish --confirm-name kaise-kiya`. The rule limits each IP to 20 interpretation requests per minute per Vercel region. Verify that repeated invalid JSON-object submissions return HTTP 429 before sharing the deployment.

Bundled Hindi audio prompts use the `hf_alpha` voice from [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M).
