import { useEffect, useRef, useState } from 'react'
import type { Update } from '../server/progress.ts'
import type { ProgressReply } from '../server/replies.ts'

/** Progressi salvati dal server. Se un salvataggio fallisce resta in coda finché non riesce. */
export function useProgress() {
  const [reply, setReply] = useState<ProgressReply | null>(null)
  const [offline, setOffline] = useState(false)
  const queue = useRef<Update[]>([])
  const running = useRef(false)

  async function call(update?: Update): Promise<ProgressReply> {
    const response = await fetch('/api/progress', update && {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(update),
    })
    if (!response.ok) throw new Error(`Risposta ${response.status}`)
    return response.json()
  }

  async function flush() {
    if (running.current) return
    running.current = true
    try {
      if (queue.current.length === 0) setReply(await call())
      while (queue.current.length) {
        const latest = await call(queue.current[0])
        queue.current.shift()
        setReply(latest)
      }
      setOffline(false)
    } catch {
      setOffline(true)
    } finally {
      running.current = false
    }
  }
  useEffect(() => { void flush() }, [])

  const save = (update: Update) => {
    queue.current.push(update)
    void flush()
  }
  return { reply, offline, save, retry: () => void flush() }
}
