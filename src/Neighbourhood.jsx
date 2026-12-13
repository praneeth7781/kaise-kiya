import React from 'react'
import { Check, Lock, Volume2 } from 'lucide-react'
import { useCopy } from './copy.js'
import { placeStatus, recommendation } from './workbook.js'

// Chiku is a small screen with a friendly face. Moods: hello, talking, listening, thinking, curious, happy.
const ink = '#3d46b8'
const faces = {
  hello: { eyes: 1, brows: ['M32 40Q38 37 44 39.5', 'M56 39.5Q62 37 68 40'], mouth: <path d="M44 64Q50 69 56 64" /> },
  listening: { eyes: 7.2 / 6.5, brows: ['M32 37Q38 33 44 36', 'M56 36Q62 33 68 37'], mouth: <ellipse cx="50" cy="66" rx="3.2" ry="3.8" fill={ink} stroke="none" /> },
  thinking: { eyes: 1, look: [1.2, -1.2], brows: ['M32 41L44 40.5', 'M56 38Q62 33 68 37'], mouth: <path d="M45 66Q51 64 56 65" /> },
}
faces.curious = faces.thinking
faces.talking = { ...faces.hello, mouth: <ellipse className="chiku-mouth" cx="50" cy="65" rx="4" ry="3.2" fill={ink} stroke="none" /> }

export function Chiku({ mood = 'hello' }) {
  const happy = mood === 'happy'
  const face = faces[mood] || faces.hello
  return <svg className={'chiku chiku-' + mood} viewBox="-10 -8 120 116" aria-hidden="true" fill="none"
    stroke={ink} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
    <g className="chiku-body">
      <rect x="10" y="16" width="80" height="76" rx="26" fill="#fff" stroke="#e4e4e7" strokeWidth="2" />
      <rect x="18" y="24" width="64" height="60" rx="20" fill="#eef0ff" stroke="none" />
      {happy ? <>
        <path d="M32 53Q38 45 44 53M56 53Q62 45 68 53" strokeWidth="3.2" />
        <path d="M32 38Q38 35 44 37.5M56 37.5Q62 35 68 38" />
        <path d="M41 61Q50 75 59 61Z" fill={ink} stroke="none" />
        <path d="M45.5 67.5Q50 64.5 54.5 67.5Q50 71 45.5 67.5Z" fill="#ff7d86" stroke="none" />
      </> : <>
        {[38, 62].map(x => <g key={x} className="chiku-eye" stroke="none">
          <ellipse cx={x} cy="52" rx="5" ry={6.5 * (face.eyes || 1)} fill={ink} />
          <circle cx={x + 1.6 + (face.look?.[0] || 0)} cy={49.6 + (face.look?.[1] || 0)} r="1.7" fill="#fff" />
        </g>)}
        {face.brows.map(d => <path key={d} d={d} />)}
        {face.mouth}
      </>}
      {[29, 71].map(x => <ellipse key={x} cx={x} cy="61" rx="5.5" ry="3.2" fill="#9aa3ff" stroke="none" opacity={happy ? .55 : .35} />)}
    </g>
    {happy && <path d="M2 12l1.6 5 5 1.6-5 1.6L2 25l-1.6-4.8-5-1.6 5-1.6ZM100 4l1.6 5 5 1.6-5 1.6-1.6 5-1.6-5-5-1.6 5-1.6Z" fill="#f2b53a" stroke="none" />}
    {mood === 'listening' && <path className="chiku-ear" d="M96 44q5 8 0 16M100 39q9 13 0 26" stroke="#5e6ad2" strokeWidth="2.6" />}
    {mood === 'thinking' && [0, 1, 2].map(i => <circle key={i} className="chiku-dot" cx={86 + i * 8} cy={10 - i * 3} r="3" fill="#5e6ad2" stroke="none" style={{ animationDelay: i * .16 + 's' }} />)}
    {mood === 'curious' && <path d="M94 6c1-8 13-6 9 2l-4 4v2m0 5v1" stroke="#5e6ad2" strokeWidth="3" />}
  </svg>
}

