import React, { useState } from 'react'
import {
  ArrowRight, BookOpen, Cat, Check, ChevronDown, ChevronRight, Download, Fish, Leaf, Lightbulb, Pencil,
  Play, Rocket, Star, Sun, Trash2, Volume2
} from 'lucide-react'
import { useCopy } from './copy.js'
import { formula } from './journeys.js'
import { practiceStats, suggestion, avatarFor, avatars, learnerName, learnerProgress, maxNameLength, recommendation } from './workbook.js'
import { activeLesson, phases } from './practice.js'
import { spokenEquation } from './coaching.js'
import { questionFor } from './lesson.js'
import { FamilyLink } from './Family.jsx'
import { Chiku, Neighbourhood, StoryArt } from './Neighbourhood.jsx'
import { Results } from './Notebook.jsx'
import { MethodCards, WeekCard } from './Screens.jsx'
import { languages, languageFor } from './languages.js'
import './profile.css'

const icons = { sun: Sun, star: Star, leaf: Leaf, cat: Cat, rocket: Rocket, fish: Fish }

export function Avatar({ id }) {
  const Icon = icons[id]
  return <span className={'avatar avatar-' + id}><Icon size={21} aria-hidden /></span>
}

export function AvatarPicker({ family, close }) {
  const ui = useCopy()
  const { data, setData } = family
  function choose(id) {
    setData(value => ({ ...value, avatars: value.books.map((_, i) =>
      i === value.active ? id : avatarFor(value, i)) }))
    close()
  }
  return <div className="avatar-choices">
    {avatars.map(id => <button key={id} aria-pressed={avatarFor(data, data.active) === id} onClick={() => choose(id)}>
      <Avatar id={id} />{ui.avatars[id]}
    </button>)}
  </div>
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
      <Avatar id={avatarFor(data, i)} />{ui.child(i + 1)}
      <input name="learner" autoComplete="off" maxLength={maxNameLength} defaultValue={data.names?.[i]} />
    </label>)}
    <div className="actions">
      <button type="button" className="button" onClick={back}>{ui.cancel}</button>
      <button className="button primary">{ui.saveNames}</button>
    </div>
  </form>
}

function NextPractice({ book, next, start, listen, speaking }) {
  const ui = useCopy()
  const { saved } = book
  const lesson = saved ? activeLesson(saved) : next.story
  const phase = saved && ui.phaseTitles[phases.indexOf(saved.phase)]
  const hint = suggestion(next, ui)
  return <section className="next-practice">
    <div className="row-heading">
      <h2>{saved ? ui.resume : ui.upNext}</h2>
      <Chiku mood={speaking ? 'talking' : 'hello'} />
    </div>
    <div>
      <strong>{lesson.item === 'practice' ? formula(lesson) : questionFor(lesson, ui.language)}</strong>
      <p>{phase || hint}</p>
    </div>
    <div className="actions">
      <button className="button primary" onClick={() => start(next.story)}>
        {saved ? <ArrowRight size={19} /> : <Play size={17} fill="currentColor" />}
        {saved ? ui.continuePractice : ui.start}
      </button>
      <button className="listen-link" onClick={() => listen(questionFor(lesson, ui.language))}>
        <Volume2 size={18} />{ui.listen}
      </button>
    </div>
  </section>
}

function Methods({ book, discovered, taught, teach, listen, mobile }) {
  const ui = useCopy()
  return <section className="profile-list">
    {mobile ? <div className="book-note"><Chiku /><p>{discovered.length ? ui.methodsHint : ui.methodsEmpty}</p></div> :
      <><h2><Lightbulb size={22} />{ui.myMethods}</h2>
        {!discovered.length && <p className="muted">{ui.methodsEmpty}</p>}</>}
    {discovered.map(id => {
      const example = book.progress.examples[id]
      const shared = taught.includes(id)
      return <div className="method-entry" key={id}>
        <details>
          <summary><span>{ui.methods[id]}
            {shared && <small className="checked"><Check size={16} />{ui.taughtMethod}</small>}
          </span><ChevronRight size={18} /></summary>
          <div className="proof">{example.equations.map((eq, i) => <b key={i}>{eq}</b>)}</div>
          <button className="listen-link" onClick={() => listen(example.equations
            .map(eq => spokenEquation(eq, ui.language)).join(ui.language === 'hi' ? '। ' : '. '), 'notebook')}>
            <Volume2 size={17} />{ui.hearSteps}
          </button>
        </details>
        <button onClick={() => teach(id)}>{shared ? ui.teachAgain : ui.teach}</button>
      </div>
    })}
  </section>
}

