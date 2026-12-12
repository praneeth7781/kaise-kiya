import React, { useEffect, useState } from 'react'
import { ChevronRight, Cloud, CloudOff, Eye, EyeOff, RefreshCw } from 'lucide-react'
import { useCopy } from './copy.js'
import { minPasswordLength, maxPasswordLength, validPassword } from './password.js'
import './family.css'

export const familyTitle = language => language === 'en' ? 'Family sync' : 'परिवार की कॉपियाँ'

function summary({ id, status, dirty, online }, en) {
  if (!id) return en ? 'Parents · Sign in or create an account' : 'माता-पिता साइन इन करें या खाता बनाएँ'
  if (status === 'expired') return en ? 'Sign in again to sync' : 'फिर से साइन इन करें'
  if (status === 'conflict') return en ? 'Changes on another device' : 'दूसरे डिवाइस पर बदलाव हुए हैं'
  if (!online || status === 'failed') return en ? 'Sync paused · Try again' : 'सिंक रुका है · फिर कोशिश करें'
  if (dirty || status !== 'idle') return en ? 'Syncing…' : 'सिंक हो रहा है…'
  return en ? 'All three notebooks synced' : 'तीनों कॉपियाँ सिंक हो गईं'
}

export function FamilyLink({ family, open }) {
  const { language } = useCopy()
  const Icon = family.online ? Cloud : CloudOff
  return <button className="family-link" onClick={open}>
    <Icon size={23} /><span>{familyTitle(language)}<small>{summary(family, language === 'en')}</small></span>
    <ChevronRight size={18} />
  </button>
}

function Password({ name, label, creating, en }) {
  const [visible, show] = useState(false)
  return <div>
    <label htmlFor={name}>{label}</label>
    <div className="password-row">
      <input id={name} name={name} required type={visible ? 'text' : 'password'} maxLength={maxPasswordLength}
        autoComplete={creating ? 'new-password' : 'current-password'} spellCheck={false} autoCapitalize="none" />
      <button type="button" aria-pressed={visible} aria-label={en ? 'Show password' : 'पासवर्ड दिखाएँ'} onClick={() => show(!visible)}>
        {visible ? <EyeOff size={19} /> : <Eye size={19} />}
      </button>
    </div>
    {creating && <small>{en ? `Use ${minPasswordLength} or more characters. Try a few unrelated words.` : `कम से कम ${minPasswordLength} अक्षर रखें। कुछ अलग-अलग शब्द जोड़ सकते हैं।`}</small>}
  </div>
}

