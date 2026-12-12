import React, { useEffect, useRef } from 'react'
import {
  ArrowRight, BookOpen, Bus, Check, CheckCheck, ChevronRight, Headphones, Leaf,
  Lightbulb, NotebookPen, Sparkle, Star, Sun, Trash2, Volume2, X
} from 'lucide-react'
import { product } from './lesson.js'
import { identifyMethod } from './coaching.js'
import { phases, activeLesson, visibleRows } from './practice.js'
import { useCopy } from './copy.js'

export function Avatar({ index }) {
  const Icon = [Sun, Star, Leaf][index]
  return <span className={'avatar avatar-' + index}><Icon size={21} aria-hidden /></span>
}

function Illustration({ item }) {
  const ui = useCopy()
  return <div className={'problem-art ' + item} aria-hidden>
    <Sparkle className="twinkle one" /><Sparkle className="twinkle two" />
    <div className="art-shadow" />
    {item === 'mangoes' && <img src="/mango-crate.webp" alt="" width="900" height="600" />}
    {item === 'notebooks' && <div className="book-stack"><span /><span /><span><NotebookPen /></span></div>}
    {item === 'tickets' && <div className="bus-ticket"><Bus /><span>{ui.ticket}</span></div>}
  </div>
}

function Groups({ rate, coach }) {
  const method = coach?.method
  const index = coach?.index || 0
  const combined = method === 'double' ? 2 ** index : 1
  const round = method === 'round' && index > 0 && index < 4
  const extra = 10 - rate % 10
  const amount = round ? rate + extra : rate * combined
  return <div className={'groups ' + (combined > 1 ? 'combined' : '')} key={index} aria-hidden>
    {Array.from({ length: 4 / combined }, (_, i) => <span key={i}>
      {method === 'split' ? <>{rate - rate % 10}<small>+{rate % 10}</small></> : amount}
      {round && <small>−{extra}</small>}
    </span>)}
  </div>
}

export function ProblemCard({ lesson, phase, coach, method }) {
  const ui = useCopy()
  const { rate, quantity, item } = lesson
  if (item === 'practice') return <section className={'problem abstract ' + phase}>
    <div className="problem-copy">
      <span className="question-label">{phase === 'guided' ? ui.methods[method] : ui.chooseMethod}</span>
      <h2>{quantity} × {rate}</h2>
      <p>{phase === 'guided' ? ui.guided : ui.solo}</p>
    </div>
    {phase === 'guided' ? <Groups rate={rate} coach={coach} /> : <NotebookPen className="paper-doodle" aria-hidden />}
  </section>
  const story = ui.stories[item]
  return <section className={'problem story-card ' + item}>
    <div className="problem-copy">
      <h2>{story.title}</h2>
      <div className="problem-math"><span><b>₹{rate}</b><small> / {story.unit}</small></span></div>
      <p>{ui.cost(item, quantity)}</p>
    </div>
    <Illustration item={item} />
  </section>
}

export function Journey({ run }) {
  const ui = useCopy()
  const position = run ? phases.indexOf(run.phase) : 0
  const done = position + Number(!!run?.session.ready)
  const next = run?.guided
  const hints = [
    ui.firstHint,
    next ? next.quantity + ' × ' + next.rate + ' · ' + ui.methods[run.phase === 'guided' && run.coach ? run.coach.method : run.method] : ui.secondHint,
    ui.thirdHint
  ]
  return <aside className="sidebar">
    <section className="notebook" aria-label={ui.progressLabel}>
      <div className="binding" aria-hidden>{Array.from({ length: 6 }, (_, i) => <i key={i} />)}</div>
      <h2><BookOpen size={23} aria-hidden />{ui.steps}</h2>
      <ol className="roadmap">
        {ui.phaseTitles.map((title, i) => <li key={title} className={i < done ? 'checked' : i === position ? 'current' : 'waiting'}
          aria-current={i === position ? 'step' : undefined}>
          <span className="step-pin">{i < done ? <Check size={18} strokeWidth={3} /> : i + 1}</span>
          <div><strong>{title}</strong><p>{hints[i]}</p></div>
        </li>)}
      </ol>
      <div className="progress-info"><span>{ui.progress}</span><b>{done} / 3</b></div>
      <div className="progress-track" role="progressbar" aria-label={ui.completed} aria-valuemin={0} aria-valuemax={3} aria-valuenow={done}>
        <span style={{ width: (done / 3 * 100) + '%' }} />
      </div>
    </section>
    <section className="memo">
      <span className="tape" aria-hidden />
      <div className="memo-heading"><Lightbulb size={24} aria-hidden /><h2>{ui.commands}</h2></div>
      <p>{ui.repeatHint}</p>
      <p>{ui.changeNext}</p>
      <p>{ui.teachDouble}</p>
    </section>
  </aside>
}

