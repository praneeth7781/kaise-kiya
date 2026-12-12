import React, { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowLeft, ArrowRight, AudioLines, BookOpen, Check, ChevronDown, CircleHelp, Delete, Dices,
  Download, Keyboard, Languages, Lightbulb, ListOrdered, LoaderCircle, Mic, Pencil, Play, RotateCcw,
  Send, Share, Square, SquarePlus, Volume2, VolumeX, X
} from 'lucide-react'
import '@fontsource-variable/baloo-2/wght.css'
import '@fontsource-variable/bricolage-grotesque/wght.css'
import '@fontsource-variable/noto-sans-devanagari/wght.css'
import { makeLesson, questionFor } from './lesson.js'
import { createVoice } from './voice.js'
import { methods, spokenEquation, voiceCommand } from './coaching.js'
import {
  activeLesson, changeMethod, currentPrompt, giveHint, nextStage, phases,
  startRun, takeTurn, visibleRows
} from './practice.js'
import { useFamily } from './useFamily.js'
import { FamilyPanel, familyTitle } from './Family.jsx'
import { recommendation, recordRun, recordTeaching, spokenStory } from './workbook.js'
import { Avatar, Books, Dialog, Journey, LearnerNames, PracticeInfo, ProblemCard, Summary, Working } from './Notebook.jsx'
import { Chiku, MethodBook, Neighbourhood, Teaching } from './Neighbourhood.jsx'
import { startTeaching, teachingPrompt, teachTurn, interpretTeaching } from './teaching.js'
import { inviteNotation, notationTurn } from './notation.js'
import { PaperCheck } from './PaperCheck.jsx'
import { useInstall } from './useInstall.js'
import { copy, CopyContext, useCopy } from './copy.js'
import './style.css'
import './neighbourhood.css'

const waveHeights = [5, 11, 17, 10, 24, 35, 19, 27, 12, 7]

function Wave({ flip }) {
  return <div aria-hidden className={'wave ' + (flip ? 'flip' : '')}>
    {waveHeights.map((height, i) => <i key={i} style={{ height, animationDelay: (i * .09) + 's' }} />)}
  </div>
}

function StoryPicker({ story, choose, customise, begin, book, resume, listen, speaking, teach, install, parent, signedIn }) {
  const ui = useCopy()
  const { saved } = book
  const next = recommendation(book)
  const suggested = !saved && next.method && ['item','quantity','rate'].every(key => next.story[key] === story[key])
  function shuffle() {
    const rate = 11 + (story.rate - 11 + 1 + Math.floor(Math.random() * 88)) % 89
    choose(makeLesson(story.item, rate, 2 + Math.floor(Math.random() * 8)))
  }
  return <section className="workspace picker">
    <div className="paper">
      <ProblemCard lesson={story}>
        <button className="listen-link" onClick={listen}><Volume2 size={20} />{ui.listen}</button>
      </ProblemCard>
      <div className="grid-paper">
        <h2>{ui.heading}</h2>
        <Neighbourhood story={story} choose={choose} book={book} />
        <div className="pick-actions">
          <button className="listen-link" onClick={shuffle}><Dices size={18} />{ui.shuffle}</button>
          <button className="listen-link" onClick={customise}><Pencil size={16} />{ui.custom}</button>
        </div>
      </div>
    </div>
    <div className="start-area">
      {saved && <button className="resume" onClick={resume}>
        <BookOpen size={22} /><span>{ui.resume}<small>{ui.stories[saved.story.item].title} · {ui.phaseTitles[phases.indexOf(saved.phase)]}</small></span><ArrowRight size={20} />
      </button>}
      <div className="welcome">
        <Chiku mood={speaking ? 'talking' : 'hello'} />
        <p>{!suggested ? ui.howToStart : next.reviewExtras ? ui.countExtras : ui.tryAgain(ui.methods[next.method])}</p>
      </div>
      <button className={'button start ' + (saved ? 'secondary' : 'primary')} onClick={begin}>
        <Play size={18} fill="currentColor" />{saved ? ui.newPractice : ui.start}
      </button>
      <small>{ui.intro}</small>
      {install && <button className="listen-link install-app" onClick={install}><Download size={17} />{ui.install}</button>}
      <MethodBook book={book} teach={teach} />
      <button className="listen-link parent-login" onClick={parent}>
        {signedIn ? familyTitle(ui.language) : ui.language === 'en' ? 'Parent sign in' : 'माता-पिता साइन इन करें'}
      </button>
    </div>
  </section>
}