export function FamilyPanel({ family, back }) {
  const { language } = useCopy()
  const en = language === 'en'
  const { id, status, account, online, dirty } = family
  const [page, setPage] = useState(id ? 'home' : 'join')
  const [error, setError] = useState('')
  const [changed, setChanged] = useState(false)
  const [configured, setConfigured] = useState(null)
  const busy = ['busy', 'syncing', 'check'].includes(status)
  const create = page === 'create'
  const labels = {
    create: en ? 'Create family account' : 'परिवार का खाता बनाएँ',
    join: en ? 'Sign in' : 'साइन इन करें',
    password: en ? 'Change password' : 'पासवर्ड बदलें',
    leave: en ? 'Sign out on this device' : 'इस डिवाइस से साइन आउट करें',
    delete: en ? 'Permanently delete' : 'हमेशा के लिए मिटाएँ'
  }

  useEffect(() => {
    if (id || !online) return
    const controller = new AbortController()
    fetch('/api/family', { signal: controller.signal }).then(r => r.json())
      .then(result => setConfigured(result.configured === true)).catch(() => {
        if (!controller.signal.aborted) setConfigured(false)
      })
    return () => controller.abort()
  }, [id, online])

  function open(next) {
    setChanged(false)
    setError('')
    setPage(next)
  }

  async function submit(event) {
    event.preventDefault()
    if (busy || page === 'home') return
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    fields.username = family.username || fields.username?.trim().toLowerCase()
    if (create && !/^[a-z0-9_]{3,30}$/.test(fields.username)) {
      return setError(en ? 'Use 3–30 English letters, numbers or underscores.' : '3–30 अंग्रेज़ी अक्षर, अंक या अंडरस्कोर रखें।')
    }
    const chosen = create ? fields.password : fields.newPassword
    if (chosen != null && !validPassword(chosen)) {
      return setError(en ? `Choose a password with at least ${minPasswordLength} characters.` : `पासवर्ड में कम से कम ${minPasswordLength} अक्षर रखें।`)
    }
    setError('')
    try {
      await account(page, fields)
      open('home')
      if (page === 'password') setChanged(true)
    } catch (err) {
      if (['400','403'].includes(err.message)) setError(en ? 'Check your username and password.' : 'यूज़रनेम और पासवर्ड फिर जाँचें।')
      else if (err.message === '401') open('home')
      else if (err.message === '429') setError(en ? 'Please wait five minutes before trying again.' : 'पाँच मिनट बाद फिर कोशिश करें।')
      else if (err.message === '409') setError(en ? 'That username is taken. Try another or sign in.' : 'यह यूज़रनेम पहले से है। दूसरा चुनें या साइन इन करें।')
      else setError(en ? 'Couldn’t connect. Your notebooks are still here.' : 'कनेक्शन नहीं मिला। आपकी कॉपियाँ यहीं हैं।')
    }
  }

  return <form key={page} className="family-panel" onSubmit={submit}>
    {page === 'home' && id && <>
      <div className="family-account"><strong>{family.username}</strong><small role="status">{summary(family, en)}</small></div>
      {changed && <p role="status">{en ? 'Password changed. Other devices are signed out.' : 'पासवर्ड बदल गया। बाकी डिवाइस साइन आउट हो गए।'}</p>}
      {status === 'conflict' ? <>
        <p>{en ? 'Choose which version of all three notebooks to keep. The other version will be replaced.' :
          'तीनों कॉपियों का कौन सा वर्ज़न रखें? दूसरा हट जाएगा।'}</p>
        <button className="button" type="button" onClick={() => family.resolve(false)}>{en ? 'Use cloud notebooks' : 'क्लाउड वाली कॉपियाँ रखें'}</button>
        <button className="button" type="button" disabled={!online} onClick={() => family.resolve(true)}>{en ? 'Keep this device’s notebooks' : 'इस डिवाइस की कॉपियाँ रखें'}</button>
      </> : status === 'expired' ?
        <button className="button primary" type="button" disabled={!online} onClick={() => open('join')}>{en ? 'Sign in again' : 'फिर से साइन इन करें'}</button>
        : <button type="button" className="button primary" disabled={busy || !online} onClick={family.refresh}>
          <RefreshCw size={16} />{en ? 'Sync now' : 'अभी सिंक करें'}</button>}
      {status !== 'expired' && <button type="button" className="button" disabled={busy || !online} onClick={() => open('password')}>{labels.password}</button>}
      <button type="button" className="button" disabled={busy || !online} onClick={() => open('leave')}>{en ? 'Sign out' : 'साइन आउट करें'}</button>
      {status !== 'expired' && <button type="button" className="danger" disabled={busy || !online} onClick={() => open('delete')}>
        {en ? 'Delete family account' : 'परिवार का खाता मिटाएँ'}</button>}
    </>}
    {page === 'leave' && <><p>{en ? 'This removes the family copy on this device. Your guest notebooks will be here when you sign out.' :
      'इस डिवाइस से परिवार की कॉपियाँ हट जाएँगी। फिर आपको गेस्ट कॉपियाँ दिखेंगी।'}</p>
      {(dirty || status === 'conflict') && <p className="error">{en ? 'Unsynced changes will be lost.' : 'जो बदलाव सिंक नहीं हुए हैं, वे मिट जाएँगे।'}</p>}
    </>}
    {page !== 'home' && page !== 'leave' && <>
      {page === 'delete' && <p>{en ? 'Confirm your password to delete all three cloud notebooks and revoke every session. Local guest copies stay on their devices.' :
        'क्लाउड से तीनों कॉपियाँ हमेशा के लिए मिटाने और सभी डिवाइस से साइन आउट करने के लिए पासवर्ड डालें। गेस्ट कॉपियाँ अलग रहेंगी।'}</p>}
      {page === 'password' && <p>{en ? 'Changing your password signs out your other devices.' : 'पासवर्ड बदलने से बाकी डिवाइस साइन आउट हो जाएँगे।'}</p>}
      {!id && <p>{create ? (en ? 'For parents. Save all three notebooks, maths steps, mistakes and settings. Recordings, conversations and photos stay out of the account.' :
        'माता-पिता के लिए। तीनों कॉपियों के हिसाब, गलतियाँ और सेटिंग्स सेव होंगी। आवाज़, बातचीत और फ़ोटो सिंक नहीं होंगी।') :
        (en ? 'Parents can sign in to continue on another phone. Guest notebooks stay separate on this device.' :
          'माता-पिता साइन इन करके दूसरे फ़ोन पर भी अभ्यास जारी रख सकते हैं। गेस्ट कॉपियाँ इस डिवाइस पर अलग रहेंगी।')}</p>}
      <label>{en ? 'Parent username' : 'माता-पिता का यूज़रनेम'}
        <input name="username" required maxLength={30} readOnly={!!id} defaultValue={family.username || ''} autoComplete="username" autoCapitalize="none" spellCheck={false}/>
        {create && <small>{en ? 'Choose a nickname with 3–30 letters (a–z), numbers or _.' : 'कोई छोटा नाम चुनें। 3–30 अक्षर रखें (a–z, 0–9 या _ )।'}</small>}
      </label>
      <Password name="password" label={en ? 'Password' : 'पासवर्ड'} en={en} creating={create} />
      {page === 'password' && <Password name="newPassword" label={en ? 'New password' : 'नया पासवर्ड'} en={en} creating />}
      {create && <p className="muted">{en ? 'Save your password. There’s no email or phone reset.' : 'पासवर्ड सँभालकर रखें। ईमेल या फ़ोन से रीसेट नहीं कर सकते।'}</p>}
    </>}
    {error && <p role="alert" className="error">{error}</p>}
    {(!online || !id && configured === false) && <p className="error">{en ? 'Sync is unavailable. You can still practise on this device.' :
      'अभी सिंक नहीं हो सकता। इस डिवाइस पर अभ्यास जारी रखें।'}</p>}
    {page !== 'home' && <button type="submit" className={page === 'delete' ? 'button danger' : 'button primary'}
      disabled={busy || !online || !id && !configured}>{status === 'busy' ? '…' : labels[page]}</button>}
    {!id && <button className="listen-link" type="button" disabled={busy} onClick={() => open(create ? 'join' : 'create')}>
      {create ? labels.join : labels.create}</button>}
    {id && page !== 'home' && <button type="button" className="text-button" disabled={busy} onClick={() => open('home')}>{en ? 'Back' : 'वापस'}</button>}
    {page === 'home' && <button type="button" className="text-button" disabled={busy} onClick={back}>{en ? 'My notebook' : 'मेरी कॉपी'}</button>}
  </form>
}
