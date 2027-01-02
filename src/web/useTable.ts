import { useEffect, useRef, useState } from 'react'
import type { CoachMode, Review, Speed, TableUpdate } from '../table/controller.ts'
import { newTournament } from '../table/tournament.ts'
import { archive, reason } from './archive.ts'
import type { TableCommand, TableReply } from './table.worker.ts'

export type TableState = Extract<TableUpdate, { type: 'view' }>
type Left = Extract<TableUpdate, { type: 'left' }>
/** Gli avversari dell'ultima sessione, scoperti quando mi alzo. */
export type Opponents = Left['players']

/** La sessione al tavolo. Sta fuori dalla pagina Tavolo, così resta aperta mentre guardi una lezione. `saved`: il torneo su disco è cambiato. */
export function useTable(saved: () => void = () => {}) {
  const worker = useRef<Worker | null>(null)
  const [state, setState] = useState<TableState | null>(null)
  const [unsaved, setUnsaved] = useState(0)
  const [refused, setRefused] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [opponents, setOpponents] = useState<Opponents | null>(null)
  /** Il torneo appena finito. */
  const [finished, setFinished] = useState<Left['finished']>(null)
  /** Che cosa si sceglie prima di sedersi. */
  const [game, setGame] = useState<'cash' | 'torneo'>('cash')
  /** Il riepilogo della modalità silenziosa. */
  const [review, setReview] = useState<Review | null>(null)
  /** Vero dopo una mia mossa, finché il tavolo non risponde: evita i doppi clic. */
  const [waiting, setWaiting] = useState(false)

  /** Sto chiudendo la sessione: 'bloccato' se restano mani finite che non riesco a salvare. */
  const [leaving, setLeaving] = useState<'no' | 'attesa' | 'bloccato'>('no')

  /** Se intanto continuo a giocare, la chiusura che arriva in ritardo non vale più. */
  const closing = useRef(false)
  const stopLeaving = () => {
    closing.current = false
    setLeaving('no')
  }

  const drop = () => {
    worker.current?.terminate()
    worker.current = null
    setState(null)
    setWaiting(false)
    setUnsaved(0)
    setRefused(false)
    setError(null)
    stopLeaving()
  }
  useEffect(() => drop, [])

  const send = (command: TableCommand) => worker.current?.postMessage(command)
  const request = (command: TableCommand, to = worker.current) => {
    setWaiting(true)
    setError(null)
    stopLeaving()
    to?.postMessage(command)
  }

  /** Finisce la mano, se non dipende più da me, e dice quante mani non sono salvate. Il tavolo resta aperto. */
  const settling = useRef<((unsaved: number) => void) | null>(null)
  const settle = () => new Promise<number>((done) => {
    if (!worker.current) return done(0)
    const before = settling.current // due uscite di fila: una risposta sola vale per tutte
    settling.current = (unsaved) => { before?.(unsaved); done(unsaved) }
    send({ type: 'close' })
  })

  const leave = () => {
    if (!worker.current) return drop()
    closing.current = true
    setLeaving('attesa')
    send({ type: 'close' })
  }

  /** Mi alzo anche se restano mani non salvate. */
  const leaveNow = () => (worker.current ? send({ type: 'leave' }) : drop())

  const sit = (seats: number, speed: Speed, showProfiles: boolean, coach: CoachMode) =>
    request({ type: 'start', seats, speed, showProfiles, coach }, open())

  /** Riprende il torneo in sospeso, o ne comincia uno. Lo stato passa dall'archivio al tavolo senza fermarsi qui: svelerebbe i profili. */
  async function enter(speed: Speed, showProfiles: boolean, coach: CoachMode) {
    if (worker.current) return // un doppio clic non ne apre due
    const mine = open()
    setWaiting(true)
    try {
      const { suspended, update } = await archive()
      let tournament = suspended()
      if (!tournament) {
        tournament = newTournament(crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID(), showProfiles)
        await update({ type: 'tournament', saved: tournament })
        saved()
      }
      if (worker.current === mine) request({ type: 'tournament', tournament, speed, coach })
    } catch (error) {
      if (worker.current !== mine) return
      drop()
      setError(reason(error))
    }
  }

  /** Un tavolo nuovo, ancora da far partire. */
  function open(): Worker {
    drop()
    setOpponents(null)
    setFinished(null)
    setReview(null)
    const mine = new Worker(new URL('./table.worker.ts', import.meta.url), { type: 'module' })
    worker.current = mine
    mine.onmessage = ({ data }: MessageEvent<TableReply>) => {
      if (data.type === 'save') {
        const { record, tournament } = data
        const answer = (accepted: boolean | null) => mine.postMessage({ type: 'saved', id: record.id, accepted } satisfies TableCommand)
        // Prima la mano, poi lo stato: se ci si ferma in mezzo la mano si rigioca, e nei conti vale una volta sola.
        archive().then(async ({ addHand, update }) => {
          const accepted = await addHand(record)
          if (tournament !== undefined) {
            await update({ type: 'tournament', saved: tournament })
            saved()
          }
          return accepted
        }).then(answer, () => answer(null))
        return
      }
      if (data.type === 'closed') {
        settling.current?.(data.unsaved)
        settling.current = null
        if (!closing.current) return
        return data.unsaved ? setLeaving('bloccato') : leaveNow()
      }
      if (data.type === 'left') {
        setOpponents(data.players)
        setFinished(data.finished)
        setReview(data.review)
        return drop()
      }
      if (data.type === 'refused') return setRefused(true)
      if (data.type === 'unsaved') return setUnsaved(data.count)
      setWaiting(false)
      if (data.type === 'error') setError(data.message)
      else setState(data)
    }
    mine.onerror = () => {
      mine.terminate()
      worker.current = null
      stopLeaving()
      setError('Il tavolo si è fermato per un errore. Alzati e siediti di nuovo.')
    }
    return mine
  }

  return { state, game, setGame, finished, opponents, review, unsaved, refused, error, waiting, leaving, sit, enter, leave, leaveNow, settle, send, request }
}

export type Table = ReturnType<typeof useTable>
