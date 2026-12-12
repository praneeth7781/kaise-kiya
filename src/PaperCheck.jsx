import React, { useEffect, useImperativeHandle, useRef, useState } from 'react'
import { Camera, Check, Volume2, X } from 'lucide-react'
import { useCopy } from './copy.js'
import { checkPaper, correctPaper, extractLines } from './paper.js'
import { spokenEquation } from './coaching.js'

async function preview(file) {
  if (file.size > 12000000 || !['image/jpeg','image/png','image/webp'].includes(file.type)) throw new Error('Invalid photo')
  const bitmap = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height))
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  const pen = canvas.getContext('2d')
  pen.fillStyle = 'white'
  pen.fillRect(0,0,canvas.width,canvas.height)
  pen.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  const image = canvas.toDataURL('image/jpeg', .8)
  if (image.length > 900000) throw new Error('Large photo')
  return image
}

function comparison({ status, expression, written, said, index }, en) {
  return (en ? {
    unclear: 'Check the numbers and signs. Use one calculation per line with an equals sign and a result.',
    different: `For ${expression}, I heard ${said} and read ${written}. Say the result again, or edit line ${index}.`,
    totals: `I heard ${said}, but the last line says ${written}. Which total did you mean?`,
    retry: `Look at line ${index}. You wrote ${written}. What do you get for ${expression}?`,
    partial: `The lines add up, but ${written} doesn’t finish this question. What comes next?`,
    explain: 'These calculations check out. Tell me how they solve the question.',
    connect: 'The total matches. Show how these lines use the numbers in the question, or add the missing step.',
    agrees: 'The calculations check out and the totals agree. You can use different methods.'
  } : {
    unclear: 'नंबर और निशान फिर देखो। हर लाइन में एक हिसाब, बराबर और जवाब लिखो।',
    different: `${expression} के लिए मैंने ${said} सुना, पर लिखा है ${written}। जवाब फिर से बोलो या लाइन ${index} ठीक करो।`,
    totals: `मैंने ${said} सुना। आखिरी लाइन में ${written} है। तुम कौन सा जवाब देना चाहते हो?`,
    retry: `लाइन ${index} पर ${written} लिखा है। ${expression} कितना होता है?`,
    partial: `लाइनें सही हैं। ${written} के बाद सवाल पूरा करने के लिए क्या करोगे?`,
    explain: 'ये हिसाब सही है। अब बताओ, इससे सवाल कैसे हल किया?',
    connect: 'जवाब मिल गया। सवाल के नंबरों से यहाँ तक कैसे पहुँचे? बीच का कदम लिखो।',
    agrees: 'हिसाब सही है और दोनों जवाब मिलते हैं। अलग तरीकों से भी कर सकते हो।'
  })[status]
}

export function PaperCheck({ ref, lesson, session, say, disabled }) {
  const ui = useCopy()
  const en = ui.language === 'en'
  const [open, setOpen] = useState(false)
  const [image, setImage] = useState('')
  const [lines, setLines] = useState(null)
  const [confirmed, setConfirmed] = useState(false)
  const [error, setError] = useState('')
  const [waiting, setWaiting] = useState(false)
  const request = useRef(null)
  useEffect(() => () => request.current?.abort(), [])

  async function read(file) {
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    setWaiting(true)
    setError('')
    setConfirmed(false)
    const timeout = setTimeout(() => controller.abort(), 18000)
    try {
      if (file) {
        const source = await preview(file)
        if (!controller.signal.aborted) setImage(source)
      } else {
        const values = await extractLines('photo', { image }, controller.signal)
        if (!values.length) throw new Error('No equations')
        if (!controller.signal.aborted) setLines(values.join('\n'))
      }
    } catch {
      if (request.current === controller) setError(file ? 'file' : 'read')
    } finally {
      clearTimeout(timeout)
      if (request.current === controller) {
        setWaiting(false)
        if (!file) setImage('')
      }
    }
  }

  function close() {
    request.current?.abort()
    request.current = null
    setOpen(false)
    setImage('')
    setLines(null)
    setConfirmed(false)
    setWaiting(false)
    setError('')
  }

  const result = confirmed && checkPaper(lines, lesson, session)
  const message = result ? comparison(result, en) : ''
  useImperativeHandle(ref, () => ({
    correct(text) {
      if (!result || session.hearing || (!session.ready && session.history.length)) return false
      const corrected = correctPaper(lines, result, text, ui.language)
      if (corrected === undefined) return false
      if (corrected === null) {
        say(spokenEquation(message, ui.language), 'tutor')
        return true
      }
      setLines(corrected)
      const next = comparison(checkPaper(corrected, lesson, session), en)
      say(spokenEquation(next, ui.language), 'tutor')
      return true
    }
  }))
  const title = en ? 'Show my notebook' : 'कॉपी दिखाओ'
  if (!open) return <button disabled={disabled} className="listen-link paper-link" onClick={() => setOpen(true)}><Camera size={18}/>{title}</button>
  return <section className="paper-check">
    <div className="row-heading"><h3>{title}</h3><button aria-label={ui.close} onClick={close}><X size={18}/></button></div>
    {lines === null && !image && !waiting && <>
      <p>{en ? 'Choose a crop of just the sums. Leave out names and faces. Only “Read photo” sends it to OpenAI. We don’t save the photo in your notebook.' :
        'सिर्फ़ हिसाब की फ़ोटो चुनो। नाम या चेहरा न आए। “फ़ोटो पढ़ो” दबाने पर ही फ़ोटो OpenAI को जाएगी। फ़ोटो ऐप में सेव नहीं होगी।'}</p>
      <input aria-label={title} type="file" accept="image/jpeg,image/png,image/webp"
        onChange={e => e.target.files[0] && read(e.target.files[0])} />
    </>}
    {image && <img src={image} alt={en ? 'Preview of the selected page' : 'चुनी हुई फ़ोटो'}/>}
    {waiting && <p role="status">{en ? 'Reading…' : 'पढ़ रहे हैं…'}</p>}
    {image && !waiting && <button className="button secondary" disabled={disabled} onClick={() => read()}>{en ? 'Read photo' : 'फ़ोटो पढ़ो'}</button>}
    {error && <p role="alert">{error === 'file' ? (en ? 'Try a smaller JPG or PNG.' : 'छोटी JPG या PNG चुनो।') :
      (en ? 'I couldn’t read the page. Try a clearer photo or tell me aloud.' : 'फ़ोटो नहीं पढ़ पाया। साफ़ फ़ोटो चुनो या बोलकर बताओ।')}</p>}
    {lines !== null && <>
      <label>{en ? 'Check what I read. Fix any misread signs or numbers.' : 'मैंने ये पढ़ा। कोई नंबर या निशान ग़लत पढ़ा हो तो ठीक कर दो।'}
        <textarea rows={Math.min(6,lines.split('\n').length + 1)} maxLength={1200} value={lines}
          onChange={event => { setLines(event.target.value); setConfirmed(false) }}/></label>
      {!confirmed && <button className="button secondary" disabled={disabled || !lines.trim()} onClick={() => {
        setConfirmed(true)
        say(spokenEquation(comparison(checkPaper(lines, lesson, session), en), ui.language), 'tutor')
      }}><Check size={18}/>{en ? 'These are my lines' : 'हाँ, यही लिखा है'}</button>}
    </>}
    {message && <div role="status" className="reply"><p>{message}</p>
      <button className="listen-link" disabled={disabled} aria-label={ui.replay} onClick={() => say(spokenEquation(message, ui.language), 'tutor', true)}>
        <Volume2 size={18}/></button></div>}
  </section>
}
