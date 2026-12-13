# Kaise Kiya? · कैसे किया?

<img src="public/mango-crate.webp" alt="A crate of mangoes from the lesson" width="150" align="right">

Kaise Kiya? turns a child's spoken mental maths into written arithmetic. Choose **हिन्दी**, **English** or **తెలుగు** in the top bar to switch languages at any step. Hindi is the default. The language setting applies to all three profiles. Switching keeps the current exercise and the learner’s own words intact.

On a phone, tap the speaker to hear the question, **Tap to explain** to start speaking, or the keyboard to write an answer. **Change story** offers multiplication at the mango stall, making change at the notebook shop, passengers getting on and off a bus, equal sharing at the sweet shop and multi-step cricket scores. Choose **My question** or **अपना सवाल** there to set a price of ₹11–99 and a quantity of 2–9 by voice or by hand.

1. Explain the calculation in English, Telugu, Hindi or Hinglish. For a recognised step such as doubling 48, the app invites the child to say the calculation before it shows the notation. Both “48 times two” and “48 plus 48” work. Choose **Show me the step** to see it instead. Tap any checked equation to hear it.
2. Try a new problem with the same strategy. For ₹48 × 3, rounding leads to four groups of 40 minus the extra ones. Doubling leads to two pairs of 39. Both solve `4 × 39`.
3. Solve a fresh problem. Give an answer and a method by voice or text. On the first story the learner builds one equation, then reconstructs the steps of their explanation in later stories and solo practice. Explicit equations count directly. Revealing a step counts as help. **Show my notebook** optionally compares a photo of the work with the explanation. A photo alone cannot finish the question.
4. After completing a round, choose a method under **Teach Chiku**. Explain which of two calculations fits a different problem and why. In the rounding example for `5 × 49`, try “I counted one extra five times, so I need to subtract five.” A choice alone prompts a follow-up.

All five places stay open. The next question uses recent independent strategies and adjusts the difficulty within each topic. Repeated errors across recent rounds or a topic that needed help two rounds ago can bring it back for review. Profile → For parents shows independent final questions, mistakes, methods and the reason for the next practice. For example, a learner who applied a per-item adjustment just once gets another opportunity to count the total extra. Exercise numbers are generated locally. Progress describes observed practice and makes no estimate of mastery.

## Learner profiles

On mobile, **My notebook** opens two views. **Methods** lets learners replay their equations or teach Chiku. **Past lessons** shows completed rounds. Tap the person icon in the top bar for settings and **Switch learner**. On the home screen it shows **Profile** or the learner’s name.

On desktop, open **My progress** or the learner’s name. On either screen, choose **Edit names** under **Who’s learning?** to set nicknames, or tap the pencil on the large avatar to pick a new one.

The dashboard shows completed rounds by place, methods used independently and methods taught to Chiku. Expand a method to see and hear the learner’s own equations. Open a past round to see the three stages, hints, retries and corrections. **Continue** resumes a saved lesson. Otherwise **Start** opens the recommended question.

Guest profiles stay in this browser. Each keeps one in-progress lesson, including its transcript, and up to 24 completed summaries with equations. Completing a lesson drops its transcript. Round totals and methods survive beyond the last 24 summaries. **Clear this child’s practice** removes that child’s progress and keeps their name and avatar.

For photos, choose an image cropped to the arithmetic with no names or faces. The browser resizes it and re-encodes it as JPEG. Only **Read photo** sends the image to the configured OpenAI model with `store: false`. Review the editable transcription before confirming. The app checks arithmetic locally and keeps photos and transcribed lines out of saved notebooks. A model with image input is required for this optional feature. Unclear photos can be skipped.

## Parent sign-in and family sync

Guest practice needs no account. On mobile, tap the person icon, then **Family sync**. On desktop, select **Parent sign in** or **माता-पिता साइन इन करें**.