function PracticeHistory({ book, independent, rounds, mobile }) {
  const ui = useCopy()
  const [expanded, setExpanded] = useState(false)
  const recent = expanded ? book.history : book.history.slice(0, 3)
  const entries = recent.map(entry => {
    const { lesson, method } = entry.attempts[0]
    return <details className="review" key={entry.date}>
      <summary>
        {mobile && <span className="place-tile"><StoryArt item={lesson.item} /></span>}
        <span>{ui.stories[lesson.item].title}<small>{formula(lesson)} · {ui.methods[method]}</small></span>
        <time>{new Date(entry.date).toLocaleDateString(ui.language + '-IN', { day: 'numeric', month: 'short' })}</time>
        <ChevronRight size={18} />
      </summary>
      <Results attempts={entry.attempts} />
    </details>
  })
  const more = book.history.length > 3 && <button className={mobile ? "text-link" : "listen-link"} aria-expanded={expanded}
    onClick={() => setExpanded(!expanded)}>{expanded ? ui.showFewer : ui.allRounds(book.history.length)}</button>
  if (mobile) return <section className="history-list">
    <p className="history-note">{book.history.length ? ui.record(independent, book.history.length) : ui.empty}</p>
    {!!entries.length && <div className="card review-list">{entries}</div>}
    {more}
  </section>
  return <section className="profile-list">
    <h2><BookOpen size={22} />{rounds > book.history.length ? ui.recentRounds : ui.past}</h2>
    <p className="muted">{book.history.length ? ui.record(independent, book.history.length) : ui.empty}</p>
    {entries}
    {more}
  </section>
}

function FamilyInsights({ book, next, start }) {
  const ui = useCopy()
  const { t } = ui
  const stats = practiceStats(book)
  const resume = book.saved
  return <details className="family-insights">
    <summary>{t('माता-पिता के लिए · अभ्यास की झलक', 'For parents · Practice notes', 'తల్లిదండ్రుల కోసం · సాధన వివరాలు')}</summary>
    {!stats.length ? <p>{ui.empty}</p> : <>
      <p>{t('पिछले ' + book.history.length + ' अभ्यास में बिना मदद या कदम देखे हल किए गए आखिरी सवाल।',
        'Final questions solved without hints or revealed steps in the last ' + (book.history.length === 1 ? 'round.' : book.history.length + ' rounds.'),
        `గత ${book.history.length} రౌండ్లలో సూచనలు తీసుకోకుండా, దశలు చూడకుండా పూర్తి చేసిన చివరి ప్రశ్నలు.`)}</p>
      {stats.map(({ item, independent, rounds, last, repeated, usage, pattern, cleanReturn }) => <div key={item}>
        <strong>{ui.skills[item]} · {independent}/{rounds}</strong>
        {Object.entries(usage).map(([id,n]) => <p key={id}>{ui.methods[id]} · {n}
          {book.progress?.taught?.[id] && t(' · चीकू को सिखाया', ' · Taught Chiku', ' · చీకూకి నేర్పారు')}</p>)}
        {cleanReturn && <p>{t('पहले मदद या दोबारा कोशिश लगी। इस बार आखिरी सवाल पहली कोशिश में खुद हल किया।',
          'After a previous retry or hint, the latest final question took one try without help.',
          'గతంలో సహాయం లేదా మరో ప్రయత్నం అవసరమైంది. ఈసారి చివరి ప్రశ్నను మొదటి ప్రయత్నంలోనే సొంతంగా చేశారు.')}</p>}
        {pattern && <p>{t('बार-बार अटके · ', 'Repeated difficulty · ', 'పదే పదే ఇబ్బంది పడినవి · ')}{pattern === 'round' ? ui.methods.round : pattern}</p>}
        {!!repeated && <p>{t(repeated + ' बार मदद या दोबारा कोशिश की ज़रूरत पड़ी।',
          'Needed another try or help in ' + repeated + (repeated === 1 ? ' round.' : ' rounds.'),
          `${repeated} రౌండ్లలో మరో ప్రయత్నం లేదా సహాయం అవసరమైంది.`)}</p>}
        {last && <p>{t('दोहराएँ', 'Revisit', 'మళ్లీ చూడండి')} · {last.expression} = {last.expected}
          {t(' (जवाब था ' + last.given + ')', ' (answered ' + last.given + ')', ` (ఇచ్చిన జవాబు ${last.given})`)}</p>}
      </div>)}
      <p>{resume ? ui.stories[resume.story.item].title : suggestion(next, ui)}</p>
      <button className="listen-link" onClick={() => start(next.story)}>{resume ? t('जारी रखें', 'Resume', 'కొనసాగించండి') :
        t('अभ्यास करें · ', 'Practise · ', 'సాధన · ') + ui.stories[next.story.item].title} <ArrowRight size={16}/></button>
    </>}
  </details>
}

