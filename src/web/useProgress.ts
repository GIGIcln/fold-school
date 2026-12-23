import { useEffect, useRef, useState } from 'react'
import { applyUpdate, dueToday, emptyProgress, type Update } from '../server/progress.ts'
import type { ProgressReply } from '../server/replies.ts'

class Refused extends Error {}

// Prova minima in Tauri: progressi solo in memoria, senza server e senza salvare.
let inMemory = emptyProgress()

/** Progressi salvati dal server. Se il server non risponde il salvataggio resta in coda; se lo rifiuta, si scarta. */
export function useProgress() {
  const [reply, setReply] = useState<ProgressReply | null>(null)
  const [offline, setOffline] = useState(false)
  const [refused, setRefused] = useState(false)
  const queue = useRef<Update[]>([])
  const running = useRef(false)

  async function call(update?: Update): Promise<ProgressReply> {
    if (import.meta.env.MODE === 'prova') {
      if (update) inMemory = applyUpdate(inMemory, update, new Date())
      return { progress: inMemory, due: dueToday(inMemory, new Date()), notices: [], dataDir: '(prova: non salvo)' }
    }
    const response = await fetch('/api/progress', {
      signal: AbortSignal.timeout(5000),
      ...(update && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(update) }),
    })
    // Solo 400: un altro programma sulla stessa porta risponderebbe 404 e la risposta andrebbe persa.
    if (response.status === 400) throw new Refused()
    if (!response.ok) throw new Error(`Risposta ${response.status}`)
    return response.json()
  }

  async function flush() {
    if (running.current) return
    running.current = true
    try {
      if (queue.current.length === 0) setReply(await call())
      while (queue.current.length) {
        try {
          setReply(await call(queue.current[0]))
        } catch (error) {
          if (!(error instanceof Refused)) throw error
          setRefused(true)
        }
        queue.current.shift()
      }
      setOffline(false)
    } catch {
      setOffline(true)
    } finally {
      running.current = false
    }
  }
  const refresh = () => void flush()
  useEffect(() => {
    refresh()
    // Il ripasso cambia da un giorno all'altro, anche a pagina aperta.
    const timer = setInterval(refresh, 60_000)
    window.addEventListener('focus', refresh)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', refresh)
    }
  }, [])

  const save = (update: Update) => {
    queue.current.push(update)
    void flush()
  }
  return { reply, offline, refused, save, refresh }
}
