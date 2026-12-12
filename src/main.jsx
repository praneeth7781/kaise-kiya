import React, { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowLeft, ArrowRight, BookOpen, Bus, Check, ChevronDown, CircleHelp, Dices, Headphones,
  Keyboard, Lightbulb, LoaderCircle, Mic, NotebookPen, Pencil, Play, RotateCcw,
  Send, ShoppingBasket, Square, Volume2, VolumeX, X
} from 'lucide-react'
import '@fontsource-variable/baloo-2/wght.css'
import '@fontsource-variable/bricolage-grotesque/wght.css'
import '@fontsource-variable/noto-sans-devanagari/wght.css'
import { makeLesson, stories } from './lesson.js'
import { createVoice } from './voice.js'
import { methods, spokenEquation, voiceCommand } from './coaching.js'
import {
  activeLesson, changeMethod, currentPrompt, giveHint, nextStage, phases,
  phaseTitles, startRun, takeTurn, visibleRows
} from './practice.js'
import { loadBooks, saveBooks, recommendation, recordRun, spokenStory } from './workbook.js'
import { Avatar, Books, Dialog, Journey, ProblemCard, Summary, Working } from './Notebook.jsx'
import './style.css'

const storyIcons = { mangoes: ShoppingBasket, notebooks: NotebookPen, tickets: Bus }
const waveHeights = [5, 11, 17, 10, 24, 35, 19, 27, 12, 7]
const finishedPrompt = 'शाबाश! आज का अभ्यास पूरा हुआ।'
const retryPrompt = 'अभी तुम्हारी बात जाँच नहीं पाए। फिर कोशिश करो।'

function Wave({ flip }) {
  return <div aria-hidden className={'wave ' + (flip ? 'flip' : '')}>
    {waveHeights.map((height, i) => <i key={i} style={{ height, animationDelay: (i * .09) + 's' }} />)}
  </div>
}

function StoryPicker({ story, choose, customise, begin, saved, resume, listen, round }) {
  function shuffle() {
    const rate = 11 + (story.rate - 11 + 1 + Math.floor(Math.random() * 88)) % 89
    choose(makeLesson(story.item, rate, 2 + Math.floor(Math.random() * 8)))
  }
  return <section className="activity picker">
    <div className="choices">{Object.entries(stories).map(([item, choice]) => {
      const Icon = storyIcons[item]
      return <button key={item} aria-pressed={story.item === item}
        onClick={() => choose(makeLesson(item, choice.rate, choice.quantity))}>
        <Icon size={18} />{choice.title}
      </button>
    })}</div>
    <ProblemCard lesson={story} />
    <div className="pick-actions">
      <button className="listen-link" onClick={listen}><Volume2 size={18} />सवाल सुनो</button>
      <button className="listen-link" onClick={shuffle}><Dices size={18} />सवाल बदलो</button>
      <button className="listen-link" onClick={customise}><Pencil size={16} />अपना सवाल</button>
    </div>
    {saved && <button className="resume" onClick={resume}>
      <BookOpen size={22} /><span>जहाँ छोड़ा था, वहाँ से शुरू करो<small>{stories[saved.story.item].title} · {phaseTitles[phases.indexOf(saved.phase)]}</small></span><ArrowRight size={20} />
    </button>}
    <div className="start-area">
      <button className="button primary start" onClick={begin}><Play size={19} fill="currentColor" />{saved ? 'नया अभ्यास शुरू करो' : 'शुरू करें'}</button>
      <p>{round && !saved ? 'पिछले अभ्यास के बाद तुम्हारे लिए नया सवाल।' : 'सवाल सुनो, फिर माइक दबाकर अपना तरीका बताओ।'}</p>
    </div>
  </section>
}

