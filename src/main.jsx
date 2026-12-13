import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowLeft, ArrowRight, AudioLines, BookOpen, Calculator, Check, ChevronDown, ChevronRight, CircleHelp, Delete, Dices,
  Download, Keyboard, Languages, Lightbulb, ListOrdered, LoaderCircle, Mic, Pencil, PenLine, Play, RotateCcw,
  Send, Share, Square, SquarePlus, UserRound, Volume2, VolumeX, X
} from 'lucide-react'
import '@fontsource-variable/baloo-2/wght.css'
import '@fontsource-variable/inter/wght.css'
import '@fontsource-variable/bricolage-grotesque/wght.css'
import '@fontsource-variable/noto-sans-devanagari/wght.css'
import '@fontsource-variable/noto-sans-telugu/wght.css'
import { languages, languageFor } from './languages.js'
import { normalizeDigits } from './numbers.js'
import { makeLesson, questionFor } from './lesson.js'
import { createVoice, watchVoiceMode } from './voice.js'
import { lessonAudioTag } from './audioTags.js'
import { approaches, spokenEquation, voiceCommand } from './coaching.js'
import {
  activeLesson, changeMethod, currentPrompt, giveHint, nextStage, phases,
  startRun, takeTurn, visibleRows
} from './practice.js'
import { useFamily } from './useFamily.js'
import { FamilyPanel } from './Family.jsx'
import { avatarFor, practiceDays, recommendation, recordRun, recordTeaching, spokenStory, suggestion } from './workbook.js'
import { Whiteboard } from './Whiteboard.jsx'
import { ChikuStage, Home, ListenPill, Places, Reward, Sheet, shuffleStory, SoundBars, TabBar } from './Screens.jsx'
import { Dialog, Journey, PracticeInfo, ProblemCard, Summary, Working } from './Notebook.jsx'
import { Avatar, AvatarPicker, LearnerNames, Profile } from './Profile.jsx'
import { Chiku, MethodBook, Neighbourhood, Teaching } from './Neighbourhood.jsx'
import { startTeaching, teachingPrompt, teachTurn, interpretTeaching } from './teaching.js'
import { inviteNotation, notationTurn } from './notation.js'
import { PaperCheck } from './PaperCheck.jsx'
import { useInstall } from './useInstall.js'
import { copy, CopyContext, useCopy } from './copy.js'
import './style.css'
import './neighbourhood.css'
import './mobile.css'
import './theme.css'
import './screens.css'

const phone = window.matchMedia('(max-width: 760px)')
function watchPhone(notify) {
  phone.addEventListener('change', notify)
  return () => phone.removeEventListener('change', notify)
}
const waveHeights = [5, 11, 17, 10, 24, 35, 19, 27, 12, 7]

function Wave({ flip }) {
  return <span aria-hidden className={'wave ' + (flip ? 'flip' : '')}>
    {waveHeights.map((height, i) => <i key={i} style={{ height, animationDelay: (i * .09) + 's' }} />)}
  </span>
}

function StoryOptions({ story, choose, customise, book }) {
  const ui = useCopy()
  const shuffle = () => choose(shuffleStory(story, book))
  return <>
    <Neighbourhood story={story} choose={choose} book={book} />
    <div className="pick-actions">
      <button className="listen-link" onClick={shuffle}><Dices size={18} />{ui.shuffle}</button>
      <button className="listen-link" onClick={customise}><Pencil size={16} />{ui.custom}</button>
    </div>
  </>
}

