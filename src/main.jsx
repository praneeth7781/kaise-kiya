import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  BookOpen, Check, CheckCheck, CircleHelp, Headphones, Keyboard, KeyRound,
  Languages, Lightbulb, LoaderCircle, Mic, NotebookPen, Pencil, Play,
  RotateCcw, Send, Sparkle, Square, Volume2, VolumeX, X,
} from 'lucide-react';
import '@fontsource-variable/baloo-2/wght.css';
import '@fontsource-variable/bricolage-grotesque/wght.css';
import '@fontsource-variable/noto-sans-devanagari/wght.css';
import { createSession, openingQuestion, respond, unavailablePrompt } from './reasoning.js';
import { createVoice } from './voice.js';
import { findPromptClip } from './promptClips.js';
import './style.css';

const paperPrompt = 'चार गुणा उनतालीस। अपनी कॉपी में हल करो।';
const finishedPrompt = 'शाबाश! आज का अभ्यास पूरा हुआ।';
const voicePreference = 'kaise-kiya.reply-voice';

function savedVoiceMode() {
  try {
    return window.localStorage.getItem(voicePreference) === 'device' ? 'device' : 'openai'
  } catch { return 'openai' }
}

function needsNextRecording(session, mode) {
  return mode === 'openai' && session.replyVoiceMode === 'device' && !session.audio && !findPromptClip(session.prompt)
}

function Header({ sound, toggleSound }) {
  const Speaker = sound ? Volume2 : VolumeX;
  return <header className="topbar"><div className="topbar-inner">
    <div className="brand" lang="en"><img src="/favicon.svg" alt="" />Kaise Kiya<span>?</span></div>
    <div className="settings">
      <span className="language"><Languages size={18} aria-hidden="true" /> हिंदी / <span lang="en">Hinglish</span></span>
      <button className="sound-toggle" aria-pressed={sound} onClick={toggleSound}>
        <Speaker size={18} aria-hidden="true" /><span>AI की आवाज़ {sound ? 'चालू' : 'बंद'}</span>
      </button>
    </div>
  </div></header>;
}

function PracticeMap({ phase, complete }) {
  const done = phase === 'done' ? 2 : complete || phase === 'paper' ? 1 : 0;
  return <aside className="sidebar" aria-label="अभ्यास की प्रगति">
    <section className="notebook">
      <div className="binding" aria-hidden="true">{Array.from({ length: 6 }, (_, i) => <i key={i} />)}</div>
      <h2><BookOpen aria-hidden="true" size={23} />अभ्यास के कदम</h2>
      <ol className="roadmap">
        {[
          ['बोलकर समझाओ', 'आम का हिसाब, साथ में'],
          ['कॉपी में हल करो', 'अगला सवाल, अपने तरीके से'],
        ].map(([title, detail], i) => <li key={title} className={i < done ? 'checked' : i === done ? 'current' : 'waiting'} aria-current={i === done ? 'step' : undefined}>
          <span className="step-pin">{i < done ? <Check size={18} strokeWidth={3} /> : i + 1}</span>
          <div><strong>{title}</strong><p>{detail}</p></div>
        </li>)}
      </ol>
      <div className="progress-info"><span>तुम्हारी प्रगति</span><b>{done} / 2</b></div>
      <div className="progress-track" role="progressbar" aria-label="पूरे हुए सवाल" aria-valuemin={0} aria-valuemax={2} aria-valuenow={done}>
        <span style={{ width: (done * 50) + '%' }} />
      </div>
    </section>
    <section className="memo">
      <span className="tape" aria-hidden="true" />
      <div className="memo-heading"><Lightbulb size={24} aria-hidden="true" /><h2>{phase === 'paper' || phase === 'done' ? 'अपनी कॉपी दिखाओ' : 'आराम से बोलो'}</h2></div>
      <p>{phase === 'paper' || phase === 'done' ? 'अपने लिखे हुए कदम शिक्षक या घर में किसी बड़े को दिखाओ।' : 'सोचने के लिए रुक सकते हो। बात पूरी हो जाए, तो माइक फिर से दबाओ।'}</p>
    </section>
  </aside>;
}

