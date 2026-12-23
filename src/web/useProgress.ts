import { useEffect, useRef, useState } from 'react'
import { Invalid } from '../data/archive.ts'
import type { Update } from '../data/progress.ts'
import type { ProgressReply } from '../data/replies.ts'
import { archive, reason } from './archive.ts'

/** Progressi salvati su disco. Se la scrittura fallisce il salvataggio resta in coda; se il dato non è valido, si scarta. */
export function useProgress() {
  const [reply, setReply] = useState<ProgressReply | null>(null)
  /** Perché non sto salvando, da mostrare all'utente. */
  const [problem, setProblem] = useState<string | null>(null)
  const [refused, setRefused] = useState(false)
  const queue = useRef<Update[]>([])
  const running = useRef<Promise<void> | null>(null)

  const flush = () => (running.current ??= run())
  async function run() {
    try {
      const { progress, update } = await archive()
      if (queue.current.length === 0) setReply(progress())
      while (queue.current.length) {
        try {
          setReply(await update(queue.current[0]))
        } catch (error) {
          if (!(error instanceof Invalid)) throw error
          setRefused(true)
        }
        queue.current.shift()
      }
      setProblem(null)
    } catch (error) {
      setProblem(reason(error))
    } finally {
      running.current = null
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
  /** Finisce i salvataggi in corso e dice quante risposte restano in coda. */
  const settle = async () => {
    await flush()
    return queue.current.length
  }
  return { reply, problem, refused, save, refresh, settle }
}
