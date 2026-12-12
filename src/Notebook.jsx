import { FamilyLink } from './Family.jsx'
import React, { useEffect, useRef } from 'react'
import {
  ArrowRight, Bus, Check, CheckCheck, ChevronRight, Headphones, Leaf,
  Lightbulb, NotebookPen, Pencil, Star, Store, Sun, Trash2, Volume2, X
} from 'lucide-react'
import { product } from './lesson.js'
import { identifyMethod } from './coaching.js'
import { phases, activeLesson, visibleRows } from './practice.js'
import { useCopy } from './copy.js'
import { learnerName, maxNameLength } from './workbook.js'
import { Chiku } from './Neighbourhood.jsx'

export function Avatar({ index }) {
  const Icon = [Sun, Star, Leaf][index]
  return <span className={'avatar avatar-' + index}><Icon size={21} aria-hidden /></span>
}

const storyIcons = { mangoes: Store, notebooks: NotebookPen, tickets: Bus }

function Highlight({ text }) {
  return text.split(/(₹?\d+)/).map((part, i) => i % 2 ? <mark key={i}>{part}</mark> : part)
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

export function ProblemCard({ lesson, phase, coach, method, children }) {
  const ui = useCopy()
  const { rate, quantity, item } = lesson
  const practice = item === 'practice'
  const Icon = practice ? NotebookPen : storyIcons[item]
  const label = practice ? (phase === 'guided' ? ui.methods[method] : ui.chooseMethod) : ui.stories[item].title
  return <section className="problem">
    <div className="row-heading">
      <span className="question-label"><Icon size={19} />{label}</span>
      {children}
    </div>
    {practice ? <div className="abstract">
      <div>
        <h1>{quantity} × {rate}</h1>
        <p>{phase === 'guided' ? ui.guided : ui.solo}</p>
      </div>
      {phase === 'guided' && <Groups rate={rate} coach={coach} />}
    </div> : <h1>
      <Highlight text={ui.unitPrice(item, rate)} /> <br />
      <Highlight text={ui.cost(item, quantity)} />
    </h1>}
  </section>
}

export function Journey({ run }) {
  const ui = useCopy()
  const position = run ? phases.indexOf(run.phase) : 0
  const done = position + Number(!!run?.session.ready && !run.notation?.pending)
  return <ol className="roadmap" aria-label={ui.progressLabel}>
    {ui.phaseTitles.map((title, i) => <li key={title} className={i < done ? 'checked' : i === position ? 'current' : ''}
      aria-current={i === position ? 'step' : undefined}>
      <span className="step-pin">{i < done ? <Check size={15} strokeWidth={3} /> : i + 1}</span>
      <span>{title}</span>
    </li>)}
  </ol>
}

export function PracticeInfo({ run }) {
  const ui = useCopy()
  const done = run ? phases.indexOf(run.phase) + Number(run.session.ready && !run.notation?.pending) : 0
  const next = run?.guided
  const hints = [
    ui.firstHint,
    next ? next.quantity + ' × ' + next.rate + ' · ' + ui.methods[run.phase === 'guided' && run.coach ? run.coach.method : run.method] : ui.secondHint,
    ui.thirdHint
  ]
  return <aside className="practice-info">
    <details>
      <summary><NotebookPen size={18} />{ui.steps} · {done} / {phases.length}<ChevronRight size={16} /></summary>
      <ol>{ui.phaseTitles.map((title, i) => <li key={title}><strong>{title}</strong> · {hints[i]}</li>)}</ol>
      <label>{ui.progress} <progress aria-label={ui.completed} value={done} max={phases.length} /></label>
    </details>
    <details>
      <summary><Lightbulb size={18} />{ui.commands}<ChevronRight size={16} /></summary>
      <p>{ui.repeatHint} · {ui.changeNext} · {ui.teachDouble}</p>
    </details>
  </aside>
}

export function Working({ run, reading, read, disabled }) {
  const ui = useCopy()
  const rows = visibleRows(run)
  const { session, coach } = run
  const lesson = activeLesson(run)
  const current = coach?.plan[coach.index]
  const complete = session.ready
  if (run.notation?.pending) return <section className="method">
    <h3><NotebookPen size={18} />{ui.writeStep}</h3>
    <q>{run.notation.quote}</q>
    <div className="working-line" aria-hidden><b><em>?</em>　<em>?</em>　<em>?</em></b></div>
  </section>
  if (!rows.length && !current) return <h3><NotebookPen size={18} />{ui.yourWork}</h3>
  const method = coach?.method || identifyMethod(rows, lesson)
  return <section className="method">
    {run.phase === 'guided' && coach && !coach.index && coach.method === run.method &&
      <details className="previous-work" open>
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
    {run.notation?.work && <div className="proof">{ui.yourLine} <b>{run.notation.work}</b></div>}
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
  return <ol className="results">{attempts.map(({ lesson, method, equations, hints, retries, assisted, errors, notation }, i) =>
    <li key={i}><details>
      <summary>
        <span><strong>{ui.phaseTitles[i]}</strong><small>{ui.methods[method]}</small></span>
        <span><b>{lesson.quantity} × {lesson.rate} = {product(lesson)}</b>
          <small>{hints ? ui.hintCount(hints) : assisted || i === 1 ? ui.together : retries ? ui.retried : ui.independent}</small>
        </span><ChevronRight size={18} />
      </summary>
      <div className="proof">{equations.map((eq, j) => <b key={j}>{eq}</b>)}
        {notation && <small>{notation === 'shown' ? ui.stepShown : ui.yourLine + ' ' + notation}</small>}
        {errors?.map(({ expression, given, expected }, j) =>
          <small key={j}>{expression} {expression.endsWith('→') ? '' : '='} <s>{given}</s> → {expected}</small>)}
        <small>{ui.hints} · {hints} &nbsp; {ui.retries} · {retries}</small></div>
    </details></li>)}</ol>
}

export function Summary({ attempts, another, home, children }) {
  const ui = useCopy()
  const solo = attempts[2]
  return <section className="activity summary-card">
    <Chiku mood="happy" />
    <h1>{ui.finished}</h1>
    <p>{solo.hints ? ui.withHints : solo.assisted ? ui.withSteps :
      solo.retries ? ui.selfCorrected : ui.withoutHelp}</p>
    <Results attempts={attempts} />
    {children}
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
  return <dialog ref={ref} aria-labelledby="dialog-title" onCancel={event => { event.preventDefault(); close() }} onClick={e => { if (e.target === ref.current) close() }}>
    <div className="sheet">
      <div className="row-heading"><h2 id="dialog-title">{title}</h2>
        <button className="icon-button" aria-label={ui.close} onClick={close}><X size={21} /></button>
      </div>
      {children}
    </div>
  </dialog>
}

export function LearnerNames({ family, back }) {
  const ui = useCopy()
  const { data, setData } = family
  function save(event) {
    event.preventDefault()
    const names = new FormData(event.currentTarget).getAll('learner').map(learnerName)
    setData(value => ({ ...value, names }))
    back()
  }
  return <form className="learner-names" onSubmit={save}>
    <p className="muted">{ui.nameHint} {family.id ? ui.familyNames : ui.guestNames}</p>
    {data.books.map((_, i) => <label key={i}>
      <Avatar index={i} />{ui.child(i + 1)}
      <input name="learner" autoComplete="off" maxLength={maxNameLength} defaultValue={data.names?.[i]} />
    </label>)}
    <div className="actions">
      <button type="button" className="button" onClick={back}>{ui.cancel}</button>
      <button className="button primary">{ui.saveNames}</button>
    </div>
  </form>
}

export function Books({ data, family, openFamily, editNames, switchBook, erase, toggleAuto }) {
  const ui = useCopy()
  const book = data.books[data.active]
  const independent = book.history.filter(entry => !entry.attempts[2].hints && !entry.attempts[2].assisted).length
  return <>
    <p className="muted">{ui.profileIntro}</p>
    <div className="profiles">{data.books.map((_, i) => <button key={i} aria-pressed={data.active === i}
      onClick={() => switchBook(i)}><Avatar index={i} /><bdi>{data.names?.[i] || ui.child(i + 1)}</bdi></button>)}</div>
    <button className="listen-link" onClick={editNames}><Pencil size={16} />{ui.editNames}</button>
    <label className="auto"><input type="checkbox" checked={data.autoStop} onChange={toggleAuto} />{ui.autoStop}</label>
    <FamilyLink family={family} open={openFamily} />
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
