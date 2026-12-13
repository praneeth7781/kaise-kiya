import React, { useEffect, useRef, useState } from 'react'
import {
  ArrowRight, Check, ChevronRight, Dices, House, Lock, Map, NotebookPen, Pencil, Search, Star, UserRound, Volume2, X
} from 'lucide-react'
import { useCopy } from './copy.js'
import { journeyAt, paths } from './journeys.js'
import { makeLesson } from './lesson.js'
import { spokenEquation } from './coaching.js'
import {
  methodUse, openPlaces, placeStatus, practiceDays, recommendation, roundStars, suggestion, totalStars, unlockStars
} from './workbook.js'
import { Chiku, StoryArt } from './Neighbourhood.jsx'
import { visibleRows } from './practice.js'
import { Results } from './Notebook.jsx'

const places = ['mangoes', 'notebooks', 'tickets', 'sweets', 'cricket']
const placeMethods = { mangoes: ['double', 'add', 'split', 'round'], ...Object.fromEntries(
  Object.entries(paths).map(([item, path]) => [item, path.methods])) }

export function shuffleStory(story, book) {
  if (story.kind) {
    const next = recommendation(book, story.item)
    let index = 1 + Math.floor(Math.random() * 48)
    let lesson = journeyAt(story.kind, index, next.level)
    if (String(lesson.values) === String(story.values)) lesson = journeyAt(story.kind, ++index, next.level)
    return lesson
  }
  const rate = 11 + (story.rate - 11 + 1 + Math.floor(Math.random() * 88)) % 89
  return makeLesson(story.item, rate, 2 + Math.floor(Math.random() * 8))
}

export function TabBar({ view, go }) {
  const ui = useCopy()
  const tabs = [['practice', House, ui.homeTab], ['places', Map, ui.places],
    ['notebook', NotebookPen, ui.myNotebook], ['profile', UserRound, ui.profile]]
  const current = Math.max(0, tabs.findIndex(([id]) => id === view))
  const [held, setHeld] = useState(null)
  const nav = useRef(null)
  const pointer = useRef(null)
  const shown = held ?? current

  // Slide a finger along the bar: the highlight follows it and the tab under it opens on release.
  function tabAt(x) {
    const box = nav.current.getBoundingClientRect()
    return Math.min(tabs.length - 1, Math.max(0, Math.floor((x - box.left) / box.width * tabs.length)))
  }
  function down(event) {
    if (event.button > 0) return
    pointer.current = event.pointerId
    nav.current.setPointerCapture(event.pointerId)
    setHeld(tabAt(event.clientX))
  }
  function move(event) {
    if (pointer.current === event.pointerId) setHeld(tabAt(event.clientX))
  }
  function up(event) {
    if (pointer.current !== event.pointerId) return
    pointer.current = null
    const index = tabAt(event.clientX)
    setHeld(null)
    if (index !== current) go(tabs[index][0])
  }
  function cancel() {
    pointer.current = null
    setHeld(null)
  }

  return <footer className="tab-footer">
    <nav className={'tabbar' + (held === null ? '' : ' sliding')} aria-label={ui.tabs} ref={nav}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel} onLostPointerCapture={cancel}
      style={{ '--tab': shown, '--tabs': tabs.length }}>
      <span className="tab-indicator" aria-hidden />
      {tabs.map(([id, Icon, label], i) => <button key={id} aria-current={view === id ? 'page' : undefined}
        className={i === shown ? 'shown' : undefined}
        onClick={event => { if (event.detail === 0 && view !== id) go(id) }}>
        <Icon size={20} aria-hidden /><span>{label}</span>
      </button>)}
    </nav>
  </footer>
}

export function Stars({ rating, size = 14 }) {
  const ui = useCopy()
  return <span className="stars" role="img" aria-label={ui.starRating(rating)}>
    {[0, 1, 2].map(i => <Star key={i} size={size} aria-hidden className={i < rating ? 'on' : ''}
      fill="currentColor" strokeWidth={0} />)}
  </span>
}

function Ring({ value }) {
  return <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden className="ring">
    <circle cx="7" cy="7" r="6" fill="none" strokeWidth="1.5" />
    {value > 0 && <path d={value >= 1 ? 'M7 1a6 6 0 1 1 0 12a6 6 0 1 1 0-12z' : value >= .5 ? 'M7 3a4 4 0 0 1 0 8z' : 'M7 3a4 4 0 0 1 4 4H7z'} />}
  </svg>
}