- Creating an account copies all three guest profiles into a new family. Choose a parent nickname and a password of at least 8 characters. Save the password somewhere private. You can change it while signed in with your current password. There is no email or phone recovery.
- Signing in to an existing family loads that family separately. Sign out on a shared device to clear its family cache and return to guest profiles. Device sessions last 30 days. Changing the password revokes other device sessions.
- The server stores optional child names, settings, up to 24 summaries per learner, equations, mistakes, hints, strategies, Chiku progress and one checkpoint per learner. It excludes recordings, photos, transcripts and model replies. On another device you can continue guided steps. Repeat an unfinished free-form explanation there.
- Local practice continues offline. The app checks for changes on launch, after reconnecting and on **Sync now**. A conflicting save prompts a choice between the two versions of the three profiles. Clearing a child’s practice removes that progress on all synced devices. Deleting the account requires the password and removes all cloud profiles. Local copies on other devices and independent guest profiles must be cleared on those devices.

### Optional PostgreSQL setup

Run `supabase/migrations/001_family.sql` once in a private PostgreSQL database. Give a dedicated application role USAGE on schema `kaise_kiya` and SELECT, INSERT, UPDATE and DELETE on `families`, `devices`, `learners` and `login_limits` in that schema. Keep the schema outside public API access. Session, attempt and strategy views derive from the bounded per-learner records.

Set the server-only `FAMILY_DATABASE_URL` to that role’s connection URL in the runtime environment or in `.env.local` for development. Use the Supabase transaction pooler for Vercel. The server verifies Supabase connections using the public CA in `server/supabase-ca.crt`. With no database URL, practice stays available in guest mode.

To exercise database tests, point `FAMILY_TEST_DATABASE_URL` at an isolated database with the migration installed and run `npm test`. With a configured production build running locally, `node scripts/check-family.mjs` checks two temporary Chrome profiles, including offline changes, signing out and deleting the synthetic account.

## Install on a phone

