import { useEffect, useRef, useState } from 'react'
import type { PlayerView } from '../engine/view.ts'
import type { Speed, TableUpdate } from '../table/controller.ts'
import type { TableCommand } from './table.worker.ts'

export interface TableState {
  view: PlayerView
  handNumber: number
  sessionNet: number
}

/** La sessione al tavolo. Sta fuori dalla pagina Tavolo, così resta aperta mentre guardi una lezione. */
export function useTable() {
  const worker = useRef<Worker | null>(null)
  const [state, setState] = useState<TableState | null>(null)
  const [unsaved, setUnsaved] = useState(0)
  const [error, setError] = useState<string | null>(null)
  /** Vero dopo una mia mossa, finché il tavolo non risponde: evita i doppi clic. */
  const [waiting, setWaiting] = useState(false)

  const leave = () => {
    worker.current?.terminate()
    worker.current = null
    setState(null)
    setWaiting(false)
    setUnsaved(0)
    setError(null)
  }
  useEffect(() => leave, [])

  const send = (command: TableCommand) => worker.current?.postMessage(command)
  const request = (command: TableCommand) => {
    setWaiting(true)
    setError(null)
    send(command)
  }

  function sit(seats: number, speed: Speed) {
    leave()
    worker.current = new Worker(new URL('./table.worker.ts', import.meta.url), { type: 'module' })
    worker.current.onmessage = ({ data }: MessageEvent<TableUpdate>) => {
      if (data.type === 'unsaved') return setUnsaved(data.count)
      setWaiting(false)
      if (data.type === 'error') setError(data.message)
      else setState(data)
    }
    worker.current.onerror = () => setError('Il tavolo si è fermato per un errore. Alzati e siediti di nuovo.')
    request({ type: 'start', seats, speed })
  }

  return { state, unsaved, error, waiting, sit, leave, send, request }
}

export type Table = ReturnType<typeof useTable>