function Skyline() {
  return <svg className="skyline" viewBox="0 0 600 160" preserveAspectRatio="none" aria-hidden>
    <circle fill="#ffe49a" cx="54" cy="38" r="22"/>
    <path fill="#fff" d="M102 33q2-10 16-9c3-19 33-19 37 0q18-1 19 9ZM355 42q3-10 15-9c3-22 30-24 35 0q12-2 15 9ZM520 26q4-9 12-6c3-15 26-15 31 0q16-1 18 6Z"/>
    <path fill="#abcfdf" d="M0 60h24v20h14V42h5V31h17v11h6v47h73V61h33V49h22v29h21V33h7V22h17v11h11v64h50V61h52V43h21v54h14V65h40V46h39v37h43V55h25V37h12V26h19v11h21v33h24v65H0Z"/>
    <path stroke="#d9f4fa" strokeWidth="9" strokeDasharray="7 6" d="M0 89h600M219 45h26m-26 18h20m316-12h19"/>
    <path d="M0 98q18-19 38 6q10-9 26 1H140q15-18 28-5q25-35 50-4H340q20-30 47-2q15-21 36 9h120q28-23 57-7v40H0Z" fill="#8dcda2"/>
    {[14,195,390,585].map((x,i) => <g key={x} transform={`translate(${x} ${i%2?0:12})`}>
      <path d="M0 123V68" stroke="#856249" strokeWidth="5"/>
      <path d="M0 88c-40 4-21-48 0-48s37 54 0 48" fill="#50b68c"/>
      <path d="M0 82V65m0 15l11-10m-11 5l-8-8" stroke="#218b73" fill="none" strokeWidth="3"/>
    </g>)}
    <path fill="#f2d2a0" d="M0 119h600v41H0Z"/>
    <path fill="#ffedbf" d="M0 132h600v28H0Z"/>
    <path stroke="#e5c68e" strokeWidth="3" strokeLinecap="round" d="M17 144h20m14-6h6m107 15h15m23-12h30m166 5h39m113-5h15m-57 10h7"/>
  </svg>
}

function Mangoes() {
  return <>
    <path fill="#dc8552" d="M46 51h6v73h-6zm103 0h6v73h-6zM39 99h124v29H39Z"/>
    <path stroke="#a35738" d="M42 109h118m-118 9h118"/>
    {[0,1,2,3,4].map(i => <g key={i} transform={`translate(${53+24*i} 89)`}>
      <path fill="#53b981" d="M-5-8q-9-2-10-12q11 0 10 12"/>
      <path fill={i%2 ? '#ffae19' : '#ffce30'} d="M-10-2c2-14 23-12 20 2S-13 13-10-2Z"/>
      <path d="M-5-4l4-2" stroke="#fff3a2" strokeWidth="3"/>
    </g>)}
    <path fill="#ffe08c" d="M32 59L49 29h103l17 30Z"/>
    {[0,1,2,3,4,5].map(i => <path key={i} fill={i%2 ? '#fff0bd' : '#fa6942'} d={`M${49+i*17} 29h17L${32+(i+1)*23} 58v5a11.5 11.5 0 0 1-23 0v-5Z`}/>)}
    <path fill="#59996c" d="M102 25Q103 8 122 13Q116 27 102 25Z"/>
    <path d="M101 28l-7-13" strokeWidth="4"/>
    <rect x="80" y="102" width="40" height="22" rx="4" fill="#fff6d1"/>
    <path d="M94 107h12m-12 4h12m-8-4q10 5-3 7l7 6" fill="none"/>
  </>
}

function Stationery() {
  return <>
    <path fill="#f5a687" d="M38 50h125v78H38Z"/>
    <rect x="49" y="76" width="60" height="40" rx="3" fill="#805b68"/>
    <path d="M50 106h57" stroke="#ffe8ad" strokeWidth="4"/>
    {['#ffc741','#a0d9d2','#fff2c9','#ea7957','#87b3fb'].map((fill,i) =>
      <rect key={fill} fill={fill} x={53+i*10} y={83+i%3*3} width="10" height={21-i%3*3} rx="1"/>)}
    <path fill="#529bad" d="M120 128V75h32v53Z"/>
    <path d="M128 102v8" stroke="#fff" strokeWidth="3"/>
    <rect x="30" y="35" width="140" height="29" rx="5" fill="#f46b55"/>
    <path d="M35 57h130" stroke="#ffb898" strokeWidth="3"/>
    <path fill="#fff1cd" d="M74 20q16-6 26 2 10-8 26-2v28q-17-6-26 2-10-8-26-2Z"/>
    <path d="M100 22v28m-18-22h10m-10 7h10m16-7h10m-10 7h10" fill="none"/>
  </>
}