function PlaceRow({ book, item, choose }) {
  const ui = useCopy()
  const status = placeStatus(book, item)
  const { open, rounds, rating, needed, inProgress } = status
  return <li>
    <button className="place-row" disabled={!open} onClick={() => choose(item)}
      aria-describedby={open ? undefined : 'lock-' + item}>
      <span className={'place-tile' + (open ? '' : ' locked')}><StoryArt item={item} /></span>
      <span className="place-name"><b>{ui.stories[item].title}</b><small>{ui.skills[item]}</small></span>
      {!open ? <span className="place-lock" id={'lock-' + item}><Lock size={13} aria-hidden />
        <span aria-hidden>{ui.moreStars(needed)}</span><span className="visually-hidden">{ui.lockedPlace(needed)}</span></span> :
        inProgress ? <span className="place-progress"><Ring value={(inProgress - 1) / 3} />{inProgress - 1} / 3</span> :
        rounds ? <Stars rating={rating} /> : <span className="pill">{ui.newPlace}</span>}
    </button>
  </li>
}

export function PlaceList({ book, choose, filter = 'all' }) {
  const shown = places.filter(item => filter === 'all' || (filter === 'open') === placeStatus(book, item).open)
  return <ul className="place-list card">
    {shown.map(item => <PlaceRow key={item} book={book} item={item} choose={choose} />)}
  </ul>
}

function WeekBars({ week, small }) {
  const ui = useCopy()
  const most = Math.max(1, ...week.map(day => day.rounds))
  const label = week.map(day => day.date.toLocaleDateString(ui.language + '-IN', { weekday: 'short' }) + ' ' + day.rounds).join(', ')
  return <div className={'week-bars' + (small ? ' small' : '')} role="img" aria-label={ui.roundsEachDay(label)}>
    {week.map((day, i) => <div key={i} className={i === 6 ? 'today' : ''}>
      <i style={{ height: day.rounds ? `${Math.max(14, day.rounds / most * 100)}%` : undefined,
        animationDelay: (.2 + i * .05) + 's' }} className={day.rounds ? 'bar' : 'none'} />
      {!small && <span>{day.date.toLocaleDateString(ui.language + '-IN', { weekday: 'narrow' })}</span>}
    </div>)}
  </div>
}

export function Home({ book, name, ask, resume, seeAll }) {
  const ui = useCopy()
  const days = practiceDays(book)
  const open = openPlaces(book).length
  const next = recommendation(book)
  const { saved } = book
  const hour = new Date().getHours()
  const greeting = hour < 12 ? ui.goodMorning : hour < 17 ? ui.goodAfternoon : ui.goodEvening
  const item = saved ? saved.story.item : next.story.item
  return <section className="home-screen tab-screen">
    <h1 className="enter">{greeting}{name && <>, <bdi>{name}</bdi></>}</h1>
    <p className="lede enter">{ui.streakLine(days.streak)}</p>
    <div className="stat-tiles enter">
      <div><Star size={16} className="star-icon" fill="currentColor" strokeWidth={0} aria-hidden />
        <b>{days.today.stars}</b><span>{ui.starsToday}</span></div>
      <div><WeekBars week={days.week} small /><b>{days.streak}</b><span>{ui.dayStreak}</span></div>
      <div><Map size={16} aria-hidden /><b>{open} / {places.length}</b><span>{ui.placesOpen}</span></div>
    </div>
    <div className="focus-card enter">
      <div className="focus-inner">
        <span className="eyebrow">{saved ? <><i className="live-dot" />{ui.inProgress}</> : ui.upNext}</span>
        <div className="focus-body">
          <span className="place-tile"><StoryArt item={item} /></span>
          <span><b>{ui.stories[item].title}</b>
            <small>{saved ? ui.questionOf(saved.attempts.length + 1) : suggestion(next, ui)}</small></span>
        </div>
        <div className="focus-actions">
          {saved && <span className="meter"><i style={{ width: (saved.attempts.length / 3 * 100) + '%' }} /></span>}
          <button className="button primary" onClick={saved ? resume : () => ask(next.story)}>
            {saved ? ui.continuePractice : ui.start}<ArrowRight size={17} />
          </button>
        </div>
      </div>
    </div>
    <div className="section-head"><h2>{ui.places}</h2><button className="text-link" onClick={seeAll}>{ui.seeAll}</button></div>
    <PlaceList book={book} choose={item => ask(recommendation(book, item).story)} />
  </section>
}