function NumberPad({ draft, setDraft, submit }) {
  const ui = useCopy()
  return <form className="number-pad" onSubmit={event => { event.preventDefault(); submit(draft) }}>
    <div className="entry">
      <input aria-label={ui.answer} placeholder={ui.answer} value={draft} maxLength={4000}
        onChange={event => setDraft(event.target.value)} autoComplete="off" />
      <button type="button" aria-label={ui.eraseDigit} onClick={() => setDraft(draft.slice(0, -1))}><Delete size={21} /></button>
    </div>
    <div className="keys">
      {['1', '2', '3', '+', '4', '5', '6', '−', '7', '8', '9', '×', '0', '='].map(key =>
        <button type="button" key={key} className={'+−×='.includes(key) ? 'operator' : ''}
          onClick={() => setDraft((draft + key).slice(0, 4000))}>{key}</button>)}
      <button className="button primary" disabled={!draft.trim()}>{ui.check}<Check size={18} /></button>
    </div>
  </form>
}

function App() {
  const family = useFamily()
  return <Practice key={family.epoch} family={family} />
}

function Practice({ family }) {
  const { data, setData, online, storageError } = family
  const language = data.language === 'en' ? 'en' : 'hi'
  const otherLanguage = language === 'hi' ? 'en' : 'hi'
  const ui = copy[language]
  const book = data.books[data.active]
  const name = data.names?.[data.active]
  const [story, setStory] = useState(() => recommendation(book).story)
  const [run, setRun] = useState(() => book.saved)
  const [dialog, setDialog] = useState(null)
  const install = useInstall(showDialog)
  const [game, setGame] = useState(null)
  const [custom, setCustom] = useState(null)
  const [listening, setListening] = useState(false)
  const [speaking, setSpeaking] = useState(false)
  const [finishing, setFinishing] = useState(false)
  const [micError, setMicError] = useState('')
  const [speechError, setSpeechError] = useState('')
  const [interim, setInterim] = useState('')
  const [typing, setTyping] = useState(false)
  const [draft, setDraft] = useState('')
  const [checking, setChecking] = useState(false)
  const [slow, setSlow] = useState(false)
  const [failed, setFailed] = useState(null)
  const [reading, setReading] = useState(-1)
  const request = useRef(null)
  const voice = useRef(null)
  const submitRef = useRef(null)
  const textBox = useRef(null)
  const panel = useRef(null)
  const paper = useRef(null)
  const done = run?.phase === 'done'
  const teachMethod = done && (run.attempts.find(a => book.progress?.examples?.[a.method])?.method ||
    Object.keys(book.progress?.examples || {})[0])
  const translating = run?.notation?.pending
  const ready = run?.session.ready && !translating
  const lesson = run && activeLesson(run)
  const question = questionFor(lesson || story, language)
  const prompt = done ? ui.finishedPrompt : run ? currentPrompt(run, language) : question
  const at = run && phases.indexOf(run.phase)
  const busy = checking || finishing
  const unsure = (translating && run.notation.feedback) || run?.pendingNumber || run?.session.hearing || run?.coach?.wrong != null ||
    run?.session.steps.some(row => row.status === 'error' || row.status === 'unclear')
  const mood = listening ? 'listening' : busy ? 'thinking' : ready ? 'happy' :
    unsure || micError || failed ? 'curious' : speaking ? 'talking' : 'hello'
  const MicIcon = busy ? LoaderCircle : listening ? Square : Mic

  useEffect(() => {
    document.documentElement.lang = language
    document.title = 'Kaise Kiya? · ' + ui.pageTitle
    document.querySelector('meta[name="description"]').content = ui.description
    const audio = createVoice({
      language,
      onListening(active) {
        setListening(active)
        if (!active) setFinishing(false)
      },
      onSpeaking: setSpeaking,
      onInterim: setInterim,
      onTranscript: (text, details) => submitRef.current(text, details),
      onError(message, partial) {
        setMicError(message)
        setInterim(partial || '')
        if (partial) setDraft(partial)
      },
      onSpeechError(message) {
        setReading(-1)
        setSpeechError(message)
      }
    })
    voice.current = audio
    return () => audio.destroy()
  }, [language, ui])

  useEffect(() => () => request.current?.abort(), [])

  function stopAudio() {
    setReading(-1)
    voice.current.cancelSpeech()
    voice.current.cancelListening()
    setMicError('')
    setSpeechError('')
    setInterim('')
  }

  function stopChecking() {
    request.current?.abort()
    request.current = null
    setChecking(false)
    setSlow(false)
  }

  function resetControls() {
    stopChecking()
    stopAudio()
    setTyping(false)
    setDraft('')
    setFailed(null)
    setDialog(null)
  }

  function say(text, kind = 'fixed', replay = false) {
    setReading(-1)
    setSpeechError('')
    if (replay && data.muted) setData(value => ({ ...value, muted: false }))
    if (!data.muted || replay) voice.current.speak(text, kind)
  }

  function readStep(index, all) {
    const rows = visibleRows(run)
    const row = rows[index]
    if (!row) return setReading(-1)
    setSpeechError('')
    if (data.muted) setData(value => ({ ...value, muted: false }))
    setReading(index)
    const text = [row.correctionQuote || row.quote, row.equation]
      .map(part => spokenEquation(part, language)).join(language === 'en' ? '. ' : '। ')
    voice.current.speak(text, 'tutor', () => all ? readStep(index + 1, true) : setReading(-1))
  }

  function announce(next) {
    if (next.phase === 'done') return say(ui.finishedPrompt)
    const kind = next.session.hearing ? 'hearing' : next.session.history.length ? 'tutor' : 'fixed'
    const cue = next.session.ready && !next.notation?.pending ? ' ' + ui.nextCue : ''
    say(currentPrompt(next, language) + cue, kind)
  }

  function apply(next) {
    setRun(next)
    setData(value => recordRun(value, next))
    setFailed(null)
    setDraft('')
    setInterim('')
    setMicError('')
    if (next.session.ready) setTyping(false)
    announce(next)
    if (next.phase !== run?.phase) window.scrollTo(0, 0)
    else requestAnimationFrame(() => panel.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }))
  }

  function goHome(nextData = data) {
    resetControls()
    setRun(null)
    setStory(recommendation(nextData.books[nextData.active]).story)
    window.scrollTo(0, 0)
  }

  function begin(selected) {
    resetControls()
    const { round, level } = recommendation(book)
    apply(startRun(selected, level, round))
    if (!voice.current.supported) setMicError(ui.noMic)
  }

  function resume() {
    resetControls()
    setRun(book.saved)
    announce(book.saved)
  }

  function advance() {
    resetControls()
    if (done) return begin(recommendation(book).story)
    if (ready) apply(nextStage(run))
  }

  function showDialog(name) {
    if (dialog === 'teach') {
      stopChecking()
      setDraft('')
      setGame(null)
    }
    stopAudio()
    if (name === 'custom') setCustom({ ...story })
    setDialog(name)
  }

  function selectBook(index) {
    if (data.active === index) return showDialog(null)
    const next = { ...data, active: index }
    setData(next)
    goHome(next)
  }

  function erase() {
    const books = [...data.books]
    books[data.active] = { saved: null, history: [] }
    const next = { ...data, books }
    setData(next)
    goHome(next)
  }

  function mic() {
    if (request.current) return
    if (listening) {
      setFinishing(true)
      return voice.current.stop()
    }
    setReading(-1)
    setSpeechError('')
    setMicError('')
    setTyping(false)
    voice.current.start(data.autoStop)
  }

  function hint() {
    stopAudio()
    apply(giveHint(run))
  }

  function teach(method) {
    const next = startTeaching(method, book)
    if (!next) return
    resetControls()
    setGame(next)
    setDialog('teach')
    say(teachingPrompt(next, language), 'tutor')
  }

  async function submit(text, details) {
    text = text.trim()
    if (!text || request.current) return
    stopAudio()
    if (dialog === 'custom') {
      const heard = !details?.uncertainNumbers?.length && spokenStory(text, custom.item, language)
      setInterim(text)
      if (!heard) return setMicError(ui.unclearStory)
      setCustom(heard)
      return say(questionFor(heard, language))
    }
    const command = voiceCommand(text)
    if (dialog === 'teach') {
      if (command === 'repeat' || command === 'question') return say(teachingPrompt(game, language), 'tutor', true)
      let next = teachTurn(game, text, details, language)
      if (next.feedback === 'interpret') {
        const controller = new AbortController()
        request.current = controller
        const deadline = setTimeout(() => controller.abort(), 12000)
        setChecking(true)
        next = await interpretTeaching(next, text, language, controller.signal)
        clearTimeout(deadline)
        if (request.current !== controller) return
        stopChecking()
      }
      setGame(next)
      setDraft('')
      setInterim(text)
      if (next.phase === 'done') setData(value => recordTeaching(value, next.method))
      return say(teachingPrompt(next, language), 'tutor')
    }
    if (dialog || !run) return
    if (teachMethod && /^(teach (chiku|cheeku)|चीकू को सिखा[ओऊएँ]*)[.!।]?$/iu.test(text)) return teach(teachMethod)
    if (command === 'repeat') return say(prompt, 'fixed', true)
    if (command === 'question') return say(question, 'fixed', true)
    if (!command && !details?.uncertainNumbers?.length && !run.coach && paper.current?.correct(text)) {
      setDraft('')
      return
    }
    if (translating) {
      const reveal = command === 'next' || /^(show me|show the step|दिखाओ|बताओ|दिखा दो)[.!।]?$/iu.test(text)
      return apply(notationTurn(run, text, details, language, reveal))
    }
    if (command === 'next' && (done || ready)) return advance()
    if (done || ready) return announce(run)
    if (command === 'hint') return hint()
    if (command === 'change') return showDialog('methods')
    if (Object.hasOwn(methods, command) && (lesson.rate % 10 || !['round', 'split'].includes(command))) {
      resetControls()
      return apply(changeMethod(run, command))
    }
    if (command === 'next') return say(ui.methodFirst, 'tutor')

    const controller = new AbortController()
    request.current = controller
    setChecking(true)
    setFailed(null)
    const deadline = setTimeout(() => controller.abort(), 30000)
    const offerHelp = setTimeout(() => {
      if (request.current === controller) setSlow(true)
    }, 5000)
    try {
      const next = await takeTurn(run, text, details, { language, signal: controller.signal })
      if (request.current === controller) apply(inviteNotation(next))
    } catch (error) {
      if (request.current !== controller) return
      setFailed({ text, details, missingKey: error?.code === 'not_configured' })
      say(ui.retryPrompt)
    } finally {
      clearTimeout(deadline)
      clearTimeout(offerHelp)
      if (request.current === controller) {
        request.current = null
        setChecking(false)
        setSlow(false)
      }
    }
  }
  submitRef.current = submit

  function toggleTyping() {
    if (!typing) {
      setDraft(interim || failed?.text || draft)
      stopAudio()
      requestAnimationFrame(() => textBox.current?.focus())
    }
    setTyping(!typing)
  }

  const customLesson = custom && makeLesson(custom.item, Number(custom.rate), Number(custom.quantity))
  const canHelp = !ready && !translating && !run?.session.hearing && !run?.pendingNumber
  const lastTurn = run?.session.lastUtterance
  const alreadyShown = run?.coach && (lastTurn === run.coach.rows.at(-1)?.quote || lastTurn === run.coach.wrong?.toString())
  const transcript = failed?.text || (!translating && !alreadyShown && lastTurn)
  const activeMic = <button className={'mic' + (busy ? ' pending' : '')} onClick={mic}
    disabled={busy} aria-pressed={listening} aria-label={listening ? ui.micStop : ui.micStart}>
    <MicIcon size={21} strokeWidth={2.1} fill={listening && !busy ? 'currentColor' : 'none'} />
    {run && !done && !ready && !dialog && !busy && <span>{listening ? ui.micStop : ui.speak}</span>}
  </button>

  return <CopyContext.Provider value={ui}>
    <header className="topbar"><div className="topbar-inner">
      <button className="brand" onClick={() => goHome()} aria-label={ui.home}>
        <AudioLines size={22} />Kaise Kiya<span>?</span>
      </button>
      {!done && <Journey run={run} />}
      <div className="settings">
        <button className="language-toggle" lang={otherLanguage} disabled={busy}
          onClick={() => {
            if (listening && interim) setDraft(interim)
            stopAudio()
            setData(value => ({ ...value, language: otherLanguage }))
          }}>
          <Languages size={18} aria-hidden />{language === 'hi' ? 'English' : 'हिन्दी'}
        </button>
        <button className="sound-toggle" aria-label={data.muted ? ui.soundOn : ui.soundOff} aria-pressed={!data.muted}
          onClick={() => {
            if (!data.muted) {
              voice.current.cancelSpeech()
              setReading(-1)
              setSpeechError('')
              setData(value => ({ ...value, muted: true }))
            } else if (listening || checking) setData(value => ({ ...value, muted: false }))
            else say(prompt, 'fixed', true)
          }}>
          {data.muted ? <VolumeX size={20} /> : <Volume2 size={20} />}
        </button>
        <button className="my-book" aria-label={name ? name + ' · ' + ui.books : ui.books} aria-haspopup="dialog"
          disabled={checking} onClick={() => showDialog('books')}>
          <Avatar index={data.active} /><bdi className={name ? undefined : 'unnamed'}>{name || ui.books}</bdi><ChevronDown size={15} />
        </button>
      </div>
    </div></header>
    <main className="page">
      {storageError && <p className="error">{ui.storageError}</p>}
      {!online && <p className="error">{ui.offline}</p>}
      {family.id && ['expired','conflict','failed'].includes(family.status) &&
        <button className="error" disabled={busy} onClick={() => showDialog('family')}>
          {language === 'en' ? 'Sync paused · Review family profiles' : 'सिंक रुका है · परिवार की प्रोफ़ाइल देखें'}
        </button>}
      {done ? <>
        <Summary attempts={run.attempts} another={advance} home={() => goHome()}>
          <MethodBook book={book} teach={teach} />
        </Summary>
        {!dialog && <div className="command-mic">{activeMic}<span>{listening ? ui.listening : teachMethod ? ui.sayTeach : ui.sayAnother}</span></div>}
        {micError && <p className="error">{micError}</p>}
      </> : <>
        {!run ? <StoryPicker story={story} choose={value => { stopAudio(); setStory(value) }}
          customise={() => showDialog('custom')} begin={() => book.saved ? showDialog('replace') : begin(story)}
          parent={() => showDialog('family')} signedIn={!!family.id}
          book={book} resume={resume} listen={() => say(question, 'fixed', true)} speaking={speaking} teach={teach}
          install={install && (() => { stopAudio(); install() })} /> :
          <section className="workspace">
            <div className="paper">
              <ProblemCard lesson={lesson} phase={run.phase} coach={run.coach} method={run.coach?.method || run.method}>
                <button className="back" aria-label={ui.back} onClick={() => goHome()}><ArrowLeft size={18} /><span>{ui.back}</span></button>
                {!listening && !busy && !ready && (run.session.history.length > 0 || run.coach?.rows.length > 0) &&
                  <button className="text-button" aria-label={ui.restart} title={ui.restart} onClick={() => showDialog('restart')}><RotateCcw size={18} /></button>}
                {!listening && !busy && !ready && <button className="listen-link"
                  aria-label={prompt === question ? ui.replay : ui.original} onClick={() => say(question, 'fixed', true)}><Volume2 size={21} /></button>}
              </ProblemCard>
              <div className="grid-paper">
                <Working run={run} reading={reading} read={readStep} disabled={listening || busy} />
                <div className={'reply' + (ready ? ' complete' : '')} role="status">
                  <Chiku mood={mood} />
                  <p>{prompt === question ? ui.explain : prompt}</p>
                  {!listening && !busy && (prompt !== question || ready) &&
                    <button className={'listen-link' + (speaking ? ' playing' : '')} aria-label={ui.replay}
                      onClick={() => say(prompt, 'fixed', true)}><Volume2 size={20} /></button>}
                </div>
                {translating && !listening && !busy && <div className="tools">
                  <button className="listen-link" onClick={() => submit('show me')}><Lightbulb size={18} />{ui.showStep}</button>
                </div>}
                {run.phase === 'solo' && <PaperCheck ref={paper} lesson={lesson} session={run.session} say={say} disabled={busy || listening}/>}
                {!listening && !busy && canHelp && <div className="tools">
                  <button className="listen-link" onClick={hint}><Lightbulb size={18} />{ui.hint}</button>
                  <button className="text-button" onClick={() => showDialog('methods')}><ListOrdered size={17} />{run.coach ? ui.changeMethod : ui.stepByStep}</button>
                </div>}
              </div>
            </div>
            <section className={'voice-panel' + (listening ? ' is-listening' : '')} ref={panel}>
              {ready && <button className="button primary advance" onClick={advance}>
                {at === 0 ? ui.sameMethod : at === 1 ? ui.onYourOwn : ui.review}<ArrowRight size={20} />
              </button>}
              {ready && <div className="command-mic">{activeMic}<span>{listening ? ui.listening : ui.sayNext}</span></div>}
              {!ready && (listening || busy) && <>
                <div className="voice-visual"><Wave />{activeMic}<Wave flip /></div>
                <h3 aria-live="polite">{checking ? ui.checking : finishing ? ui.finishing : ui.listening}</h3>
              </>}
              {slow && <button className="listen-link" onClick={() => {
                stopChecking()
                showDialog('methods')
              }}>{ui.skipWait}</button>}
              {!ready && !busy && listening && <p>{data.autoStop ? ui.pause : ui.tapToStop}</p>}
              {interim && <p className="transcript">{interim}</p>}
              {!ready && !listening && !checking && transcript &&
                <p className="transcript"><span>{ui.youSaid}</span> “{transcript}”</p>}
              {failed && <p className="error" role="alert"><CircleHelp size={18} />{failed.missingKey ? ui.missingKey : ui.retryPrompt}</p>}
              {micError && <p className="error" role="alert"><CircleHelp size={18} />{micError}</p>}
              {!listening && !busy && failed && <button className="button primary" onClick={() => submit(failed.text, failed.details)}><RotateCcw size={17} />{ui.retry}</button>}
              {!typing && !ready && !listening && !busy && <NumberPad draft={draft} setDraft={setDraft} submit={submit} />}
              {typing && !ready && <form className="type-form" onSubmit={event => { event.preventDefault(); submit(draft) }}>
                <label htmlFor="typed-turn">{ui.typeLabel}</label>
                <textarea id="typed-turn" ref={textBox} rows={2} value={draft} maxLength={4000} onChange={event => setDraft(event.target.value)} disabled={checking} />
                <button className="button primary" disabled={checking || !draft.trim()}><Send size={17} />{ui.send}</button>
              </form>}
              {!listening && !busy && !ready && <div className="input-methods">
                {activeMic}
                <button onClick={toggleTyping} aria-expanded={typing}>
                  {typing ? <X size={18} /> : <Keyboard size={20} />}{typing ? ui.closeTyping : ui.type}
                </button>
              </div>}
              {run.coach && !ready && !busy && !listening && <small>{ui.sayStep}</small>}
            </section>
          </section>}
        <PracticeInfo run={run} />
      </>}
      {speechError && !data.muted && <p className="voice-error" role="status">{speechError}</p>}
    </main>
    {dialog && <Dialog title={{ custom: ui.customTitle, books: ui.books, family: familyTitle(language), methods: ui.methodTitle, teach: ui.teach,
      iosInstall: ui.install, browserInstall: ui.install, names: ui.editNames,
      erase: ui.eraseTitle, replace: ui.replaceTitle, restart: ui.restartTitle }[dialog]}
      close={() => { if (family.status !== 'busy') showDialog(null) }}>
      {dialog === 'iosInstall' && <div className="install-help">
        <img src="/icons/apple-touch-icon.png" width="66" height="66" alt="Chiku" />
        <p><Share size={19} />{ui.installShare}</p>
        <p><SquarePlus size={19} />{ui.installHome}</p>
        <p><Check size={19} />{ui.installAdd}</p>
      </div>}
      {dialog === 'browserInstall' && <p>{ui.installMenu}</p>}
      {dialog === 'teach' && <Teaching game={game} prompt={teachingPrompt(game, language)} busy={busy}
        listening={listening} speaking={speaking} replay={() => say(teachingPrompt(game, language), 'tutor', true)}
        finish={() => showDialog(null)}>
        <div className="command-mic">{activeMic}<span>{busy ? ui.checking : listening ? ui.micStop : ui.speak}</span></div>
        {interim && <p className="transcript">{interim}</p>}
        {micError && <p className="error" role="alert">{micError}</p>}
        {!listening && !busy && <NumberPad draft={draft} setDraft={setDraft} submit={submit} />}
      </Teaching>}
      {dialog === 'family' && <FamilyPanel family={family} back={() => showDialog('books')} />}
      {dialog === 'names' && <LearnerNames family={family} back={() => showDialog('books')} />}
      {dialog === 'books' && <Books data={data} family={family} openFamily={() => showDialog('family')} switchBook={selectBook} erase={() => showDialog('erase')}
        editNames={() => showDialog('names')}
        toggleAuto={() => setData(value => ({ ...value, autoStop: !value.autoStop }))} />}
      {dialog === 'custom' && <>
        <p className="muted">{ui.storyExample}</p>
        <div className="command-mic">{activeMic}<span>{listening ? ui.listening : ui.speakStory}</span></div>
        {interim && <p className="transcript">{interim}</p>}
        {micError && <p className="error">{micError}</p>}
        <div className="fields">
          <label>{ui.item}<select value={custom.item} onChange={e => setCustom({ ...custom, item: e.target.value })}>
            {Object.entries(ui.stories).map(([item, props]) => <option key={item} value={item}>{props.title}</option>)}
          </select></label>
          <label>{ui.price}<input type="number" min="11" max="99" value={custom.rate} onChange={e => setCustom({ ...custom, rate: e.target.value })} /></label>
          <label>{ui.quantity}<input type="number" min="2" max="9" value={custom.quantity} onChange={e => setCustom({ ...custom, quantity: e.target.value })} /></label>
        </div>
        <p className="sample">{customLesson ? questionFor(customLesson, language) : ui.range}</p>
        <button className="button primary" disabled={!customLesson || listening}
          onClick={() => { setStory(customLesson); showDialog(null) }}>{ui.selectStory} <Check size={18} /></button>
      </>}
      {dialog === 'methods' && <>
        <p className="muted">{ui.methodIntro}</p>
        {Object.entries(ui.methods).filter(([id]) => id !== 'groups' && (lesson.rate % 10 || !['round', 'split'].includes(id))).map(([id, label]) =>
          <button className="method-choice" key={id} onClick={() => { resetControls(); apply(changeMethod(run, id)) }}>{label}<ArrowRight size={18} /></button>)}
      </>}
      {['erase', 'replace', 'restart'].includes(dialog) && <>
        <p>{dialog === 'erase' ? (family.id
          ? (language === 'en' ? 'Syncing will erase this child’s practice on every device.' : 'सिंक करने पर इस बच्चे का अभ्यास सभी डिवाइस से मिट जाएगा।')
          : ui.eraseBody) :
          dialog === 'replace' ? ui.replaceBody : ui.restartBody}</p>
        <div className="actions">
          <button className="button secondary" onClick={() => showDialog(null)}>{ui.back}</button>
          <button className="button primary" onClick={() => {
            if (dialog === 'erase') return erase()
            if (dialog === 'replace') return begin(story)
            resetControls()
            const empty = startRun(lesson)
            apply({ ...run, session: empty.session, coach: null, notation: null, pendingNumber: false })
          }}>{dialog === 'erase' ? ui.erase : ui.start}</button>
        </div>
      </>}
    </Dialog>}
  </CopyContext.Provider>
}

createRoot(document.getElementById('root')).render(<App />)

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => {})
}