function Bus() {
  return <>
    <path d="M29 64v64m-7 0h15" strokeWidth="4"/>
    <circle cx="29" cy="57" r="14" fill="#f66844"/>
    <path d="M21 57h16" stroke="#fff8e8" strokeWidth="5"/>
    <path fill="#ffb433" d="M45 105V70q0-18 17-18h91q14 0 16 16l6 24v24q0 5-6 5H50q-5 0-5-5Z"/>
    <path d="M46 103h128v9H46Z" fill="#f77545" stroke="none"/>
    {[54,77,100].map(x => <rect key={x} x={x} y="65" width="18" height="24" rx="3" fill="#a9e3f0"/>)}
    <path fill="#8ddce8" d="M145 65h22l7 24h-29ZM125 65h14v47h-14Z"/>
    <path d="M154 82l7-10M107 83l6-10M61 83l6-10" stroke="#f5fdff" strokeWidth="3"/>
    <path d="M56 96h61m48 3h9" strokeWidth="3"/>
    <path d="M68 52v-8h70v8" fill="none"/>
    <rect x="78" y="36" width="28" height="15" rx="4" fill="#ea7a60"/>
    {[72,150].map(cx => <g key={cx}><circle cx={cx} cy="120" r="12" fill="#2e4563"/><circle cx={cx} cy="120" r="6" fill="#d6e3ea"/></g>)}
  </>
}

function Sweets() {
  return <>
    <path d="M35 76 57 23h93l19 53" fill="#ffbf64" />
    <path d="M45 74 62 31h82l14 43" fill="#ffebbd" stroke="#c15533" />
    <path d="m29 88 20-27h103l20 27v33l-15 10H43l-14-10Z" fill="#e86559" />
    <path d="m29 88 22-23h98l23 23-14 12H43Z" fill="#902d53" />
    {[[62,65],[99,65],[136,65],[53,82],[84,82],[116,82],[148,82],[81,50],[116,50]].map(([x,y]) =>
      <g key={x} transform={`translate(${x} ${y})`}>
        <circle r="16" fill="#ffb21e"/><path d="M-11-4Q-7-13 2-11" fill="none" stroke="#fff7bc" strokeWidth="4"/>
        <path d="m5-5 3 3M-3 6l3 1" stroke="#b24b11" /></g>)}
    <path d="M29 88 47 99h108l17-11v33l-15 10H43l-14-10Z" fill="#ed6657"/>
    <path d="M45 113h110" stroke="#ffe49a" strokeWidth="5"/>
    <path d="M90 99h21v32H90Z" fill="#ffdf88" />
    <path d="M100 104l11 10-11 11-11-11Z" fill="#fffcdb" />
  </>
}

function Cricket() {
  return <>
    <ellipse cx="100" cy="116" rx="86" ry="19" fill="#93d789"/>
    <path d="M51 116h93l-25-38H84Z" fill="#f9cf88"/>
    {[90,102,114].map(x => <rect key={x} x={x} y="40" width="6" height="54" rx="3" fill="#ffeab8"/>)}
    <path d="M89 40h31" strokeWidth="5"/>
    <g transform="rotate(26 62 91)">
      <rect x="51" y="14" width="12" height="48" rx="4" fill="#2b89c4"/>
      <path d="M52 26h10m-10 6h10m-10 6h10" stroke="#bdefff"/>
      <rect x="41" y="50" width="32" height="79" rx="6" fill="#f4bc6b"/>
      <path d="M47 53v70h18V53" fill="#ffe5a0" stroke="none"/>
      <path d="M42 59h30v22l-15 9-15-9Z" fill="#3264b4"/>
      <path d="m49 72 8 6 8-6" fill="none" stroke="white"/>
    </g>
    <circle cx="142" cy="103" r="21" fill="#e94944"/>
    <path d="M128 89q22 5 28 29m-31-26q21 4 28 29" stroke="#fff1bd" strokeDasharray="3 4" fill="none"/>
    <path d="m151 49 9-9m-5 20 16-4m-31-11 2-13" stroke="#e79618" strokeWidth="4"/>
  </>
}