export function Profile({ family, switchBook, open, choose, start, teach, listen, speaking, mobile, notebook, install }) {
  const ui = useCopy()
  const [history, setHistory] = useState(false)
  const [switching, setSwitching] = useState(false)
  const { data, setData } = family
  const { active, books, names } = data
  const book = books[active]
  const next = recommendation(book)
  const { rounds, discovered, taught, independent } = learnerProgress(book)
  const methods = <Methods book={book} discovered={discovered} taught={taught} teach={teach} listen={listen} mobile={mobile} />
  const lessons = <PracticeHistory book={book} rounds={rounds} independent={independent} mobile={mobile} />
  if (mobile && notebook) return <section className="personal-notebook tab-screen">
    <h1>{ui.myNotebook}</h1>
    <p className="lede">{ui.notebookIntro}</p>
    <nav className="underline-tabs" aria-label={ui.myNotebook}>
      <button aria-pressed={!history} onClick={() => setHistory(false)}>{ui.methodsTab} <span>{discovered.length}</span></button>
      <button aria-pressed={history} onClick={() => setHistory(true)}>{ui.pastTab} <span>{book.history.length}</span></button>
    </nav>
    {history ? lessons : <MethodCards book={book} discovered={discovered} taught={taught} teach={teach} listen={listen} />}
  </section>
  return <section className={'learner-profile' + (mobile ? ' tab-screen' : '')}>
    <div className="profile-heading">
      <div className="learner">
        <button onClick={() => open('avatar')} aria-label={ui.chooseAvatar}>
          <Avatar id={avatarFor(data, active)} /><Pencil size={22} />
        </button>
        <div>{!mobile && <span>{ui.myProgress}</span>}<h1><bdi>{names?.[active] || ui.child(active + 1)}</bdi></h1></div>
        {mobile && <button className="listen-link" aria-expanded={switching} onClick={() => setSwitching(!switching)}>
          {ui.switchLearner}<ChevronDown size={17} />
        </button>}
      </div>
      {(!mobile || switching) && <div className="switcher">
        <div className="row-heading">
          <h2>{ui.books}</h2>
          <button className="listen-link" onClick={() => open('names')}><Pencil size={16} />{ui.editNames}</button>
        </div>
        <div className="profiles">{books.map((_, i) => <button key={i} aria-pressed={active === i}
          onClick={() => { switchBook(i); setSwitching(false) }}><Avatar id={avatarFor(data, i)} /><bdi>{names?.[i] || ui.child(i + 1)}</bdi></button>)}</div>
      </div>}
    </div>
    {!mobile && <div className="profile-sections" key={active}>
      <div className="progress-map">
        <dl>
          <div><dt>{ui.rounds}</dt><dd>{rounds}</dd></div>
          <div><dt>{ui.discovered}</dt><dd>{discovered.length}</dd></div>
          <div><dt>{ui.taught}</dt><dd>{taught.length}</dd></div>
        </dl>
        <Neighbourhood story={book.saved?.story || next.story} book={book} choose={choose} />
      </div>
      <NextPractice book={book} next={next} start={start} listen={listen} speaking={speaking} />
      {methods}
      {lessons}
    </div>}
    {mobile && <>
      <WeekCard key={'week' + active} book={book} next={next} start={start} />
      <h2 className="section-label">{ui.settings}</h2>
      <div className="card settings-list">
        <label className="setting"><span>{ui.languageLabel}</span>
          <select value={languageFor(data.language)} onChange={event => setData(value => ({ ...value, language: event.target.value }))}>
            {Object.entries(languages).map(([code, name]) => <option key={code} lang={code} value={code}>{name}</option>)}
          </select></label>
        <label className="setting"><span>{ui.autoStop}</span><input type="checkbox" role="switch" className="switch"
          checked={data.autoStop} onChange={() => setData(value => ({ ...value, autoStop: !value.autoStop }))} /></label>
        <label className="setting"><span>{ui.readAloud}</span><input type="checkbox" role="switch" className="switch"
          checked={!data.muted} onChange={() => setData(value => ({ ...value, muted: !value.muted }))} /></label>
        <FamilyLink family={family} open={() => open('family')} />
      </div>
    </>}
    <FamilyInsights key={active} book={book} next={next} start={start} />
    <div className="profile-settings">
      {!mobile && <FamilyLink family={family} open={() => open('family')} />}
      {!mobile && <label className="auto"><input type="checkbox" checked={data.autoStop}
        onChange={() => setData(value => ({ ...value, autoStop: !value.autoStop }))} />{ui.autoStop}</label>}
      {mobile && install && <button className="listen-link install-app" onClick={install}><Download size={18} />{ui.install}</button>}
      {!!(rounds || book.saved) && <button className="text-button" onClick={() => open('erase')}>
        <Trash2 size={16} />{ui.clear}</button>}
    </div>
  </section>
}
