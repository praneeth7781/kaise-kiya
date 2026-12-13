import React, { useEffect, useState } from 'react'
import { ChevronRight, Cloud, CloudOff, Eye, EyeOff, RefreshCw } from 'lucide-react'
import { useCopy } from './copy.js'
import { minPasswordLength, maxPasswordLength, validPassword } from './password.js'
import './family.css'

function summary({ id, status, dirty, online }, t) {
  if (!id) return t('माता-पिता साइन इन करें या खाता बनाएँ', 'Parents · Sign in or create an account', 'తల్లిదండ్రులు సైన్ ఇన్ చేయండి లేదా ఖాతా తెరవండి')
  if (status === 'expired') return t('फिर से साइन इन करें', 'Sign in again to sync', 'సింక్ చేయడానికి మళ్లీ సైన్ ఇన్ చేయండి')
  if (status === 'conflict') return t('दूसरे डिवाइस पर बदलाव हुए हैं', 'Changes on another device', 'మరో పరికరంలో మార్పులు జరిగాయి')
  if (!online || status === 'failed') return t('सिंक रुका है · फिर कोशिश करें', 'Sync paused · Try again', 'సింక్ ఆగింది · మళ్లీ ప్రయత్నించండి')
  if (dirty || status !== 'idle') return t('सिंक हो रहा है…', 'Syncing…', 'సింక్ అవుతోంది…')
  return t('तीनों प्रोफ़ाइल सिंक हो गईं', 'All three profiles synced', 'మూడు ప్రొఫైళ్లూ సింక్ అయ్యాయి')
}

export function FamilyLink({ family, open }) {
  const { familyTitle, t } = useCopy()
  const Icon = family.online ? Cloud : CloudOff
  return <button className="family-link" onClick={open}>
    <Icon size={23} /><span>{familyTitle}<small>{summary(family, t)}</small></span>
    <ChevronRight size={18} />
  </button>
}

function Password({ name, label, creating }) {
  const { t } = useCopy()
  const [visible, show] = useState(false)
  return <div>
    <label htmlFor={name}>{label}</label>
    <div className="password-row">
      <input id={name} name={name} required type={visible ? 'text' : 'password'} maxLength={maxPasswordLength}
        autoComplete={creating ? 'new-password' : 'current-password'} spellCheck={false} autoCapitalize="none" />
      <button type="button" aria-pressed={visible} aria-label={t('पासवर्ड दिखाएँ', 'Show password', 'పాస్‌వర్డ్ చూపించండి')} onClick={() => show(!visible)}>
        {visible ? <EyeOff size={19} /> : <Eye size={19} />}
      </button>
    </div>
    {creating && <small>{t(`कम से कम ${minPasswordLength} अक्षर रखें। कुछ अलग-अलग शब्द जोड़ सकते हैं।`,
      `Use ${minPasswordLength} or more characters. Try a few unrelated words.`,
      `కనీసం ${minPasswordLength} అక్షరాలు వాడండి. సంబంధం లేని కొన్ని పదాలు కలిపి చూడండి.`)}</small>}
  </div>
}

