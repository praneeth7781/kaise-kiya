# Kaise Kiya? · कैसे किया?

<img src="public/mango-crate.webp" alt="A crate of mangoes from the lesson" width="150" align="right">

A child explains in Hindi or Hinglish how much three kilos of mangoes cost at ₹48 per kilo. Kaise Kiya? turns their words into equations, helps them check each step, and gives them `4 × 39` to solve in their notebook.

## Run with Docker

```sh
docker compose up
```

Open [http://localhost:5184](http://localhost:5184). The Hindi welcome screen works without an API key or an environment file. To enable the tutor, set `OPENAI_API_KEY` in your shell before starting Compose. You can also set `OPENAI_MODEL` to override the default.

## Run locally

Use Node.js 22.12 or newer.

```sh
npm ci
cp -n .env.example .env.local
```

Set `OPENAI_API_KEY` in `.env.local`. The default tutor, `gpt-6-luna`, interprets the transcript and earlier steps, calls a calculator to check the child's method, and writes the Hindi reply. A replacement `OPENAI_MODEL` must support function calling and structured outputs. The key stays on the server.

The tutor receives text only. The server sends its finished reply to `gpt-audio-1.5` for Hindi playback and checks the returned transcript before using the audio. Replay reuses that recording. Fixed prompts have bundled Hindi recordings.

```sh
npm run dev -- --host 127.0.0.1 --port 5184 --strictPort
```

Tap **शुरू करें** to hear the question, then tap the mic to start and stop speaking. **लिखकर बताएँ** lets you type. [Open the local app](http://127.0.0.1:5184/)

## Use Android Chrome

With USB debugging enabled and the computer authorized, forward the app’s port over USB.

```sh
adb reverse tcp:5184 tcp:5184
```

Open the lesson in Android Chrome and allow microphone access. Hosted deployments need HTTPS for the mic. [Open on the phone](http://localhost:5184/)

## Test and run in production

```sh
npm test
npm run build
npm start
```

`npm start` serves the app and its API at `127.0.0.1:5184`. Set `HOST` and `PORT` to change the address.

## Deploy on Vercel

Connect the private GitHub repository with the Vite preset. The Node function at `/api/interpret` reads `OPENAI_API_KEY` from a production secret and `OPENAI_MODEL` from production configuration.

From the linked project, run `sh scripts/stage-vercel-rate-limit.sh`, review `vercel firewall diff`, then publish with `vercel firewall publish --confirm-name kaise-kiya`. The rule limits each IP to 20 interpretation requests per minute per Vercel region. Verify that repeated invalid JSON-object submissions return HTTP 429 before sharing the deployment.

Bundled Hindi audio prompts use the `hf_alpha` voice from [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M).