export function Places({ book, story, ask, custom }) {
  const ui = useCopy()
  const [filter, setFilter] = useState('all')
  const open = openPlaces(book).length
  const counts = { all: places.length, open, locked: places.length - open }
  return <section className="places-screen tab-screen">
    <h1 className="enter">{ui.places}</h1>
    <p className="lede enter">{ui.placesIntro}</p>
    <div className="segmented" role="group" aria-label={ui.places}>
      {[['all', ui.filterAll], ['open', ui.filterOpen], ['locked', ui.filterLocked]].map(([id, label]) =>
        <button key={id} aria-pressed={filter === id} onClick={() => setFilter(id)}>{label} <span>{counts[id]}</span></button>)}
    </div>
    <PlaceList book={book} filter={filter} choose={item => ask(recommendation(book, item).story)} />
    <h2 className="section-label">{ui.makeOwn}</h2>
    <div className="make-own">
      <button onClick={() => ask(shuffleStory(story, book), true)}>
        <Dices size={18} aria-hidden /><b>{ui.newNumbers}</b><small>{ui.newNumbersHint}</small>
      </button>
      <button onClick={custom}>
        <Pencil size={18} aria-hidden /><b>{ui.custom}</b><small>{ui.ownQuestionHint}</small>
      </button>
    </div>
  </section>
}

export function Reward({ run, book, name, streak, another, home, teach, teachMethod, children }) {
  const ui = useCopy()
  const { attempts } = run
  const item = attempts[0].lesson.kind || attempts[0].lesson.item
  const earned = roundStars({ attempts })
  const rating = Math.floor(earned / 3)
  const after = totalStars(book)
  const before = after - earned
  const unlocked = Object.entries(unlockStars).filter(([, need]) => before < need && after >= need).map(([place]) => place)
  const used = {}
  for (const attempt of attempts) used[attempt.method] = (used[attempt.method] || 0) + 1
  const solo = attempts[2]
  return <section className="reward-screen">
    <div className="reward-glow" aria-hidden />
    <div className="reward-top">
      <span>{ui.placeDone(ui.stories[item]?.title || '')}</span>
      <button className="icon-button" aria-label={ui.goHome} onClick={home}><X size={16} /></button>
    </div>
    <div className="reward-hero">
      <svg className="reward-ring" viewBox="0 0 164 164" aria-hidden><circle cx="82" cy="82" r="70" className="track" />
        <circle cx="82" cy="82" r="70" className="progress" style={{ strokeDashoffset: 440 - 440 * rating / 3 }} /></svg>
      <Chiku mood="happy" />
    </div>
    <Stars rating={rating} size={30} />
    <h1>{ui.wellDone(name)}</h1>
    <p className="lede">{solo.hints ? ui.withHints : solo.assisted ? ui.withSteps : solo.retries ? ui.selfCorrected : ui.withoutHelp}</p>
    <div className="stat-strip card">
      <div><b>+{earned}</b><span>{ui.starsLabel}</span></div>
      <div><b>{streak}</b><span>{ui.dayStreak}</span></div>
      <div><b>{openPlaces(book).length} / {places.length}</b><span>{ui.placesOpen}</span></div>
    </div>
    <h2 className="section-label">{ui.howSolved}</h2>
    <ul className="card method-list">
      {Object.entries(used).map(([method, count]) => <li key={method}>
        <b>{ui.methods[method]}</b><span>{ui.times(count)}</span>
      </li>)}
      {unlocked.map(place => <li key={place} className="unlock">
        <span className="place-tile"><StoryArt item={place} /></span>
        <b>{ui.unlocked(ui.stories[place].title)}</b><span className="pill">{ui.newPlace}</span>
      </li>)}
    </ul>
    <details className="working card">
      <summary>{ui.seeWorking}<ChevronRight size={17} aria-hidden /></summary>
      <Results attempts={attempts} />
    </details>
    {children}
    <div className="reward-actions">
      {teachMethod && <button className="button secondary" onClick={() => teach(teachMethod)}>
        {ui.teachThis(ui.methods[teachMethod])}</button>}
      <button className="button primary" onClick={another}>{ui.another}<ArrowRight size={18} /></button>
    </div>
  </section>
}

