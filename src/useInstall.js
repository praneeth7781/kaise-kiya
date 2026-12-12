import { useEffect, useState } from 'react'

export function useInstall(showHelp) {
  const [prompt, setPrompt] = useState(null)
  const [installed, setInstalled] = useState(() =>
    navigator.standalone || window.matchMedia('(display-mode: standalone)').matches)

  useEffect(() => {
    if (installed) return
    const available = event => {
      event.preventDefault()
      setPrompt(event)
    }
    const complete = () => {
      setInstalled(true)
      setPrompt(null)
    }
    window.addEventListener('beforeinstallprompt', available)
    window.addEventListener('appinstalled', complete)
    return () => {
      window.removeEventListener('beforeinstallprompt', available)
      window.removeEventListener('appinstalled', complete)
    }
  }, [installed])

  if (installed) return null
  if (prompt) return async () => {
    setPrompt(null)
    try {
      await prompt.prompt()
    } catch {
      showHelp('browserInstall')
    }
  }
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  return ios ? () => showHelp('iosInstall') : null
}