export function FamilyPanel({ family, back }) {
  const { t, books, back: backLabel } = useCopy()
  const { id, status, account, online, dirty } = family
  const [page, setPage] = useState(id ? 'home' : 'join')
  const [error, setError] = useState('')
  const [changed, setChanged] = useState(false)
  const [configured, setConfigured] = useState(null)
  const busy = ['busy', 'syncing', 'check'].includes(status)
  const create = page === 'create'
  const labels = {
    create: t('परिवार का खाता बनाएँ', 'Create family account', 'కుటుంబ ఖాతా తెరవండి'),
    join: t('साइन इन करें', 'Sign in', 'సైన్ ఇన్ చేయండి'),
    password: t('पासवर्ड बदलें', 'Change password', 'పాస్‌వర్డ్ మార్చండి'),
    leave: t('इस डिवाइस से साइन आउट करें', 'Sign out on this device', 'ఈ పరికరం నుంచి సైన్ అవుట్ చేయండి'),
    delete: t('हमेशा के लिए मिटाएँ', 'Permanently delete', 'శాశ్వతంగా తొలగించండి')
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
      return setError(t('3–30 अंग्रेज़ी अक्षर, अंक या अंडरस्कोर रखें।',
        'Use 3–30 English letters, numbers or underscores.',
        '3–30 ఇంగ్లీష్ అక్షరాలు, అంకెలు లేదా అండర్‌స్కోర్లు వాడండి.'))
    }
    const chosen = create ? fields.password : fields.newPassword
    if (chosen != null && !validPassword(chosen)) {
      return setError(t(`पासवर्ड में कम से कम ${minPasswordLength} अक्षर रखें।`,
        `Choose a password with at least ${minPasswordLength} characters.`,
        `కనీసం ${minPasswordLength} అక్షరాల పాస్‌వర్డ్ ఎంచుకోండి.`))
    }
    setError('')
    try {
      await account(page, fields)
      open('home')
      if (page === 'password') setChanged(true)
    } catch (err) {
      if (['400','403'].includes(err.message)) setError(t('यूज़रनेम और पासवर्ड फिर जाँचें।', 'Check your username and password.', 'యూజర్‌నేమ్, పాస్‌వర్డ్ సరిచూడండి.'))
      else if (err.message === '401') open('home')
      else if (err.message === '429') setError(t('पाँच मिनट बाद फिर कोशिश करें।', 'Please wait five minutes before trying again.', 'ఐదు నిమిషాలు ఆగి మళ్లీ ప్రయత్నించండి.'))
      else if (err.message === '409') setError(t('यह यूज़रनेम पहले से है। दूसरा चुनें या साइन इन करें।',
        'That username is taken. Try another or sign in.',
        'ఆ యూజర్‌నేమ్ ఇప్పటికే వాడుకలో ఉంది. మరొకటి ఎంచుకోండి లేదా సైన్ ఇన్ చేయండి.'))
      else setError(t('कनेक्शन नहीं मिला। आपकी प्रोफ़ाइल यहीं हैं।', 'Couldn’t connect. Your profiles are still here.', 'కనెక్ట్ కాలేదు. మీ ప్రొఫైళ్లు ఇక్కడే ఉన్నాయి.'))
    }
  }

  return <form key={page} className="family-panel" onSubmit={submit}>
    {page === 'home' && id && <>
      <div className="family-account"><strong>{family.username}</strong><small role="status">{summary(family, t)}</small></div>
      {changed && <p role="status">{t('पासवर्ड बदल गया। बाकी डिवाइस साइन आउट हो गए।',
        'Password changed. Other devices are signed out.',
        'పాస్‌వర్డ్ మారింది. మిగతా పరికరాల్లో సైన్ అవుట్ అయ్యారు.')}</p>}
      {status === 'conflict' ? <>
        <p>{t('तीनों प्रोफ़ाइल का कौन सा वर्ज़न रखें? दूसरा हट जाएगा।',
          'Choose which version of all three profiles to keep. The other version will be replaced.',
          'మూడు ప్రొఫైళ్లకు ఏ కాపీ ఉంచాలో ఎంచుకోండి. మరో కాపీ తొలగిపోతుంది.')}</p>
        <button className="button" type="button" onClick={() => family.resolve(false)}>{t('क्लाउड वाली प्रोफ़ाइल रखें',
          'Use cloud profiles',
          'క్లౌడ్ ప్రొఫైళ్లు వాడండి')}</button>
        <button className="button" type="button" disabled={!online} onClick={() => family.resolve(true)}>{t('इस डिवाइस की प्रोफ़ाइल रखें',
          'Keep this device’s profiles',
          'ఈ పరికరంలోని ప్రొఫైళ్లు ఉంచండి')}</button>
      </> : status === 'expired' ?
        <button className="button primary" type="button" disabled={!online} onClick={() => open('join')}>{t('फिर से साइन इन करें',
          'Sign in again',
          'మళ్లీ సైన్ ఇన్ చేయండి')}</button>
        : <button type="button" className="button primary" disabled={busy || !online} onClick={family.refresh}>
          <RefreshCw size={16} />{t('अभी सिंक करें', 'Sync now', 'ఇప్పుడే సింక్ చేయండి')}</button>}
      {status !== 'expired' && <button type="button" className="button" disabled={busy || !online} onClick={() => open('password')}>{labels.password}</button>}
      <button type="button" className="button" disabled={busy || !online} onClick={() => open('leave')}>{t('साइन आउट करें', 'Sign out', 'సైన్ అవుట్ చేయండి')}</button>
      {status !== 'expired' && <button type="button" className="danger" disabled={busy || !online} onClick={() => open('delete')}>
        {t('परिवार का खाता मिटाएँ', 'Delete family account', 'కుటుంబ ఖాతా తొలగించండి')}</button>}
    </>}
    {page === 'leave' && <><p>{t('इस डिवाइस से परिवार की प्रोफ़ाइल हट जाएँगी। फिर आपको गेस्ट प्रोफ़ाइल दिखेंगी।',
      'This removes the family copy on this device. Your guest profiles will be here when you sign out.',
      'ఈ పరికరంలోని కుటుంబ ప్రొఫైళ్లు తొలగిపోతాయి. సైన్ అవుట్ చేశాక మీ గెస్ట్ ప్రొఫైళ్లు కనిపిస్తాయి.')}</p>
      {(dirty || status === 'conflict') && <p className="error">{t('जो बदलाव सिंक नहीं हुए हैं, वे मिट जाएँगे।',
        'Unsynced changes will be lost.',
        'సింక్ కాని మార్పులు పోతాయి.')}</p>}
    </>}
    {page !== 'home' && page !== 'leave' && <>
      {page === 'delete' && <p>{t('क्लाउड से तीनों प्रोफ़ाइल हमेशा के लिए मिटाने और सभी डिवाइस से साइन आउट करने के लिए पासवर्ड डालें। गेस्ट प्रोफ़ाइल अलग रहेंगी।',
        'Confirm your password to delete all three cloud profiles and revoke every session. Local guest copies stay on their devices.',
        'క్లౌడ్ నుంచి మూడు ప్రొఫైళ్లూ తొలగించి, అన్ని పరికరాల నుంచి సైన్ అవుట్ చేయడానికి పాస్‌వర్డ్ ఇవ్వండి. గెస్ట్ ప్రొఫైళ్లు ఆయా పరికరాల్లో ఉంటాయి.')}</p>}
      {page === 'password' && <p>{t('पासवर्ड बदलने से बाकी डिवाइस साइन आउट हो जाएँगे।',
        'Changing your password signs out your other devices.',
        'పాస్‌వర్డ్ మారిస్తే మిగతా పరికరాల్లో సైన్ అవుట్ అవుతారు.')}</p>}
      {!id && <p>{create ? t('माता-पिता के लिए। बच्चों के नाम, हिसाब, गलतियाँ और सेटिंग्स सिंक होंगी। आवाज़, बातचीत और फ़ोटो सिंक नहीं होंगी।',
        'For parents. Sync children’s names, maths steps, mistakes and settings. Recordings, conversations and photos stay out of the account.',
        'తల్లిదండ్రుల కోసం. పిల్లల పేర్లు, లెక్కలు, పొరపాట్లు, సెట్టింగ్స్ సింక్ అవుతాయి. రికార్డింగులు, సంభాషణలు, ఫొటోలు ఖాతాలో సేవ్ కావు.') :
        t('माता-पिता साइन इन करके दूसरे फ़ोन पर भी अभ्यास जारी रख सकते हैं। गेस्ट प्रोफ़ाइल इस डिवाइस पर अलग रहेंगी।',
          'Parents can sign in to continue on another phone. Guest profiles stay separate on this device.',
          'తల్లిదండ్రులు సైన్ ఇన్ చేస్తే మరో ఫోన్‌లో కూడా సాధన కొనసాగించవచ్చు. గెస్ట్ ప్రొఫైళ్లు ఈ పరికరంలో వేరుగా ఉంటాయి.')}</p>}
      <label>{t('माता-पिता का यूज़रनेम', 'Parent username', 'తల్లి లేదా తండ్రి యూజర్‌నేమ్')}
        <input name="username" required maxLength={30} readOnly={!!id} defaultValue={family.username || ''} autoComplete="username" autoCapitalize="none" spellCheck={false}/>
        {create && <small>{t('कोई छोटा नाम चुनें। 3–30 अक्षर रखें (a–z, 0–9 या _ )।',
          'Choose a nickname with 3–30 letters (a–z), numbers or _.',
          '3–30 అక్షరాలతో ముద్దుపేరు ఎంచుకోండి (a–z, 0–9 లేదా _).')}</small>}
      </label>
      <Password name="password" label={t('पासवर्ड', 'Password', 'పాస్‌వర్డ్')} creating={create} />
      {page === 'password' && <Password name="newPassword" label={t('नया पासवर्ड', 'New password', 'కొత్త పాస్‌వర్డ్')} creating />}
      {create && <p className="muted">{t('पासवर्ड सँभालकर रखें। ईमेल या फ़ोन से रीसेट नहीं कर सकते।',
        'Save your password. There’s no email or phone reset.',
        'పాస్‌వర్డ్ భద్రంగా ఉంచండి. ఈమెయిల్ లేదా ఫోన్ ద్వారా రీసెట్ చేయలేరు.')}</p>}
    </>}
    {error && <p role="alert" className="error">{error}</p>}
    {(!online || !id && configured === false) && <p className="error">{t('अभी सिंक नहीं हो सकता। इस डिवाइस पर अभ्यास जारी रखें।',
      'Sync is unavailable. You can still practise on this device.',
      'సింక్ అందుబాటులో లేదు. ఈ పరికరంలో సాధన కొనసాగించవచ్చు.')}</p>}
    {page !== 'home' && <button type="submit" className={page === 'delete' ? 'button danger' : 'button primary'}
      disabled={busy || !online || !id && !configured}>{status === 'busy' ? '…' : labels[page]}</button>}
    {!id && <button className="listen-link" type="button" disabled={busy} onClick={() => open(create ? 'join' : 'create')}>
      {create ? labels.join : labels.create}</button>}
    {id && page !== 'home' && <button type="button" className="text-button" disabled={busy} onClick={() => open('home')}>{backLabel}</button>}
    {page === 'home' && <button type="button" className="text-button" disabled={busy} onClick={back}>{books}</button>}
  </form>
}