export function Working({ run, reading, read, disabled }) {
  const ui = useCopy()
  const rows = visibleRows(run)
  const { session, coach } = run
  const lesson = activeLesson(run)
  const current = coach?.plan[coach.index]
  const complete = session.ready
  if (!rows.length && !current && !session.history.length) return null
  const method = coach?.method || identifyMethod(rows, lesson)
  return <section className="method">
    {run.phase === 'guided' && coach && !coach.index && coach.method === run.method &&
      <details className="previous-work">
        <summary><span>{ui.previous}</span> <b>{run.story.quantity} × {run.story.rate} = {product(run.story)}</b></summary>
        <div className="proof">{run.attempts[0].equations.map((eq, index) => <b key={index}>{eq}</b>)}</div>
      </details>}
    {!!rows.length && <>
      <div className="row-heading">
        <h3><NotebookPen size={20} aria-hidden />{complete ? ui.yourMethod : ui.yourWork}</h3>
        <button className="listen-link" disabled={disabled} onClick={() => read(0, true)}><Headphones size={17} />{ui.hearSteps}</button>
      </div>
      <ol>{rows.map((step, i) => <li key={step.id || i} className={[step.status, reading === i ? 'reading' : ''].join(' ')}>
        <div>
          <q>{step.quote}</q>
          {step.answerQuote && <p className="step-note">{ui.answer} · {step.answerQuote}</p>}
          {step.correctionQuote && <p className="step-note">{ui.correction} · {step.correctionQuote}</p>}
          {step.status === 'error' && step.statedResult != null && <p className="step-note needs-check">{ui.youSaid} · {step.statedResult}</p>}
          {step.status === 'unclear' && <p className="step-note">{ui.unclear}</p>}
          {step.status === 'retracted' && <p className="step-note">{ui.retracted}</p>}
        </div>
        <button disabled={disabled} className="equation" aria-label={ui.hear(step.equation)} onClick={() => read(i)}>
          <b>{step.equation}</b><Volume2 size={15} aria-hidden />
        </button>
      </li>)}</ol>
    </>}
    {current && <div className="working-line"><span>{ui.step} {coach.index + 1} / {coach.plan.length}</span>
      <b>{current.expression} {current.expression.endsWith('→') ? '' : '='} <em>?</em></b></div>}
    {coach?.wrong != null && <p className="step-note needs-check">{ui.wrong(coach.wrong)}</p>}
    {complete && <div className="connection"><span><CheckCheck size={18} />{ui.methods[method]}</span>
      <b>{lesson.quantity} × {lesson.rate} = {product(lesson)}</b></div>}
    {session.history.length > 1 && <details className="history">
      <summary>{ui.conversation}</summary>
      {session.history.map((text, i) => <p key={i}><q>{text}</q></p>)}
    </details>}
  </section>
}

export function Results({ attempts }) {
  const ui = useCopy()
  return <ol className="results">{attempts.map(({ lesson, method, equations, hints, retries }, i) =>
    <li key={i}><details>
      <summary>
        <span><strong>{ui.phaseTitles[i]}</strong><small>{ui.methods[method]}</small></span>
        <span><b>{lesson.quantity} × {lesson.rate} = {product(lesson)}</b>
          <small>{hints ? ui.hintCount(hints) : i === 1 ? ui.together : retries ? ui.retried : ui.independent}</small>
        </span><ChevronRight size={18} />
      </summary>
      <div className="proof">{equations.map((eq, j) => <b key={j}>{eq}</b>)}
        <small>{ui.hints} · {hints} &nbsp; {ui.retries} · {retries}</small></div>
    </details></li>)}</ol>
}

export function Summary({ attempts, another, home }) {
  const ui = useCopy()
  const solo = attempts[2]
  return <section className="activity summary-card">
    <span className="finish-mark"><CheckCheck size={40} /></span>
    <h1>{ui.finished}</h1>
    <p>{solo.hints ? ui.withHints :
      solo.retries ? ui.selfCorrected : ui.withoutHelp}</p>
    <Results attempts={attempts} />
    <div className="actions">
      <button className="button primary" onClick={another}>{ui.another} <ArrowRight size={18} /></button>
      <button className="button secondary" onClick={home}>{ui.goHome}</button>
    </div>
  </section>
}

export function Dialog({ title, close, children }) {
  const ui = useCopy()
  const ref = useRef(null)
  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return <dialog ref={ref} aria-labelledby="dialog-title" onCancel={close} onClick={e => { if (e.target === ref.current) close() }}>
    <div className="sheet">
      <div className="row-heading"><h2 id="dialog-title">{title}</h2>
        <button className="icon-button" aria-label={ui.close} onClick={close}><X size={21} /></button>
      </div>
      {children}
    </div>
  </dialog>
}

export function Books({ data, switchBook, erase, toggleAuto }) {
  const ui = useCopy()
  const book = data.books[data.active]
  const independent = book.history.filter(entry => !entry.attempts[2].hints).length
  return <>
    <div className="profiles">{ui.learners.map((name, i) => <button key={name} aria-pressed={data.active === i}
      onClick={() => switchBook(i)}><Avatar index={i} />{name}</button>)}</div>
    <p className="muted">{ui.notebookIntro}</p>
    <label className="auto"><input type="checkbox" checked={data.autoStop} onChange={toggleAuto} />{ui.autoStop}</label>
    <h3>{ui.past}</h3>
    {!!book.history.length && <p className="muted">{ui.record(independent, book.history.length)}</p>}
    {!book.history.length && <p className="muted">{ui.empty}</p>}
    {book.history.map(entry => <details className="review" key={entry.date}>
      <summary>{ui.stories[entry.attempts[0].lesson.item].title} · {new Date(entry.date).toLocaleDateString(ui.language + '-IN', { day: 'numeric', month: 'short' })}
        <small>{ui.methods[entry.attempts[0].method]}</small></summary>
      <Results attempts={entry.attempts} />
    </details>)}
    {!!(book.history.length || book.saved) && <button className="text-button" onClick={erase}>
      <Trash2 size={16} />{ui.clear}</button>}
  </>
}