function ProblemCard({ paper = false }) {
  return <section className={'problem ' + (paper ? 'paper-problem' : '')} aria-label={paper ? 'कॉपी का सवाल' : 'आम का सवाल'}>
    <div className="problem-copy">
      <span className="question-label"><span aria-hidden="true" />सवाल {paper ? '2' : '1'} / 2</span>
      <h2 id={paper ? 'page-title' : undefined} tabIndex={paper ? -1 : undefined}>{paper ? 'अब तुम्हारी बारी' : 'आम का हिसाब'}</h2>
      <div className="problem-math" aria-label={paper ? 'चार गुणा उनतालीस' : 'अड़तालीस रुपये प्रति किलो गुणा तीन किलो'}>{paper ? <><b>4</b><em>×</em><b>39</b></> : <><span><b>₹48</b><small> / किलो</small></span><em>×</em><span><b>3</b><small> किलो</small></span></>}</div>
      <p>{paper ? 'अब इसे अपने तरीके से कॉपी में करके दिखाओ।' : 'तीन किलो आम के कितने रुपये होंगे?'}</p>
    </div>
    <div className="problem-art" aria-hidden="true">
      <Sparkle className="twinkle one" /><Sparkle className="twinkle two" />
      {paper ? <div className="paper-doodle"><NotebookPen /></div> : <><div className="art-shadow" /><img src="/mango-crate.webp" alt="" width="900" height="600" /></>}
    </div>
  </section>;
}

const waveHeights = [5, 11, 17, 10, 24, 35, 19, 27, 12, 7];
function Wave({ flip }) {
  return <div aria-hidden="true" className={'wave ' + (flip ? 'flip' : '')}>
    {waveHeights.map((h, i) => <i key={i} style={{ height: h, animationDelay: (i * 0.09) + 's' }} />)}
  </div>;
}

function Steps({ session }) {
  if (!session.steps.length && session.history.length < 2) return null
  return <section className="method">
    {!!session.steps.length && <>
      <h3><NotebookPen size={21} aria-hidden="true" />तुम्हारे शब्द, तुम्हारा हिसाब</h3>
      <ol>{session.steps.map(step => <li key={step.id}>
        <div>
          <q>{step.quote}</q>
          {step.answerQuote && <p className="step-note">तुमने जवाब दिया · <q>{step.answerQuote}</q></p>}
          {step.correctionQuote && <p className="step-note">सुधार · <q>{step.correctionQuote}</q></p>}
          {step.status === 'error' && step.statedResult != null && <p className="step-note needs-check">तुम्हारा जवाब · {step.statedResult}</p>}
          {step.status === 'unclear' && <p className="step-note needs-check">इस कदम के बारे में थोड़ा और बताओ।</p>}
          {step.status === 'retracted' && <p className="step-note">तुमने यह कदम बदल दिया।</p>}
        </div>
        <b>{step.equation}</b>
      </li>)}</ol>
    </>}
    {session.history.length > 1 && <details className="history">
      <summary>तुम्हारी बातचीत</summary>
      {session.history.map((text, i) => <p key={i}><q>{text}</q></p>)}
    </details>}
  </section>
}

