import { useEffect, useRef, useState } from 'react'
import { cloudBooks, restoreBooks } from './familyData.js'
import { learnerCount, loadBooks, saveBooks } from './workbook.js'

const cache = 'kaise-kiya.family.v1'

function initial() {
  try {
    const saved = JSON.parse(localStorage.getItem(cache))
    if (saved?.id && saved.data?.books?.length === learnerCount) return { ...saved, data: loadBooks(saved.data) }
  } catch {}
  return { data: loadBooks() }
}

async function api(action, payload) {
  const res = await fetch('/api/family', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ...payload }), signal: AbortSignal.timeout(15000)
  })
  const result = await res.json()
  if (!res.ok && !(action === 'save' && res.status === 409)) throw new Error(String(res.status))
  return result
}

function same(a, b) {
  try { return JSON.stringify(cloudBooks(a)) === JSON.stringify(cloudBooks(b)) }
  catch { return false }
}

export function useFamily() {
  const [state, update] = useState(initial)
  const { data, id, username, revision, dirty } = state
  const latest = useRef(state)
  latest.current = state
  const [status, setStatus] = useState(id ? 'check' : 'idle')
  const [storageError, setStorageError] = useState(false)
  const [conflict, setConflict] = useState(null)
  const [epoch, reset] = useState(0)
  const [online, setOnline] = useState(navigator.onLine)
  const running = useRef(false)

  function replace(next) {
    update(next)
    reset(n => n + 1)
    setConflict(null)
    setStatus('idle')
  }

  function setData(change) {
    update(prev => {
      const next = typeof change === 'function' ? change(prev.data) : change
      return { ...prev, data: next, dirty: !!prev.id && (prev.dirty || !same(prev.data, next)) }
    })
  }

  useEffect(() => {
    if (!state.id) return setStorageError(!saveBooks(state.data))
    try {
      localStorage.setItem(cache, JSON.stringify(state))
      setStorageError(false)
    } catch { setStorageError(true) }
  }, [state])

  useEffect(() => {
    function network() {
      setOnline(navigator.onLine)
      if (navigator.onLine && id) setStatus(s => ['failed','idle'].includes(s) ? 'check' : s)
    }
    function changed(e) {
      if (e.key === cache && (!e.newValue || JSON.parse(e.newValue).id !== id)) {
        window.location.reload()
      }
    }
    window.addEventListener('online', network)
    window.addEventListener('offline', network)
    window.addEventListener('storage', changed)
    return () => {
      window.removeEventListener('online', network)
      window.removeEventListener('offline', network)
      window.removeEventListener('storage', changed)
    }
  }, [id])

  function reconcile(remote, local) {
    if (remote.revision === local.revision || same(local.data, remote.data)) {
      update(current => ({ ...current, revision: remote.revision, dirty: current.data !== local.data }))
      setStatus('idle')
    } else if (!local.dirty && latest.current === local && !local.data.books.some(book => book.saved?.session.history.length)) {
      loadRemote(remote)
    } else {
      setConflict(remote)
      setStatus('conflict')
    }
  }

  useEffect(() => {
    if (!id || !online || running.current || !(status === 'check' || (status === 'idle' && dirty))) return
    const timer = setTimeout(async () => {
      running.current = true
      setStatus('syncing')
      try {
        const result = dirty ? await api('save', { id, revision, data: cloudBooks(data) }) : await api('read', { id })
        if (result.data) reconcile(result, state)
        else {
          update(current => ({ ...current, revision: result.revision, dirty: current.data !== data }))
          setStatus('idle')
        }
      } catch (error) {
        setStatus(error.message === '401' ? 'expired' : 'failed')
      } finally { running.current = false }
    }, dirty ? 350 : 0)
    return () => clearTimeout(timer)
  }, [state, status, online])

  useEffect(() => {
    if (status !== 'failed' || !online) return
    const timer = setTimeout(() => setStatus('check'), 30000)
    return () => clearTimeout(timer)
  }, [status, online])

  async function account(action, credentials) {
    if (running.current) return
    running.current = true
    setStatus('busy')
    try {
      const result = action === 'leave' && status === 'expired' ? {} :
        await api(action, { id, ...credentials, data: action === 'create' ? cloudBooks(data) : undefined })
      if (action === 'create') {
        replace({ id: result.id, username: result.username, revision: result.revision, data })
      } else if (action === 'join') {
        if (id && result.revision === revision) setStatus('idle')
        else if (id) reconcile(result, state)
        else loadRemote(result)
      } else if (action === 'password') {
        setStatus(status)
      } else {
        localStorage.removeItem(cache)
        replace({ data: loadBooks() })
      }
    } catch (error) {
      if (error.message === '401' && action === 'leave') {
        localStorage.removeItem(cache)
        return replace({ data: loadBooks() })
      }
      setStatus(error.message === '401' ? 'expired' : status)
      throw error
    } finally { running.current = false }
  }

  function loadRemote(remote) {
    replace({ id: remote.id, username: remote.username, revision: remote.revision, data: restoreBooks(remote.data) })
  }

  function resolve(local) {
    if (!local) return loadRemote(conflict)
    update(prev => ({ ...prev, revision: conflict.revision, dirty: true }))
    setConflict(null)
    setStatus('idle')
  }

  return { data, setData, epoch, storageError, online, id, username, dirty, status, account, resolve,
    refresh: () => setStatus('check') }
}