const locations = { mangoes: Mangoes, notebooks: Stationery, tickets: Bus, sweets: Sweets, cricket: Cricket }

export function StoryArt({ item, visited = false, illustration = false }) {
  if (illustration && item === 'mangoes') return <img src="/mango-crate.webp" alt="" width="900" height="600" />
  const Scene = locations[item]
  return <svg className="place" viewBox="0 0 200 160" aria-hidden stroke="#253451" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
    <ellipse cx="100" cy="131" rx="74" ry="7" fill="#ac8145" stroke="none" opacity=".27"/>
    <Scene />
    {visited && <g transform="translate(166 28)">
      <circle r="15" fill="#158258" stroke="white" strokeWidth="3"/>
      <path d="M-7 0l5 5 9-10" fill="none" stroke="white" strokeWidth="4"/>
    </g>}
  </svg>
}

export function Neighbourhood({ story, choose, book }) {
  const ui = useCopy()
  const visitId = React.useId()
  return <div className="neighbourhood">
    <Skyline />
    {Object.keys(locations).map(item => {
      const count = book.progress?.places?.[item] || 0
      const { open, needed } = placeStatus(book, item)
      const select = () => choose(recommendation(book, item).story)
      return <button key={item} onClick={select} aria-pressed={story.item === item} aria-label={ui.stories[item].title}
        disabled={!open} className={open ? undefined : 'locked'}
        aria-describedby={count > 0 || !open ? visitId + item : undefined}>
        <StoryArt item={item} visited={count > 0} />
        <span>{ui.stories[item].title}
          <small className="skill">{ui.skills[item]}</small>
          {!open && <small id={visitId + item} className="lock-note"><Lock size={12} aria-hidden />{ui.moreStars(needed)}</small>}
          {count > 0 && <small id={visitId + item}>{ui.t(count + ' बार अभ्यास', count === 1 ? '1 round' : count + ' rounds', count + ' రౌండ్లు')}</small>}
        </span>
      </button>
    })}
  </div>
}

export function MethodBook({ book, teach }) {
  const ui = useCopy()
  const found = Object.keys(book.progress?.examples || {}).filter(m => Object.hasOwn(ui.methods,m))
  if (!found.length) return null
  return <div className="method-book">
    <h3>{ui.t('अपना तरीका चीकू को सिखाओ', 'Teach Chiku a method you used', 'నీ పద్ధతిని చీకూకి నేర్పు')}</h3>
    <div>{found.map(method => <button key={method} onClick={() => teach(method)}
      aria-description={book.progress.taught?.[method] ? ui.taughtMethod : undefined}>
      {book.progress.taught?.[method] ? <Check size={16} aria-hidden /> : null}{ui.methods[method]}
    </button>)}</div>
  </div>
}

export function Teaching({ game, prompt, listening, busy, speaking, replay, finish, children }) {
  const ui = useCopy()
  const { n, q, known, subtotal, method, example, phase, work, lines, correct } = game
  const done = phase === 'done'
  const mood = listening ? 'listening' : busy ? 'thinking' : done ? 'happy' : speaking ? 'talking' : 'curious'
  return <div className="teaching">
    <details className="previous-work">
      <summary>{ui.previous} · {ui.methods[method]}</summary>
      <div className="proof">{example.equations.map((eq,i) => <b key={i}>{eq}</b>)}</div>
    </details>
    <div className="chiku-work">
      <Chiku mood={mood} />
      <div>
        <strong>{game.goal || q + ' × ' + n} = {done ? game.result ?? q*n : '?'}</strong>
        {(game.given || [known + ' = ' + subtotal]).map((line,i) => <span key={i}>{line}</span>)}
        {work && <span>{work}</span>}
      </div>
    </div>
    <ol className="compare-lines">
      {lines.map((line,i) => <li key={line} className={done ? i === correct ? 'complete' : 'discard' : ''}>
        {done && i === correct && <Check size={16}/>} {line}
      </li>)}
    </ol>
    <div className="reply" role="status">
      <p>{prompt}</p>
      <button className="listen-link" onClick={replay} disabled={listening || busy} aria-label={ui.replay}><Volume2 size={20}/></button>
    </div>
    {done ? <button className="button primary" onClick={finish}>{ui.t('हो गया', 'Done', 'పూర్తయింది')} <Check size={18}/></button> : <>
      {children}
    </>}
  </div>
}