function StoryPicker({ story, choose, customise, begin, book, resume, listen, speaking, teach, install, parent, signedIn }) {
  const ui = useCopy()
  const { saved } = book
  const next = recommendation(book)
  const suggested = !saved && next.method && next.story.question === story.question
  const pickUp = saved && <button className="resume" onClick={resume}>
    <BookOpen size={22} /><span>{ui.resume}<small>{ui.stories[saved.story.item].title} · {ui.phaseTitles[phases.indexOf(saved.phase)]}</small></span><ArrowRight size={20} />
  </button>
  return <section className="workspace picker">
    <div className="paper">
      <ProblemCard lesson={story}>
        <button className="listen-link" onClick={listen}><Volume2 size={20} />{ui.listen}</button>
      </ProblemCard>
      <div className="grid-paper">
        <h2>{ui.heading}</h2>
        <StoryOptions story={story} choose={choose} book={book} customise={customise} />
      </div>
    </div>
    <div className="start-area">
      {pickUp}
      <div className="welcome">
        <Chiku mood={speaking ? 'talking' : 'hello'} />
        <p>{suggested ? suggestion(next, ui) : ui.howToStart}</p>
      </div>
      <button className={'button start ' + (saved ? 'secondary' : 'primary')} onClick={() => begin()}>
        <Play size={18} fill="currentColor" />{saved ? ui.newPractice : ui.start}
      </button>
      <small>{ui.intro}</small>
      {install && <button className="listen-link install-app" onClick={install}><Download size={17} />{ui.install}</button>}
      <MethodBook book={book} teach={teach} />
      <button className="listen-link parent-login" onClick={parent}>
        {signedIn ? ui.familyTitle : ui.parentLogin}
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
      {['1', '2', '3', '+', '4', '5', '6', '−', '7', '8', '9', '×', '÷', '0', '='].map(key =>
        <button type="button" key={key} className={'+−×÷='.includes(key) ? 'operator' : ''}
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
  const mobile = useSyncExternalStore(watchPhone, () => phone.matches)
  const { data, setData, online, storageError } = family
  const language = languageFor(data.language)
  const ui = copy[language]
  const book = data.books[data.active]
  const name = data.names?.[data.active]
  const [story, setStory] = useState(() => recommendation(book).story)
  const [run, setRun] = useState(() => book.saved)
  const [view, setView] = useState('practice')
  const profile = view !== 'practice'
  const placesView = mobile && view === 'places'
  const homeScreen = mobile && !run
  const notebook = mobile && view === 'notebook'
  const replacement = useRef(null)
  const [dialog, setDialog] = useState(null)
  const install = useInstall(showDialog)
  const [game, setGame] = useState(null)
  const [custom, setCustom] = useState(null)
  const [listening, setListening] = useState(false)
  const [startingMic, setStartingMic] = useState(false)
  const micStatus = startingMic ? ui.startingMic : ui.listening
  const [speaking, setSpeaking] = useState(false)
  const [spoken, setSpoken] = useState('')
  const [finishing, setFinishing] = useState(false)
  const [micError, setMicError] = useState('')
  const [speechError, setSpeechError] = useState('')
  const [interim, setInterim] = useState('')
  const [input, setInput] = useState('mic')
  const typing = input === 'text'
  const drawing = input === 'board'
  const keypad = !typing && !drawing && (!mobile || input === 'pad')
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
    document.querySelector('meta[name="description"]').content = ui.description
    const audio = createVoice({
      language,
      onListening(active, starting = false) {
        setStartingMic(starting)
        setListening(active)
        if (!active) setFinishing(false)
      },
      onSpeaking: setSpeaking,
      onInterim: setInterim,
      onTranscript: (text, details) => submitRef.current(text, details),
      onError(message, partial) {
        setInput('pad')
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
    const stopWatching = watchVoiceMode(provider => {
      audio.setProvider(provider)
      setReading(-1)
      setSpeechError('')
    })
    return () => {
      stopWatching()
      audio.destroy()
    }
  }, [language, ui])

  useEffect(() => () => request.current?.abort(), [])

  useEffect(() => {
    document.title = 'Kaise Kiya? · ' + (notebook ? ui.myNotebook : placesView ? ui.places : profile ? mobile ? ui.profile : ui.myProgress : ui.pageTitle)
  }, [profile, mobile, notebook, placesView, ui])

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
    setInput('mic')
    setDraft('')
    setFailed(null)
    setDialog(null)
  }

  function say(text, kind = 'fixed', replay = false, audioTag) {
    setReading(-1)
    setSpeechError('')
    if (replay && data.muted) setData(value => ({ ...value, muted: false }))
    setSpoken(text)
    if (!data.muted || replay) voice.current.speak(text, kind, { audioTag })
  }

  function readStep(index, all) {
    const rows = visibleRows(run)
    const row = rows[index]
    if (!row) return setReading(-1)
    setSpeechError('')
    if (data.muted) setData(value => ({ ...value, muted: false }))
    setSpoken('')
    setReading(index)
    const text = [row.correctionQuote || row.quote, row.equation]
      .map(part => spokenEquation(part, language)).join(language === 'hi' ? '। ' : '. ')
    voice.current.speak(text, 'notebook', { onDone: () => all ? readStep(index + 1, true) : setReading(-1) })
  }

  function announce(next, replay = false) {
    if (!next) return say(question, 'fixed', replay)
    if (next.phase === 'done') return say(ui.finishedPrompt, 'fixed', replay, lessonAudioTag(next))
    const kind = next.session.hearing ? 'hearing' : next.session.history.length ? 'tutor' : 'fixed'
    const cue = !replay && next.session.ready && !next.notation?.pending ? ' ' + ui.nextCue : ''
    say(currentPrompt(next, language) + cue, kind, replay, lessonAudioTag(next))
  }

  function announceTeaching(next, replay = false) {
    const audioTag = next.phase === 'done' ? 'giggles' : next.feedback ? undefined : 'curious'
    say(teachingPrompt(next, language), 'tutor', replay, audioTag)
  }

  function apply(next, announceTurn = true) {
    setRun(next)
    setData(value => recordRun(value, next))
    setFailed(null)
    setDraft('')
    setInterim('')
    setMicError('')
    if (next.session.ready) setInput('mic')
    if (announceTurn) announce(next)
    if (next.phase !== run?.phase) window.scrollTo(0, 0)
    else requestAnimationFrame(() => panel.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }))
  }

  function showView(next) {
    showDialog(null)
    setView(next)
    window.scrollTo(0, 0)
  }

  // Every way into a lesson on the phone (a place, Start, Continue, new numbers or
  // your own question) opens the same lesson screen. The place in progress resumes.
  function ask(selected, fresh = false) {
    showView('practice')
    if (book.saved && !fresh && book.saved.story.item === selected.item) return resume()
    setStory(selected)
    if (!book.saved) return begin(selected)
    replacement.current = undefined
    showDialog('replace')
  }

  const openTab = showView

  function startFromProfile(selected) {
    showView('practice')
    if (book.saved) resume()
    else begin(selected)
  }

  function resetPractice(nextData, selected) {
    resetControls()
    setRun(null)
    setStory(selected || recommendation(nextData.books[nextData.active]).story)
    window.scrollTo(0, 0)
  }

  function goHome(selected) {
    setView('practice')
    resetPractice(data, selected)
  }

  function begin(selected, mode) {
    resetControls()
    const { round, level } = recommendation(book, selected.kind || 'mangoes')
    apply(startRun(selected, level, round), !mode)
    if (mode === 'mic') mic()
    else if (mode === 'pad') setInput('pad')
    else if (!voice.current.supported) {
      setInput('pad')
      setMicError(ui.noMic)
    }
  }

  function startStory(mode) {
    if (!book.saved) return begin(story, mode)
    replacement.current = mode
    showDialog('replace')
  }

  function resume() {
    if (run !== book.saved) resetControls()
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
    if (name === 'custom') setCustom(story.kind ? makeLesson('mangoes', 48, 3) : { ...story })
    setDialog(name)
  }

  function selectBook(index) {
    if (data.active === index) return
    const next = { ...data, active: index }
    setData(next)
    resetPractice(next)
  }

  function erase() {
    const books = [...data.books]
    books[data.active] = { saved: null, history: [] }
    const next = { ...data, books }
    setData(next)
    resetPractice(next)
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
    setInput('mic')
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
    announceTeaching(next)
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
      if (command === 'repeat' || command === 'question') return announceTeaching(game, true)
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
      return announceTeaching(next)
    }
    if (dialog || profile || !run) return
    if (teachMethod && /^(చీక[ుూ]కి నేర్పు|teach (chiku|cheeku)|चीकू को सिखा[ओऊएँ]*)[.!।]?$/iu.test(text)) return teach(teachMethod)
    if (command === 'repeat') return announce(run, true)
    if (command === 'question') return say(question, 'fixed', true)
    if (!command && !details?.uncertainNumbers?.length && !run.coach && paper.current?.correct(text)) {
      setDraft('')
      return
    }
    if (translating) {
      const reveal = command === 'next' || /^(show me|show the step|రాసి చూపించు|చూపించు|दिखाओ|बताओ|दिखा दो)[.!।]?$/iu.test(text)
      return apply(notationTurn(run, text, details, language, reveal))
    }
    if (command === 'next' && (done || ready)) return advance()
    if (done || ready) return announce(run)
    if (command === 'hint') return hint()
    if (command === 'change') return showDialog('methods')
    if (approaches(lesson).includes(command)) {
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
      if (request.current === controller) apply(inviteNotation(next, book.history.length))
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

  // On the phone a tool opens below the lesson, so scroll until its bottom edge
  // is on screen and the question moves up out of the way.
  function revealTools(then) {
    requestAnimationFrame(() => requestAnimationFrame(() => {
      then?.()
      if (mobile) panel.current?.scrollIntoView({ block: 'end', behavior: 'smooth' })
    }))
  }

  // The phone keyboard covers the bottom of the page. Once it is up, scroll so the
  // typing box and its send button sit just above it.
  function liftAboveKeyboard() {
    const view = window.visualViewport
    const lift = () => {
      const form = textBox.current?.closest('form')
      if (!form) return
      const bottom = view ? view.offsetTop + view.height : window.innerHeight
      const overflow = form.getBoundingClientRect().bottom - bottom + 12
      if (overflow > 0) window.scrollBy({ top: overflow, behavior: 'smooth' })
    }
    view?.addEventListener('resize', lift, { once: true })
    setTimeout(lift, 400)
  }

  function toggleBoard() {
    if (!drawing) {
      stopAudio()
      revealTools()
    }
    setInput(drawing ? 'mic' : 'board')
  }

  function toggleKeypad() {
    if (!keypad) revealTools()
    setInput(keypad ? 'mic' : 'pad')
  }

  function toggleTyping() {
    if (!typing) {
      setDraft(interim || failed?.text || draft)
      stopAudio()
      if (mobile) requestAnimationFrame(() => {
        textBox.current?.focus()
        liftAboveKeyboard()
      })
      else requestAnimationFrame(() => textBox.current?.focus())
    }
    setInput(typing ? 'mic' : 'text')
  }

  const customLesson = custom && makeLesson(custom.item, Number(custom.rate), Number(custom.quantity))
  function changeNumber(key, value) {
    const digits = normalizeDigits(value)
    if (/^\d*$/.test(digits)) setCustom({ ...custom, [key]: digits })
  }
  const canHelp = !ready && !translating && !run?.session.hearing && !run?.pendingNumber
  const lastTurn = run?.session.lastUtterance
  const alreadyShown = run?.coach && (lastTurn === run.coach.rows.at(-1)?.quote || lastTurn === run.coach.wrong?.toString())
  const transcript = failed?.text || (!translating && !alreadyShown && lastTurn)
  const profileLabel = mobile ? ui.profile : ui.myProgress
  const backToPractice = <button className={mobile ? 'profile-back' : 'my-book'} disabled={busy} onClick={() => showView('practice')}>
    <ArrowLeft size={19} />{ui.back}
  </button>
  const openProfile = <button className="my-book" aria-label={name ? name + ' · ' + profileLabel : profileLabel}
    disabled={busy} onClick={() => showView('profile')}>
    {mobile ? <UserRound size={21} aria-hidden /> : <Avatar id={avatarFor(data, data.active)} />}
    {(!mobile || !run || notebook) && <bdi>{name || profileLabel}</bdi>}
    {!mobile && <ChevronRight size={15} />}
  </button>
  const inLesson = run && !done && !profile
  const installApp = install && (() => { stopAudio(); install() })
  const chooseStory = value => { showDialog(null); setStory(value) }
  const activeMic = <button className={'mic' + (busy ? ' pending' : '')} onClick={mic}
    disabled={busy} aria-pressed={listening} aria-label={listening ? ui.micStop : ui.micStart}>
    <MicIcon size={21} strokeWidth={2.1} fill={listening && !busy ? 'currentColor' : 'none'} />
    {run && !done && !ready && !dialog && !busy && <span>{listening ? ui.micStop : mobile && speaking ? ui.stopAndAnswer : ui.speak}</span>}
  </button>

  const replyBox = run && !done && <div className={'reply' + (ready ? ' complete' : '')} role="status">
    {mobile ? <ChikuStage mood={mood} /> : <Chiku mood={mood} />}
    {mobile ? <div className="reply-text">
      {speaking && !listening && !busy && <span className="reply-cap"><SoundBars />{spoken === question && ui.listenQuestion}</span>}
      <p>{prompt === question ? ui.explain : prompt}</p>
    </div> : <p>{prompt === question ? ui.explain : prompt}</p>}
    {!listening && !busy && (prompt !== question || ready) &&
      <button className={'listen-link' + (speaking ? ' playing' : '')} aria-label={ui.replay}
        onClick={() => announce(run, true)}><Volume2 size={20} /></button>}
  </div>
  const helpTools = run && !listening && !busy && canHelp && <div className="tools">
    <button className="listen-link" onClick={hint}><Lightbulb size={18} />{ui.hint}</button>
    <button className="text-button" onClick={() => showDialog('methods')}><ListOrdered size={17} />{run.coach ? ui.changeMethod : ui.stepByStep}</button>
  </div>

  return <CopyContext.Provider value={ui}>
    <header className="topbar"><div className="topbar-inner">
      {mobile && inLesson ?
          <button className="lesson-back" aria-label={ui.back} onClick={() => goHome()}><X size={22} /></button> :
          <button className="brand" onClick={() => goHome()} aria-label={ui.home}>
            <AudioLines size={22} />Kaise Kiya<span>?</span>
          </button>}
      {!mobile && !profile && !done && <Journey run={run} />}
      {mobile && inLesson && <button className="lesson-title" disabled={busy || listening}
        onClick={() => showDialog('guide')}><span>{ui.phaseTitles[at]}<ChevronDown size={16} /></span>
        <span className="steps" role="img" aria-label={ui.stepOf(at + 1)}>{[0, 1, 2].map(i =>
          <i key={i} className={i <= at ? 'on' : ''} />)}</span></button>}
      <div className="settings">
        <label className="language-picker">
          <Languages size={18} aria-hidden />
          <select className="language-toggle" aria-label={ui.languageLabel} value={language} disabled={busy}
            onChange={event => {
              const selected = event.target.value
              if (listening && interim) setDraft(interim)
              stopAudio()
              setData(value => ({ ...value, language: selected }))
            }}>
            {Object.entries(languages).map(([code, name]) => <option key={code} lang={code} value={code}>{name}</option>)}
          </select>
        </label>
        {(!mobile || run) && <button className="sound-toggle" aria-label={data.muted ? ui.soundOn : ui.soundOff} aria-pressed={!data.muted}
          onClick={() => {
            if (!data.muted) {
              voice.current.cancelSpeech()
              setReading(-1)
              setSpeechError('')
              setData(value => ({ ...value, muted: true }))
            } else if (profile || listening || checking) setData(value => ({ ...value, muted: false }))
            else announce(run, true)
          }}>
          {data.muted ? <VolumeX size={20} /> : <Volume2 size={20} />}
        </button>}
        {!mobile && (profile ? backToPractice : openProfile)}
      </div>
    </div></header>
    <main className="page">
      {storageError && <p className="error">{ui.storageError}</p>}
      {!online && <p className="error">{ui.offline}</p>}
      {family.id && ['expired','conflict','failed'].includes(family.status) &&
        <button className="error" disabled={busy} onClick={() => showDialog('family')}>
          {ui.syncPaused}
        </button>}
      {placesView && <Places book={book} story={story} ask={ask} custom={() => showDialog('custom')} />}
      {profile && !placesView && <Profile family={family} mobile={mobile} notebook={notebook} install={installApp}
        switchBook={selectBook} open={showDialog} choose={goHome} start={startFromProfile}
        teach={teach} listen={(text, kind) => say(text, kind, true)} speaking={speaking} />}
      <div className="practice-view" hidden={profile}>
      {done ? mobile ? <Reward run={run} book={book} name={name} streak={practiceDays(book).streak}
          another={advance} home={() => goHome()} teach={teach} teachMethod={teachMethod}>
          {!dialog && <div className="command-mic">{activeMic}<span>{listening ? micStatus : teachMethod ? ui.sayTeach : ui.sayAnother}</span></div>}
          {micError && <p className="error">{micError}</p>}
        </Reward> : <>
        <Summary attempts={run.attempts} another={advance} home={() => goHome()}>
          <MethodBook book={book} teach={teach} />
        </Summary>
        {!dialog && <div className="command-mic">{activeMic}<span>{listening ? micStatus : teachMethod ? ui.sayTeach : ui.sayAnother}</span></div>}
        {micError && <p className="error">{micError}</p>}
      </> : <>
        {homeScreen ? <Home book={book} name={name} ask={ask} resume={resume} seeAll={() => openTab('places')} /> :
          !run ? <StoryPicker story={story} choose={chooseStory} mobile={mobile}
          customise={() => showDialog('custom')} begin={startStory}
          parent={() => showDialog('family')} signedIn={!!family.id}
          book={book} resume={resume} listen={() => speaking ? stopAudio() : say(question, 'fixed', true)} speaking={speaking} teach={teach}
          install={installApp} /> :
          <section className={'workspace lesson' + (ready ? ' ready' : '')}>
            <div className="paper">
              <ProblemCard lesson={lesson} phase={run.phase} coach={run.coach} method={run.coach?.method || run.method}
                scene={mobile} reading={mobile && speaking && spoken === question}>
                {!mobile && <button className="back" aria-label={ui.back} onClick={() => goHome()}><ArrowLeft size={18} /><span>{ui.back}</span></button>}
                {!listening && !busy && !ready && (run.session.history.length > 0 || run.coach?.rows.length > 0) &&
                  <button className="text-button" aria-label={ui.restart} title={ui.restart} onClick={() => showDialog('restart')}><RotateCcw size={18} /></button>}
                {!listening && !busy && !ready && <button className="listen-link"
                  aria-label={prompt === question ? ui.replay : ui.original} onClick={() => say(question, 'fixed', true)}><Volume2 size={21} /></button>}
              </ProblemCard>
              <div className="grid-paper">
                {mobile ? <Sheet run={run} listening={listening} interim={interim} footer={helpTools}>
                  <Working run={run} reading={reading} read={readStep} disabled={listening || busy} mobile={mobile} />
                </Sheet> : <Working run={run} reading={reading} read={readStep} disabled={listening || busy} mobile={mobile} />}
                {!mobile && replyBox}
                {translating && !listening && !busy && <div className="tools">
                  <button className="listen-link" onClick={() => submit('show me')}><Lightbulb size={18} />{ui.showStep}</button>
                </div>}
                {run.phase === 'solo' && <PaperCheck ref={paper} lesson={lesson} session={run.session} say={say} disabled={busy || listening}/>}
                {!mobile && helpTools}
              </div>
            </div>
            <section className={'voice-panel' + (listening ? ' is-listening' : '')} ref={panel}>
              {mobile && replyBox}
              {ready && <button className="button primary advance" onClick={advance}>
                {at === 0 ? ui.sameMethod : at === 1 ? ui.onYourOwn : ui.review}<ArrowRight size={20} />
              </button>}
              {ready && <div className="command-mic">{activeMic}<span>{listening ? micStatus : ui.sayNext}</span></div>}
              {!ready && (listening || busy) && (mobile ? <>
                <ListenPill busy={busy || startingMic} status={checking ? ui.checking : finishing ? ui.finishing : micStatus}>{activeMic}</ListenPill>
                <h3 className="visually-hidden" aria-live="polite">{checking ? ui.checking : finishing ? ui.finishing : micStatus}</h3>
              </> : <>
                <div className="voice-visual"><Wave />{activeMic}<Wave flip /></div>
                <h3 aria-live="polite">{checking ? ui.checking : finishing ? ui.finishing : micStatus}</h3>
              </>)}
              {slow && <button className="listen-link" onClick={() => {
                stopChecking()
                showDialog('methods')
              }}>{ui.skipWait}</button>}
              {!ready && !busy && listening && !startingMic && <p>{data.autoStop ? ui.pause : ui.tapToStop}</p>}
              {interim && !mobile && <p className="transcript">{interim}</p>}
              {!ready && !listening && !checking && transcript && (!mobile || failed || !visibleRows(run).length) &&
                <p className="transcript"><span>{ui.youSaid}</span> “{transcript}”</p>}
              {failed && <p className="error" role="alert"><CircleHelp size={18} />{failed.missingKey ? ui.missingKey : ui.retryPrompt}</p>}
              {micError && <p className="error" role="alert"><CircleHelp size={18} />{micError}</p>}
              {!listening && !busy && failed && <button className="button primary" onClick={() => submit(failed.text, failed.details)}><RotateCcw size={17} />{ui.retry}</button>}
              {drawing && !ready && !listening && <Whiteboard submit={text => submitRef.current(text)} disabled={busy} />}
              {keypad && !ready && !listening && !busy && <NumberPad draft={draft} setDraft={setDraft} submit={submit} />}
              {typing && !ready && <form className="type-form" onSubmit={event => { event.preventDefault(); submit(draft) }}>
                <label htmlFor="typed-turn">{ui.typeLabel}</label>
                <textarea id="typed-turn" ref={textBox} rows={2} value={draft} maxLength={4000} onChange={event => setDraft(event.target.value)} disabled={checking} />
                <button className="button primary" disabled={checking || !draft.trim()}><Send size={17} />{ui.send}</button>
              </form>}
              {!listening && !busy && !ready && <div className="input-methods">
                {activeMic}
                {mobile && <button onClick={toggleKeypad} aria-expanded={keypad}
                  aria-label={ui.keypad} title={ui.keypad}><Calculator size={22} /></button>}
                <button onClick={toggleBoard} aria-expanded={drawing} aria-label={drawing ? ui.closeBoard : ui.draw}>
                  {drawing ? <X size={18} /> : <PenLine size={20} />}{!mobile && (drawing ? ui.closeTyping : ui.board)}
                </button>
                <button onClick={toggleTyping} aria-expanded={typing} aria-label={typing ? ui.closeTyping : ui.type}>
                  {typing ? <X size={18} /> : <Keyboard size={21} />}{!mobile && (typing ? ui.closeTyping : ui.type)}
                </button>
              </div>}
              {!mobile && run.coach && !ready && !busy && !listening && <small>{ui.sayStep}</small>}
            </section>
          </section>}
        {!mobile && <PracticeInfo run={run} />}
      </>}
      </div>
      {speechError && !data.muted && <p className="voice-error" role="status">{speechError}</p>}
    </main>
    {mobile && !run && <TabBar view={profile ? view : 'practice'} go={openTab} />}
    {dialog && <Dialog title={{ guide: ui.progressLabel, stories: ui.changeStory, custom: ui.customTitle, avatar: ui.chooseAvatar, family: ui.familyTitle, methods: ui.methodTitle, teach: ui.teach,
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
        listening={listening} speaking={speaking} replay={() => announceTeaching(game, true)}
        finish={() => showDialog(null)}>
        <div className="command-mic">{activeMic}<span>{busy ? ui.checking : startingMic ? ui.startingMic : listening ? ui.micStop : ui.speak}</span></div>
        {interim && <p className="transcript">{interim}</p>}
        {micError && <p className="error" role="alert">{micError}</p>}
        {!listening && !busy && <NumberPad draft={draft} setDraft={setDraft} submit={submit} />}
      </Teaching>}
      {dialog === 'guide' && <PracticeInfo run={run} />}
      {dialog === 'family' && <FamilyPanel family={family} back={() => showView('profile')} />}
      {dialog === 'stories' && <StoryOptions story={story} choose={chooseStory} book={book} customise={() => showDialog('custom')} />}
      {dialog === 'names' && <LearnerNames family={family} back={() => showDialog(null)} />}
      {dialog === 'avatar' && <AvatarPicker family={family} close={() => showDialog(null)} />}
      {dialog === 'custom' && <>
        <p className="muted">{ui.storyExample}</p>
        <div className="command-mic">{activeMic}<span>{listening ? micStatus : ui.speakStory}</span></div>
        {interim && <p className="transcript">{interim}</p>}
        {micError && <p className="error">{micError}</p>}
        <div className="fields">
          <label>{ui.item}<select value={custom.item} onChange={e => setCustom({ ...custom, item: e.target.value })}>
            {Object.entries(ui.stories).filter(([, props]) => props.unit).map(([item, props]) => <option key={item} value={item}>{props.title}</option>)}
          </select></label>
          <label>{ui.price}<input inputMode="numeric" maxLength={2} value={custom.rate} onChange={e => changeNumber('rate', e.target.value)} /></label>
          <label>{ui.quantity}<input inputMode="numeric" maxLength={1} value={custom.quantity} onChange={e => changeNumber('quantity', e.target.value)} /></label>
        </div>
        <p className="sample">{customLesson ? questionFor(customLesson, language) : ui.range}</p>
        <button className="button primary" disabled={!customLesson || listening}
          onClick={() => { if (mobile) ask(customLesson, true); else { setStory(customLesson); showDialog(null) } }}>{ui.selectStory} <Check size={18} /></button>
      </>}
      {dialog === 'methods' && <>
        <p className="muted">{ui.methodIntro}</p>
        {Object.entries(ui.methods).filter(([id]) => approaches(lesson).includes(id)).map(([id, label]) =>
          <button className="method-choice" key={id} onClick={() => { resetControls(); apply(changeMethod(run, id)) }}>{label}<ArrowRight size={18} /></button>)}
      </>}
      {['erase', 'replace', 'restart'].includes(dialog) && <>
        <p>{dialog === 'erase' ? (family.id
          ? ui.eraseSynced
          : ui.eraseBody) :
          dialog === 'replace' ? ui.replaceBody : ui.restartBody}</p>
        <div className="actions">
          <button className="button secondary" onClick={() => showDialog(null)}>{ui.back}</button>
          <button className="button primary" onClick={() => {
            if (dialog === 'erase') return erase()
            if (dialog === 'replace') return begin(story, replacement.current)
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