function App() {
  const [page, setPage] = useState('welcome')
  const [session, setSession] = useState(createSession)
  const [muted, setMuted] = useState(false)
  const [voiceMode, setVoiceMode] = useState(savedVoiceMode)
  const [listening, setListening] = useState(false)
  const [speaking, setSpeaking] = useState(false)
  const [finishing, setFinishing] = useState(false)
  const [micError, setMicError] = useState('')
  const [speechError, setSpeechError] = useState('')
  const [interim, setInterim] = useState('')
  const [typing, setTyping] = useState(false)
  const [draft, setDraft] = useState('')
  const [checking, setChecking] = useState(false)
  const [failedTurn, setFailedTurn] = useState(null)
  const request = useRef(null)
  const voice = useRef(null)
  const latest = useRef(session)
  const mutedRef = useRef(false)
  const voiceModeRef = useRef(voiceMode)
  const textBox = useRef(null)
  const panel = useRef(null)
  const started = page !== 'welcome'
  const paper = page === 'paper'
  const done = page === 'done'

  function say(text, force = false) {
    setSpeechError('')
    if (mutedRef.current && !force) return
    const current = latest.current
    const matchesTurn = current.prompt === text
    const mode = voiceModeRef.current
    if (matchesTurn && needsNextRecording(current, mode)) return
    voice.current?.speak(text, { mode, recording: matchesTurn ? current.audio : null, hearing: matchesTurn && Boolean(current.hearing) })
  }

  function changeVoiceMode(mode) {
    voice.current?.cancelSpeech()
    voiceModeRef.current = mode
    setVoiceMode(mode)
    setSpeechError('')
    try { window.localStorage.setItem(voicePreference, mode) } catch { /* Still applies for this session. */ }
  }

  async function submit(text, details) {
    if (!text.trim() || request.current) return
    const controller = new AbortController()
    request.current = controller
    voice.current.cancelListening()
    voice.current.cancelSpeech()
    setChecking(true)
    setFailedTurn(null)
    setInterim('')
    setMicError('')
    try {
      const next = await respond(latest.current, text.trim(), details, { signal: controller.signal, voiceMode: voiceModeRef.current })
      if (controller.signal.aborted) return
      latest.current = next
      setSession(next)
      setDraft('')
      if (next.ready) setTyping(false)
      say(next.prompt)
    } catch (error) {
      if (controller.signal.aborted) return
      setFailedTurn({ text, details, showKeyNotice: error?.code === 'not_configured' })
      say(unavailablePrompt)
    } finally {
      if (request.current === controller) {
        request.current = null
        setChecking(false)
        if (window.matchMedia('(max-width: 740px)').matches) {
          requestAnimationFrame(() => panel.current?.scrollIntoView({block: 'start'}))
        }
      }
    }
  }

  useEffect(() => {
    const audio = createVoice({
      onListening(active) {
        setListening(active)
        if (!active) setFinishing(false)
      },
      onSpeaking: setSpeaking,
      onInterim: setInterim,
      onTranscript: submit,
      onError(message, partial) {
        setMicError(message)
        setInterim(partial || '')
        if (partial) setDraft(partial)
        say(message)
      },
      onSpeechError: setSpeechError,
    })
    voice.current = audio
    return () => {
      request.current?.abort()
      request.current = null
      audio.destroy()
    }
  }, [])

  useEffect(() => {
    if (page === 'paper' || page === 'done') document.getElementById('page-title')?.focus({preventScroll: true})
  }, [page])

  function toggleSound() {
    mutedRef.current = !mutedRef.current
    setMuted(mutedRef.current)
    setSpeechError('')
    if (mutedRef.current) voice.current.cancelSpeech()
    else if (started && !listening && !checking) say(paper ? paperPrompt : done ? finishedPrompt : currentPrompt)
  }

  function replay(text) {
    if (listening) return
    mutedRef.current = false
    setMuted(false)
    say(text, true)
  }

  function start() {
    setPage('guided')
    say(openingQuestion)
    if (!voice.current.supported) setMicError('इस ब्राउज़र में माइक उपलब्ध नहीं है। जवाब लिखकर भी दे सकते हो।')
  }

  function mic() {
    if (request.current) return
    if (listening) {
      setFinishing(true)
      return voice.current.stop()
    }
    setMicError('')
    setSpeechError('')
    setTyping(false)
    voice.current.start()
  }

  function toggleTyping() {
    if (!typing) {
      voice.current.cancelListening()
      voice.current.cancelSpeech()
      if (interim) setDraft(interim)
      setInterim('')
      requestAnimationFrame(() => textBox.current?.focus())
    }
    setTyping(!typing)
  }

  function practice() {
    voice.current.cancelListening()
    setPage('paper')
    window.scrollTo(0, 0)
    say(paperPrompt)
  }

  function clearWork() {
    request.current?.abort()
    request.current = null
    setChecking(false)
    setFailedTurn(null)
    voice.current.cancelListening()
    voice.current.cancelSpeech()
    latest.current = createSession()
    setSession(latest.current)
    setTyping(false)
    setDraft('')
    setInterim('')
    setMicError('')
    setSpeechError('')
    window.scrollTo(0, 0)
  }

  const complete = session.ready
  const hasReply = session.history.length > 0
  const currentPrompt = failedTurn ? unavailablePrompt : session.prompt
  const nextTurnOnly = !failedTurn && needsNextRecording(session, voiceMode)
  const voiceTitle = checking ? 'तुम्हारा तरीका समझ रहे हैं…' : finishing ? 'बात सुन ली…' : listening ? 'सुन रहे हैं…' : started ? 'अपनी बात बताओ' : 'बोलकर बताओ'
  const MicIcon = checking || finishing ? LoaderCircle : listening ? Square : Mic

  return <>
    <Header sound={!muted} toggleSound={toggleSound} />
    {failedTurn?.showKeyNotice && <div className="key-notice">
      <KeyRound size={20} aria-hidden="true" />
      <div role="status">
        <strong lang="en">OpenAI API key not set</strong>
        <p>जवाब जाँचने के लिए सर्वर पर <code>OPENAI_API_KEY</code> सेट करें।</p>
      </div>
      <button type="button" aria-label="सूचना बंद करें" onClick={() => setFailedTurn({ ...failedTurn, showKeyNotice: false })}>
        <X size={18} aria-hidden="true" />
      </button>
    </div>}
    <main className="page">
      <div className="page-heading">
        <h1>आज का अभ्यास<span className="rays" aria-hidden="true"><i /><i /><i /></span></h1>
        <p>हिंदी या <span lang="en">Hinglish</span> में बोलकर अपना तरीका समझाओ।</p>
      </div>
      <div className="workspace">
        <div className="activity">
          {done ? <section className="done-panel">
            <span className="finish-mark"><CheckCheck size={46} aria-hidden="true" /></span>
            <h2 id="page-title" tabIndex={-1}>अभ्यास पूरा हुआ!</h2>
            <p>अपनी कॉपी अपने शिक्षक या घर में किसी बड़े को दिखाओ।</p>
            <button className="button primary" onClick={() => { clearWork(); setPage('welcome') }}>
              <RotateCcw size={19} />फिर से अभ्यास करें
            </button>
          </section> : <>
            <ProblemCard paper={paper} />
            {paper ? <section className="paper-actions">
              <div className="paper-icon"><Pencil size={28} /></div>
              <h3>कॉपी में अपने कदम लिखो</h3>
              <div className="actions">
                <button className="button primary" onClick={() => { clearWork(); setPage('done'); say(finishedPrompt) }}><Check size={20} />हो गया</button>
                <button className="button secondary" onClick={() => replay(paperPrompt)}><Volume2 size={18} />फिर से सुनें</button>
              </div>
            </section> : <div ref={panel} className={failedTurn?.showKeyNotice ? 'key-notice-offset' : undefined}>
              {started && <Steps session={session} />}
              <section className={'voice-panel' + (listening ? ' is-listening' : '')}>
                {hasReply && !failedTurn && <div className={'reply' + (complete ? ' complete' : '')} role="status">
                  <Headphones size={20} aria-hidden="true" /><p>{session.prompt}</p>
                </div>}
                {!complete && <>
                  <div className="voice-visual"><Wave />
                    <button className={'mic' + (checking || finishing ? ' pending' : '')} onClick={started ? mic : start} disabled={checking || finishing}
                      aria-pressed={listening} aria-label={!started ? 'शुरू करें और सवाल सुनें' : listening ? 'बोलना पूरा हुआ' : 'माइक चालू करें'}>
                      <MicIcon size={34} strokeWidth={2.1} fill={MicIcon === Square ? 'currentColor' : 'none'} />
                    </button><Wave flip />
                  </div>
                  <h3 aria-live="polite">{voiceTitle}</h3>
                  {!checking && <p className="voice-instruction">{listening ? 'बात पूरी हो जाए, तो माइक फिर दबाओ।' : started ? 'माइक दबाओ और अपना तरीका बताओ।' : 'पहले सवाल सुनो, फिर अपनी सोच बताओ।'}</p>}
                </>}
                {interim && <p className="transcript">{interim}</p>}
                {!listening && !checking && !complete && (failedTurn || session.lastUtterance) && <p className="transcript"><span>तुमने कहा </span>“{failedTurn?.text || session.lastUtterance}”</p>}
                {failedTurn && <p className="error" role="alert"><CircleHelp size={18} />{unavailablePrompt}</p>}
                {micError && <p className="error" role="alert"><CircleHelp size={18} />{micError}</p>}
                <div className="actions">
                  {!started && <button className="button primary" onClick={start}><Play size={17} fill="currentColor" />शुरू करें</button>}
                  {complete && <button className="button primary" onClick={practice}><Pencil size={18} />अब खुद करें</button>}
                  {failedTurn && !listening && <button className="button primary" onClick={() => submit(failedTurn.text, failedTurn.details)}><RotateCcw size={18} />फिर कोशिश करें</button>}
                  {micError && !complete && <button className="button primary" onClick={mic}><Mic size={18} />माइक फिर आज़माएँ</button>}
                  <button className={'button secondary' + (speaking ? ' playing' : '')} disabled={listening || checking || nextTurnOnly} aria-describedby={nextTurnOnly ? 'next-voice-note' : undefined} onClick={() => replay(currentPrompt)}>
                    <Volume2 size={started ? 18 : 19} />{started ? 'फिर से सुनें' : 'सवाल सुनें'}
                  </button>
                  {hasReply && <button className="text-button" disabled={listening || checking} onClick={() => replay(openingQuestion)}>मूल सवाल सुनें</button>}
                </div>
                <div className="reply-voice-setting">
                  <label htmlFor="voice-mode">जवाब की आवाज़</label>
                  <select id="voice-mode" lang="en" value={voiceMode} onChange={e => changeVoiceMode(e.target.value)}>
                    <option value="openai">OpenAI voice</option>
                    <option value="device">Device voice</option>
                  </select>
                </div>
                {nextTurnOnly && <p id="next-voice-note" className="voice-error" role="status">इस जवाब की OpenAI रिकॉर्डिंग नहीं बनी। OpenAI voice अगले जवाब से सुनाई देगी।</p>}
                {started && !complete && !listening && <div className="input-options">
                  <button className="text-button" onClick={toggleTyping} disabled={checking} aria-expanded={typing} aria-controls="typed-answer">
                    {typing ? <X size={16} /> : <Keyboard size={17} />}{typing ? 'लिखना बंद करें' : 'लिखकर बताएँ'}
                  </button>
                </div>}
                {typing && !complete && <form className="type-form" id="typed-answer" onSubmit={e => { e.preventDefault(); submit(draft) }}>
                  <label htmlFor="typed-turn">अपना जवाब हिंदी या Hinglish में लिखो</label>
                  <textarea id="typed-turn" ref={textBox} rows={2} value={draft} onChange={e => setDraft(e.target.value)} disabled={checking} />
                  <button className="button primary" disabled={checking || !draft.trim()}><Send size={17} />जवाब भेजें</button>
                </form>}
              </section>
            </div>}
          </>}
          {speechError && !muted && <p className="voice-error" role="status">{speechError}</p>}
        </div>
        <PracticeMap phase={page} complete={complete} />
      </div>
    </main>
  </>
}

createRoot(document.getElementById('root')).render(<App />)
