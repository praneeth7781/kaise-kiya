import React from 'react'
import { Check, Volume2 } from 'lucide-react'
import { useCopy } from './copy.js'
import { recommendation } from './workbook.js'

export function Chiku({ mood = 'hello' }) {
  const happy = mood === 'happy'
  const curious = mood === 'curious'
  return <svg className={'chiku chiku-' + mood} viewBox="0 0 120 120" aria-hidden="true" fill="none" stroke="#162d56" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
    <ellipse cx="60" cy="109" rx="34" ry="5" fill="#254479" opacity=".12" stroke="none"/>
    <g className="bird">
      <path d="M49 97v11l-7 1m23-12v11l7 1" strokeWidth="4"/>
      <path d="M35 86Q15 87 10 73Q6 95 32 99L23 102Q44 108 50 96" fill="#158caa"/>
      <path d="M30 64Q21 102 58 102Q95 103 88 63" fill="#2383cf"/>
      <ellipse cx="61" cy="86" rx="19" ry="14" fill="#bde9ff" stroke="none"/>
      <path d="M76 78Q91 99 102 83Q96 72 84 66" fill="#2158a8" className="wing"/>
      <path d="M44 75Q34 94 22 86Q24 71 34 68" fill="#2158a8"/>
      <path d="M37 68Q29 75 13 70L19 77L14 82Q27 83 40 75M35 67Q61 78 86 66L86 74Q63 86 35 76Z" fill="#ff7045"/>
      <g className="bird-head">
        <path d="M53 32L42 15m14 14L56 9m3 23L69 14"/>
        {[41, 56, 70].map((x,i) => <circle key={x} cx={x} cy={i === 1 ? 8 : 13} r="5" fill="#2bcfa6"/>)}
        <path fill="#339ef1" d="M27 56C25 36 40 23 59 23C81 22 95 36 94 56Q94 75 61 75Q26 75 27 56Z"/>
        <path fill="#fcfaff" stroke="none" d="M33 56C33 35 51 30 61 46C71 30 89 35 89 56Q89 71 61 72Q33 71 33 56"/>
        {[47,76].map(x => <g key={x}>
          {happy ? <path d={`M${x-6} 53q6 -9 12 0`} strokeWidth="3.6"/> :
            <g className="bird-eye"><ellipse cx={x} cy="51" rx="5" ry="6.7" fill="#152c4b" stroke="none"/>
              <circle cx={x+1} cy="48.5" r="1.8" fill="#fff" stroke="none"/></g>}
          <ellipse cx={x < 60 ? 40 : 82} cy="60" rx="4.4" ry="2.5" fill="#ffa88e" stroke="none"/>
        </g>)}
        <path d="M53 58Q61 51 69 58Q61 71 53 58Z" fill="#ffc438" strokeWidth="2"/>
        {(happy || mood === 'talking') && <path d="M54 59H68Q61 73 54 59Z" fill="#ef7742" strokeWidth="1.8" className="beak"/>}
        {curious && <path d="M70 39q6 -5 12 -2"/>}
      </g>
    </g>
    {happy && <path d="M14 23l2 7 7 2-7 2-2 7-2-7-7-2 7-2ZM102 12l2 8 8 2-8 2-2 8-2-8-8-2 8-2Z" stroke="#ea9419" fill="#ffdb60"/>}
    {mood === 'listening' && <path d="M103 40q9 8 0 17m5-24q17 15 0 31" stroke="#2259be" strokeWidth="4"/>}
    {mood === 'thinking' && [0,1,2].map(i => <circle key={i} cx={86+i*12} cy={18-i*3} r="4" fill="#2259be" stroke="none" style={{ animationDelay: i*.16+'s' }}/>)}
    {curious && <path d="M97 18c1-10 18-7 12 3l-6 6v3m0 7v1" stroke="#2259be" strokeWidth="4"/>}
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
  const en = ui.language === 'en'
  return <div className="neighbourhood">
    <Skyline />
    {Object.keys(locations).map(item => {
      const count = book.progress?.places?.[item] || 0
      const select = () => choose(recommendation(book, item).story)
      return <button key={item} onClick={select} aria-pressed={story.item === item} aria-label={ui.stories[item].title}
        aria-describedby={count > 0 ? visitId + item : undefined}>
        <StoryArt item={item} visited={count > 0} />
        <span>{ui.stories[item].title}
          <small className="skill">{ui.skills[item]}</small>
          {count > 0 && <small id={visitId + item}>{en ? count === 1 ? '1 round' : count + ' rounds' : count + ' बार अभ्यास'}</small>}
        </span>
      </button>
    })}
  </div>
}

export function MethodBook({ book, teach }) {
  const ui = useCopy()
  const en = ui.language === 'en'
  const found = Object.keys(book.progress?.examples || {}).filter(m => Object.hasOwn(ui.methods,m))
  if (!found.length) return null
  return <div className="method-book">
    <h3>{en ? 'Teach Chiku a method you used' : 'अपना तरीका चीकू को सिखाओ'}</h3>
    <div>{found.map(method => <button key={method} onClick={() => teach(method)}
      aria-description={book.progress.taught?.[method] ? en ? 'Taught to Chiku' : 'चीकू को सिखाया' : undefined}>
      {book.progress.taught?.[method] ? <Check size={16} aria-hidden /> : null}{ui.methods[method]}
    </button>)}</div>
  </div>
}

export function Teaching({ game, prompt, listening, busy, speaking, replay, finish, children }) {
  const ui = useCopy()
  const en = ui.language === 'en'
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
    {done ? <button className="button primary" onClick={finish}>{en ? 'Done' : 'हो गया'} <Check size={18}/></button> : <>
      {children}
    </>}
  </div>
}