Open [Kaise Kiya](https://kaise-kiya.vercel.app/) online. In Chrome on Android, tap the person icon, then **Install app** when offered. On iPhone, open the site in Safari, tap **Share**, then **Add to Home Screen**. Enable **Open as Web App** if shown and tap **Add**.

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

Set `OPENAI_API_KEY` in `.env.local`. The default tutor, `gpt-6.2-sol`, interprets the transcript and earlier steps, calls a calculator to check the child's method, and writes the reply in all three languages. A replacement `OPENAI_MODEL` must support function calling and structured outputs. The key stays on the server.

Web browsers use their speech service. The iPhone app uses Apple Speech when the native microphone bridge is installed. Both may use network recognition. Free-form turns send the transcript and recent lesson context to the tutor. The app does not send microphone recordings to its backend.

### Chiku’s voice

In Vercel, select **ElevenLabs** (default) or **Sarvam** under [voice-provider](https://vercel.com/praneeths-projects-ecf5e9b2/kaise-kiya/flag/voice-provider). Turn on the matching [sarvam-voice](https://vercel.com/praneeths-projects-ecf5e9b2/kaise-kiya/flag/sarvam-voice) or [elevenlabs-voice](https://vercel.com/praneeths-projects-ecf5e9b2/kaise-kiya/flag/elevenlabs-voice) flag in the same environment. If the selected flag is off, the key is missing or synthesis fails, the app uses browser speech. Visible tabs check on load, on return and every 30 seconds. The server checks the flags before each paid request.

Local Node, Vite and Docker runs default to browser speech. Set these server variables in `.env.local` or export them before starting Compose. Vercel uses the dashboard flags for selection and enablement.

| Provider | Local settings | Server key | Voice |
| --- | --- | --- | --- |
| Sarvam | `VOICE_PROVIDER=sarvam`, `SARVAM_ENABLED=true` | `SARVAM_API_KEY` | Roopa for Hindi and English, Kavitha for Telugu |
| ElevenLabs | `VOICE_PROVIDER=elevenlabs`, `ELEVENLABS_ENABLED=true` | `ELEVENLABS_API_KEY` | Eleven v3 with Srishti J for Hindi, English and Telugu. Set `ELEVENLABS_VOICE_ID` to change the voice. |

For generated speech, `/api/speech` sends Chiku’s reply text and language to the selected provider. Replies may repeat parts of a learner’s explanation. Notebook read-aloud and prompts quoting an uncertain number stay on the device. Sarvam mode reuses 50 bundled recordings at no cost. ElevenLabs generates fixed prompts too, so they use credits on first playback. Browser mode can use the recordings if device speech fails.

For ElevenLabs, Sol chooses an optional [audio tag](https://elevenlabs.io/docs/overview/capabilities/text-to-speech/best-practices) while generating feedback or a guided hint. For locally written lines, the speech endpoint can make one extra Sol request with Chiku’s line and the lesson event (for example, recovering after a mistake). It sends no raw learner transcript for that choice. The call is capped at 1.8 seconds and falls back to plain delivery. Only a permitted tag can reach ElevenLabs. On-screen text, Sarvam, device speech and notebook read-aloud stay plain.

After a successful first online load and service worker installation, production builds can reopen the exercise offline. Guided numeric steps and supported equations still work by typing. Browser recognition and general conversation may need connectivity.

```sh
npm run dev -- --host 127.0.0.1 --port 5184 --strictPort
```

Tap **Start**, **शुरू करें** or **మొదలుపెట్టు** to hear the question, then tap the mic. Pause for about four seconds or tap again to finish. Try “Give me a hint”, “Teach me doubling” or “Next question”. In Hindi, try “हिंट दो”, “डबल करके सिखाओ” or “अगला सवाल”. In Telugu, try “సూచన ఇవ్వు”, “రెట్టింపు చేయడం నేర్పు” or “తర్వాతి ప్రశ్న”. Tap **Type answer**, **लिखकर बताएँ** or **జవాబు రాయి** to type. Telugu digits work too, for example `౪౮+౪౮+౪౮=౧౪౪`. [Open the local app](http://127.0.0.1:5184/)

## Use Android Chrome

With USB debugging enabled and the computer authorized, forward the app’s port over USB.

```sh
adb reverse tcp:5184 tcp:5184
```

Without `adb`, open `chrome://inspect/#devices` in desktop Chrome. Under **Port forwarding**, enable forwarding, map port `5184` to `127.0.0.1:5184`, and click **Done**.

Open the lesson in Android Chrome and allow microphone access. Hosted deployments need HTTPS for the mic. [Open on the phone](http://localhost:5184/)

Tap **Listen again** or **फिर से सुनें** to hear the displayed reply again. The app keeps the last 12 generated clips in memory and only replays clips from the selected provider until you switch languages or leave the practice app. If Chrome cannot play the reply, the text stays visible. If a voice is missing, enable one for the selected language in the phone’s text-to-speech settings and try again.

## Test and run in production

```sh
npm test
npm run build
npm start
```

`npm start` serves the app and its API at `127.0.0.1:5184`. Set `HOST` and `PORT` to change the address.

With Chrome installed, run `node scripts/check-pwa.mjs` against that server or pass the deployed URL as an argument. It uses a temporary browser profile to check installability, offline icons and lesson resumption. Run `node scripts/export-icons.mjs` to regenerate the app icons after changing Chiku.

With the app running locally and a tutor key configured, `npm run check:lessons` exercises 20 simulated transcripts, including 10 correct and 10 incorrect or incomplete explanations. It can make billable requests. For correct cases it checks the verified total and decision. For follow-ups it looks for a question with a relevant number or phrase and checks for answer leakage. This is a regression check, not a full semantic evaluation. It does not test microphone recognition or learning outcomes.

## Deploy on Vercel

Connect the GitHub repository with the Vite preset. The Node function at `/api/interpret` reads `OPENAI_API_KEY` from a production secret and `OPENAI_MODEL` from production configuration. Set `SARVAM_API_KEY` and/or `ELEVENLABS_API_KEY` as server secrets for `/api/speech` before deploying. Each running instance accepts up to 30 speech requests per minute.

From the linked project, run `sh scripts/stage-vercel-rate-limit.sh`, review `vercel firewall diff`, then publish with `vercel firewall publish --confirm-name kaise-kiya`. The rules limit each IP to 20 requests per minute per Vercel region on each of `/api/interpret` and `/api/speech`. Verify that repeated invalid JSON-object submissions return HTTP 429 before sharing the deployment.