function App() {
  const [data, setData] = useState(loadBooks)
  const book = data.books[data.active]
  const [story, setStory] = useState(() => recommendation(book).story)
  const [run, setRun] = useState(() => book.saved)
  const [dialog, setDialog] = useState(null)
  const [custom, setCustom] = useState(null)
  const [storageError, setStorageError] = useState(false)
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
  const [online, setOnline] = useState(navigator.onLine)
  const request = useRef(null)
  const voice = useRef(null)
  const submitRef = useRef(null)
  const textBox = useRef(null)
  const panel = useRef(null)
  const done = run?.phase === 'done'
  const ready = run?.session.ready
  const lesson = run && activeLesson(run)
  const prompt = done ? finishedPrompt : run ? currentPrompt(run) : story.question
  const at = run && phases.indexOf(run.phase)
  const busy = checking || finishing
  const MicIcon = busy ? LoaderCircle : listening ? Square : Mic

  useEffect(() => {
    setStorageError(!saveBooks(data))
  }, [data])

  useEffect(() => {
    const audio = createVoice({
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
    const checkNetwork = () => setOnline(navigator.onLine)
    window.addEventListener('online', checkNetwork)
    window.addEventListener('offline', checkNetwork)
    return () => {
      request.current?.abort()
      audio.destroy()
      window.removeEventListener('online', checkNetwork)
      window.removeEventListener('offline', checkNetwork)
    }
  }, [])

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
    const text = spokenEquation(row.correctionQuote || row.quote) + '। ' + spokenEquation(row.equation)
    voice.current.speak(text, 'tutor', () => all ? readStep(index + 1, true) : setReading(-1))
  }

  function announce(next) {
    if (next.phase === 'done') return say(finishedPrompt)
    const kind = next.session.hearing ? 'hearing' : next.session.history.length ? 'tutor' : 'fixed'
    const cue = next.session.ready ? ' आगे जाने के लिए अगला सवाल बोलो।' : ''
    say(currentPrompt(next) + cue, kind)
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
    if (!voice.current.supported) setMicError('इस ब्राउज़र में माइक उपलब्ध नहीं है। जवाब लिखकर भी दे सकते हो।')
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
    stopAudio()
    if (name === 'custom') setCustom({ ...story })
    setDialog(name)
  }

  function selectBook(index) {
    if (data.active === index) return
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

  async function submit(text, details) {
    text = text.trim()
    if (!text || request.current) return
    stopAudio()
    if (dialog === 'custom') {
      const heard = !details?.uncertainNumbers?.length && spokenStory(text, custom.item)
      setInterim(text)
      if (!heard) return setMicError('एक दाम और एक गिनती बोलो, जैसे “तीस रुपये की चार कॉपियाँ”।')
      setCustom(heard)
      return say(heard.question)
    }
    if (dialog || !run) return
    const command = voiceCommand(text)
    if (command === 'repeat') return say(prompt, 'fixed', true)
    if (command === 'question') return say(lesson.question, 'fixed', true)
    if (command === 'next' && (done || ready)) return advance()
    if (done || ready) return announce(run)
    if (command === 'hint') return hint()
    if (command === 'change') return showDialog('methods')
    if (Object.hasOwn(methods, command) && (lesson.rate % 10 || !['round', 'split'].includes(command))) {
      resetControls()
      return apply(changeMethod(run, command))
    }
    if (command === 'next') return say('पहले अपना तरीका बताओ।', 'tutor')

    const controller = new AbortController()
    request.current = controller
    setChecking(true)
    setFailed(null)
    const deadline = setTimeout(() => controller.abort(), 30000)
    const offerHelp = setTimeout(() => {
      if (request.current === controller) setSlow(true)
    }, 5000)
    try {
      const next = await takeTurn(run, text, details, { signal: controller.signal })
      if (request.current === controller) apply(next)
    } catch (error) {
      if (request.current !== controller) return
      setFailed({ text, details, missingKey: error?.code === 'not_configured' })
      say(retryPrompt)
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
  const canHelp = !ready && !run?.session.hearing && !run?.pendingNumber
  const activeMic = <button className={'mic' + (busy ? ' pending' : '')} onClick={mic}
    disabled={busy} aria-pressed={listening} aria-label={listening ? 'बोलना पूरा हुआ' : 'माइक चालू करें'}>
    <MicIcon size={30} strokeWidth={2.1} fill={listening && !busy ? 'currentColor' : 'none'} />
  </button>

  return <>
    <header className="topbar"><div className="topbar-inner">
      <button className="brand" lang="en" onClick={() => goHome()} aria-label="Kaise Kiya? होम">
        <img src="/favicon.svg" alt="" />Kaise Kiya<span>?</span>
      </button>
      <div className="settings">
        <button className="sound-toggle" aria-label={data.muted ? 'आवाज़ चालू करें' : 'आवाज़ बंद करें'} aria-pressed={!data.muted}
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
        <button className="my-book" disabled={checking} onClick={() => showDialog('books')}>
          <Avatar index={data.active} />मेरी कॉपी<ChevronDown size={15} />
        </button>
      </div>
    </div></header>
    <main className="page">
      {storageError && <p className="error">इस डिवाइस पर अभ्यास सेव नहीं हो पाया।</p>}
      {!online && <p className="error">इंटरनेट बंद है। अभी लिखकर या एक-एक कदम में अभ्यास करो।</p>}
      {done ? <>
        <Summary attempts={run.attempts} another={advance} home={() => goHome()} />
        <div className="command-mic">{activeMic}<span>{listening ? 'सुन रहे हैं…' : '“एक और सवाल” बोलो'}</span></div>
        {micError && <p className="error">{micError}</p>}
      </> : <>
        <div className="page-heading">
          {run && <button className="back" onClick={() => goHome()}><ArrowLeft size={17} />वापस</button>}
          <div className="row-heading">
            <h1>{run ? phaseTitles[at] : 'आज क्या खरीदें?'}<span className="rays" aria-hidden><i /><i /><i /></span></h1>
            {run && <span className="phase-count">{at + 1} / 3</span>}
          </div>
          {!run && <p>हिंदी या <span lang="en">Hinglish</span> में बोलो। तुम्हारे तरीके से गणित सीखेंगे।</p>}
        </div>
        <div className="workspace">
          {!run ? <StoryPicker story={story} choose={value => { stopAudio(); setStory(value) }}
            customise={() => showDialog('custom')} begin={() => book.saved ? showDialog('replace') : begin(story)}
            saved={book.saved} resume={resume} listen={() => say(story.question, 'fixed', true)} round={book.history.length} /> :
            <section className="activity">
              <ProblemCard lesson={lesson} phase={run.phase} coach={run.coach} method={run.coach?.method || run.method} />
              <Working run={run} reading={reading} read={readStep} disabled={listening || busy} />
              <section className={'voice-panel' + (listening ? ' is-listening' : '')} ref={panel}>
                <div className={'reply' + (ready ? ' complete' : '')} role="status">
                  {ready ? <Check size={21} /> : <Headphones size={20} />}<p>{prompt}</p>
                </div>
                {ready && <button className="button primary advance" onClick={advance}>
                  {at === 0 ? 'यही तरीका फिर आज़माओ' : at === 1 ? 'अब खुद करो' : 'अपना अभ्यास देखो'}<ArrowRight size={20} />
                </button>}
                <div className={ready ? 'command-mic' : 'voice-visual'}>
                  {!ready && <Wave />}{activeMic}{!ready && <Wave flip />}
                  {ready && <span>{listening ? 'सुन रहे हैं…' : 'या बोलो “अगला सवाल”'}</span>}
                </div>
                {!ready && <h3 aria-live="polite">{checking ? 'तुम्हारा तरीका समझ रहे हैं…' : finishing ? 'बात सुन ली…' : listening ? 'सुन रहे हैं…' : 'बोलकर बताओ'}</h3>}
                {slow && <button className="listen-link" onClick={() => {
                  stopChecking()
                  showDialog('methods')
                }}>इंतज़ार छोड़ो, एक-एक कदम सीखो</button>}
                {!ready && !busy && <p className="voice-instruction">{listening ?
                  (data.autoStop ? 'बोलकर थोड़ा रुको या माइक दबाओ।' : 'बात पूरी हो जाए तो माइक दबाओ।') :
                  run.coach ? 'माइक दबाओ और इस कदम का जवाब बोलो।' : 'माइक दबाओ और अपना तरीका समझाओ।'}</p>}
                {interim && <p className="transcript">{interim}</p>}
                {!ready && !listening && !checking && (failed || run.session.lastUtterance) &&
                  <p className="transcript"><span>तुमने कहा </span>“{failed?.text || run.session.lastUtterance}”</p>}
                {failed && <p className="error" role="alert"><CircleHelp size={18} />{failed.missingKey ? 'ऑनलाइन शिक्षक के लिए सर्वर पर API key चाहिए। एक-एक कदम करके देखो।' : retryPrompt}</p>}
                {micError && <p className="error" role="alert"><CircleHelp size={18} />{micError}</p>}
                {!listening && !busy && <div className="actions">
                  {failed && <button className="button primary" onClick={() => submit(failed.text, failed.details)}><RotateCcw size={17} />फिर कोशिश करें</button>}
                  <button className={'listen-link' + (speaking ? ' playing' : '')} onClick={() => say(prompt, 'fixed', true)}>
                    <Volume2 size={18} />फिर से सुनें
                  </button>
                  {canHelp && <button className="listen-link" onClick={hint}><Lightbulb size={18} />हिंट लो</button>}
                  {!ready && <button className="listen-link" onClick={toggleTyping} aria-expanded={typing}>
                    {typing ? <X size={17} /> : <Keyboard size={17} />}{typing ? 'बंद करो' : 'लिखकर बताएँ'}
                  </button>}
                </div>}
                {typing && !ready && <form className="type-form" onSubmit={event => { event.preventDefault(); submit(draft) }}>
                  <label htmlFor="typed-turn">अपना जवाब हिंदी या Hinglish में लिखो</label>
                  <textarea id="typed-turn" ref={textBox} rows={2} value={draft} maxLength={4000} onChange={event => setDraft(event.target.value)} disabled={checking} />
                  <button className="button primary" disabled={checking || !draft.trim()}><Send size={17} />जवाब भेजें</button>
                </form>}
                {!listening && !busy && !ready && <div className="tools">
                  {canHelp && <button className="text-button" onClick={() => showDialog('methods')}>{run.coach ? 'दूसरा तरीका' : 'एक-एक कदम सीखो'}</button>}
                  {prompt !== lesson.question && <button className="text-button" onClick={() => say(lesson.question, 'fixed', true)}>मूल सवाल सुनें</button>}
                  {(run.session.history.length > 0 || run.coach?.rows.length > 0) &&
                    <button className="text-button" onClick={() => showDialog('restart')}>फिर से करो</button>}
                </div>}
              </section>
            </section>}
          <Journey run={run} />
        </div>
      </>}
      {speechError && !data.muted && <p className="voice-error" role="status">{speechError}</p>}
    </main>
    {dialog && <Dialog title={{ custom: 'अपना सवाल बनाओ', books: 'मेरी कॉपी', methods: 'कैसे करना है?',
      erase: 'इस कॉपी का अभ्यास मिटाएँ?', replace: 'नया अभ्यास शुरू करें?', restart: 'यह सवाल फिर से करें?' }[dialog]}
      close={() => showDialog(null)}>
      {dialog === 'books' && <Books data={data} switchBook={selectBook} erase={() => showDialog('erase')}
        toggleAuto={() => setData(value => ({ ...value, autoStop: !value.autoStop }))} />}
      {dialog === 'custom' && <>
        <p className="muted">दाम और गिनती बोलो। जैसे “पैंतीस रुपये की चार कॉपियाँ”।</p>
        <div className="command-mic">{activeMic}<span>{listening ? 'सुन रहे हैं…' : 'बोलकर सवाल बनाओ'}</span></div>
        {interim && <p className="transcript">{interim}</p>}
        {micError && <p className="error">{micError}</p>}
        <div className="fields">
          <label>सामान<select value={custom.item} onChange={e => setCustom({ ...custom, item: e.target.value })}>
            {Object.entries(stories).map(([item, props]) => <option key={item} value={item}>{props.title}</option>)}
          </select></label>
          <label>दाम (₹)<input type="number" min="11" max="99" value={custom.rate} onChange={e => setCustom({ ...custom, rate: e.target.value })} /></label>
          <label>गिनती<input type="number" min="2" max="9" value={custom.quantity} onChange={e => setCustom({ ...custom, quantity: e.target.value })} /></label>
        </div>
        <p className="sample">{customLesson?.question || 'दाम 11 से 99 और गिनती 2 से 9 के बीच रखो।'}</p>
        <button className="button primary" disabled={!customLesson || listening}
          onClick={() => { setStory(customLesson); showDialog(null) }}>यह सवाल चुनो <Check size={18} /></button>
      </>}
      {dialog === 'methods' && <>
        <p className="muted">इस सवाल को शुरू से, एक-एक कदम करके हल करेंगे।</p>
        {Object.entries(methods).filter(([id]) => id !== 'groups' && (lesson.rate % 10 || !['round', 'split'].includes(id))).map(([id, label]) =>
          <button className="method-choice" key={id} onClick={() => { resetControls(); apply(changeMethod(run, id)) }}>{label}<ArrowRight size={18} /></button>)}
      </>}
      {['erase', 'replace', 'restart'].includes(dialog) && <>
        <p>{dialog === 'erase' ? 'इस डिवाइस पर इस कॉपी के सारे अभ्यास मिट जाएँगे।' :
          dialog === 'replace' ? 'अधूरा अभ्यास हट जाएगा। पुराने पूरे किए हुए सवाल सहेजे रहेंगे।' : 'सिर्फ़ इस सवाल के कदम मिटेंगे।'}</p>
        <div className="actions">
          <button className="button secondary" onClick={() => showDialog(null)}>वापस</button>
          <button className="button primary" onClick={() => {
            if (dialog === 'erase') return erase()
            if (dialog === 'replace') return begin(story)
            resetControls()
            const empty = startRun(lesson)
            apply({ ...run, session: empty.session, coach: null, pendingNumber: false })
          }}>{dialog === 'erase' ? 'मिटाएँ' : 'शुरू करें'}</button>
        </div>
      </>}
    </Dialog>}
  </>
}

createRoot(document.getElementById('root')).render(<App />)

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => {})
}