export function MethodCards({ book, discovered, taught, teach, listen }) {
  const ui = useCopy()
  const use = methodUse(book)
  const open = openPlaces(book)
  const missing = open.flatMap(item => placeMethods[item].filter(id => !discovered.includes(id)).map(id => [id, item]))[0]
  return <div className="method-cards">
    {discovered.map(id => {
      const example = book.progress.examples[id]
      const shared = taught.includes(id)
      const count = use[id]?.count
      return <article className="card method-card" key={id}>
        <div className="method-head"><h2>{ui.methods[id]}</h2>
          {shared ? <span className="taught"><Check size={13} aria-hidden />{ui.taughtMethod}</span> :
            count === 1 && <span className="pill">{ui.newPlace}</span>}
        </div>
        <div className="mono-box">{example.equations.map((eq, i) => <span key={i}>{eq}</span>)}</div>
        <div className="method-foot">
          <span>{count ? ui.usedAt(count, ui.stories[use[id].item].title) : ''}</span>
          <span className="method-buttons">
            <button className="icon-button" aria-label={ui.hearSteps} onClick={() => listen(example.equations
              .map(eq => spokenEquation(eq, ui.language)).join(ui.language === 'hi' ? '। ' : '. '), 'notebook')}>
              <Volume2 size={16} /></button>
            <button className={shared ? 'button secondary small' : 'button primary small'} onClick={() => teach(id)}>
              {shared ? ui.teachAgain : ui.teach}</button>
          </span>
        </div>
      </article>
    })}
    {!discovered.length && <div className="card empty-note"><Chiku /><p>{ui.methodsEmpty}</p></div>}
    {missing && <div className="method-missing">
      <Search size={18} aria-hidden />
      <span><b>{ui.methods[missing[0]]}</b><small>{ui.notFound(ui.stories[missing[1]].title)}</small></span>
    </div>}
  </div>
}

export function WeekCard({ book, next, start }) {
  const ui = useCopy()
  const days = practiceDays(book)
  const item = book.saved ? book.saved.story.item : next.story.item
  return <section className="card week-card">
    <div className="week-head"><h2>{ui.thisWeek}</h2><span className="pill quiet">{ui.forParents}</span></div>
    <dl className="week-stats">
      <div><dd>{days.rounds}</dd><dt>{ui.weekRounds}</dt></div>
      <div><dd>{ui.aloneOf(days.alone, days.rounds)}</dd><dt>{ui.soloLabel}</dt></div>
      <div><dd>{days.stars}</dd><dt>{ui.starsLabel}</dt></div>
    </dl>
    <WeekBars week={days.week} />
    <div className="week-next">
      <span><small>{book.saved ? ui.inProgress : ui.practiseNext}</small><b>{ui.stories[item].title}</b></span>
      <button className="button primary square" aria-label={ui.start} onClick={() => start(next.story)}><ArrowRight size={17} /></button>
    </div>
  </section>
}

// The lesson on the phone: a ruled page for the child's working, Chiku with a face
// that moves for each state, and a dark recording bar while the child speaks.
export function Sheet({ run, listening, interim, footer, children }) {
  const ui = useCopy()
  const empty = !visibleRows(run).length && !run.coach && !run.notation?.pending
  const live = listening || !!interim
  return <section className={'work-sheet' + (live ? ' live' : '') + (empty ? ' empty' : '')} aria-label={ui.yourWork}>
    <div className="sheet-head"><b>{ui.yourWork}</b>
      {live && <span className="live-status"><i aria-hidden />{ui.writingLive}</span>}</div>
    {children}
    {empty && !interim && <div className="ghost-rows" aria-hidden>{[0, 1].map(i =>
      <div key={i}><i /><b /><i /><span>=</span><i className="wide" /></div>)}</div>}
    {empty && !live && <p className="sheet-tip">{ui.sheetTip}</p>}
    {interim && <p className="live-words" aria-live="polite">{interim}<span className="caret" aria-hidden /></p>}
    {footer}
  </section>
}

export function ChikuStage({ mood }) {
  return <span className={'chiku-stage stage-' + mood} aria-hidden>
    {mood === 'talking' && <><i /><i /><i /></>}
    <Chiku mood={mood} />
  </span>
}

export function SoundBars({ count = 4 }) {
  return <span className="sound-bars" aria-hidden>{Array.from({ length: count }, (_, i) =>
    <i key={i} style={{ animationDelay: (i * .13) + 's' }} />)}</span>
}

const pillBars = [12, 20, 28, 16, 34, 22, 30, 14, 26, 36, 18, 24, 32, 12, 28, 20, 34, 16, 24, 30, 14, 22]

function Elapsed() {
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => setSeconds(value => value + 1), 1000)
    return () => clearInterval(timer)
  }, [])
  return <span className="elapsed">{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</span>
}

export function ListenPill({ busy, status, children }) {
  return <div className={'listen-pill' + (busy ? ' busy' : '')}>
    {busy ? <span className="pill-status">{status}</span> : <>
      <Elapsed />
      <span className="pill-wave" aria-hidden>{pillBars.map((height, i) =>
        <i key={i} style={{ height, animationDuration: (.55 + (i * 7 % 5) * .12) + 's', animationDelay: -(i * .17) + 's' }} />)}</span>
    </>}
    {children}
  </div>
}
