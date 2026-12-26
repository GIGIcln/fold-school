import { useEffect, useRef, useState } from 'react'
import { showCards } from '../cli/testo.ts'
import { verdictText } from '../coach/text.ts'
import { LESSONS } from '../course/index.ts'
import type { Verdict } from '../coach/judge.ts'
import type { PlayerView } from '../engine/view.ts'
import { TOPIC_INFO } from '../stats/stats.ts'
import { moveFacts } from '../table/facts.ts'
import { SPOTS, type SpotId } from '../training/spots.ts'
import { Reasons } from './CoachPanel.tsx'
import { Felt } from './Felt.tsx'
import { Moves, useKeys } from './Moves.tsx'
import { HandLog } from './PlayPage.tsx'
import { StepTitle } from './StepTitle.tsx'
import { Text } from './Text.tsx'
import type { TrainingCommand, TrainingReply } from './training.worker.ts'

const SERIES = 10
const INFO: Record<SpotId, { title: string; text: string; after?: string }> = {
  'difesa-bb': { title: 'Difesa del big blind', text: 'Sei di [[big blind]] e qualcuno ha rilanciato. Difendi o lasci la mano?' },
  draw: {
    title: 'Draw al flop', text: 'Al [[flop]] hai un [[draw]] e qualcuno ha puntato. Il prezzo vale la prossima carta?',
    after: 'Qui un call è di rado un errore, perché ci sono ancora molte fiches da vincere. Guarda quanti sono al limite: lì il prezzo da solo non bastava, o bastava appena.',
  },
}
const GRADES: Verdict['grade'][] = ['buona', 'al limite', 'errore']
type Comment = Extract<TrainingReply, { type: 'judged' }>

export function SpotList({ start }: { start: (spot: SpotId) => void }) {
  return (
    <ul className="spots">
      {SPOTS.map((spot) => (
        <li key={spot}>
          <h3>{INFO[spot].title}</h3>
          <p><Text>{INFO[spot].text}</Text></p>
          <button type="button" onClick={() => start(spot)}>Gioca {SERIES} mani</button>
        </li>
      ))}
    </ul>
  )
}

const tally = (results: Verdict['grade'][]) => {
  const [good, close, errors] = GRADES.map((grade) => results.filter((result) => result === grade).length)
  return `${good === 1 ? '1 buona' : `${good} buone`}, ${close} al limite, ${errors === 1 ? '1 errore' : `${errors} errori`}`
}

/** Una serie di mani con la stessa decisione: io scelgo, il coach giudica, si passa alla prossima. */
export function SpotSeries({ spot, again, exit }: { spot: SpotId; again: () => void; exit: () => void }) {
  const { title, after } = INFO[spot]
  const worker = useRef<Worker | null>(null)
  const seed = useRef(crypto.randomUUID())
  const [index, setIndex] = useState(0)
  const [view, setView] = useState<PlayerView | null>(null)
  const [results, setResults] = useState<Comment[]>([])
  const [failed, setFailed] = useState(false)
  /** Vero dopo la mia mossa, finché non arriva il giudizio: evita i doppi clic. */
  const [waiting, setWaiting] = useState(false)
  const send = (command: TrainingCommand) => worker.current?.postMessage(command)

  useEffect(() => {
    const mine = new Worker(new URL('./training.worker.ts', import.meta.url), { type: 'module' })
    worker.current = mine
    mine.onmessage = ({ data }: MessageEvent<TrainingReply>) => {
      if (data.type === 'spot') return setView(data.view)
      setWaiting(false)
      setResults((before) => [...before, data])
    }
    mine.onerror = () => setFailed(true)
    return () => mine.terminate()
  }, [])
  useEffect(() => {
    if (index < SERIES) send({ type: 'deal', spot, seed: `${seed.current}/${index}` })
  }, [index])

  const comment = results[index]
  const goOn = () => {
    if (!comment) return
    setView(null)
    setIndex(index + 1)
  }
  useKeys((key) => {
    if (key !== 'n' || !comment) return false
    goOn()
    return true
  })

  if (failed) {
    return (
      <div className="column">
        <h1>{title}</h1>
        <p className="notice" role="alert">L’allenamento si è fermato per un errore. Torna indietro e ricomincia la serie.</p>
        <button type="button" onClick={exit}>Torna all’allenamento</button>
      </div>
    )
  }
  if (index === SERIES) {
    const errors = results.flatMap((result, i) => (result.verdict.grade === 'errore' ? [{ ...result, hand: i + 1 }] : []))
    const lesson = LESSONS.find(({ id }) => id === TOPIC_INFO[spot].lesson)!
    return (
      <div className="column">
        <StepTitle as="h1">{title}: serie finita</StepTitle>
        <p>{SERIES} decisioni: {tally(results.map(({ verdict }) => verdict.grade))}.</p>
        {errors.length > 0 && <ul>{errors.map(({ hand, view: { seat, seats, board }, played, verdict, advice }) => <li key={hand}><b>Mano {hand}: {showCards(seats[seat].hole!)}{board.length > 0 && ` con ${showCards(board)}`}, {played}.</b> {verdictText(verdict, advice.to)} <Text>{advice.why[0]}</Text></li>)}</ul>}
        {after && <p className="hint">{after}</p>}
        <div className="choices">
          <button type="button" className="primary" onClick={again}>Altre {SERIES} mani</button>
          <a className="button" href={`#corso/${lesson.id}`}>Rivedi “{lesson.title}”</a>
          <button type="button" className="quiet" onClick={exit}>Torna all’allenamento</button>
        </div>
      </div>
    )
  }
  return (
    <div className="play">
      <section>
        <header className="bar">
          <StepTitle key={index} as="h1">{title}, mano {index + 1} di {SERIES}</StepTitle>
          <p>{tally(results.map(({ verdict }) => verdict.grade))}</p>
          <button type="button" className="quiet" onClick={exit}>Lascia la serie</button>
        </header>
        {!view ? <p>Cerco una mano…</p> : (
          <>
            <Felt view={view} positions live={!comment} />
            <div className="controls">
              {comment
                ? <button type="button" className="primary" onClick={goOn}>{index === SERIES - 1 ? 'Com’è andata' : 'Prossima mano'} <kbd>N</kbd></button>
                : <Moves key={index} view={view} disabled={waiting} act={(action) => {
                  if (waiting) return
                  setWaiting(true)
                  send({ type: 'answer', action })
                }} />}
            </div>
          </>
        )}
      </section>
      <aside className="panel">
        <section className="coach">
          <h2>Coach</h2>
          {!comment && <p className="hint">Commenta dopo la tua mossa. I profili degli altri non si vedono, e lui non li usa.</p>}
          <div aria-live="polite">
            {comment && view && <><h3>Il tuo {comment.played}</h3><p><b>{verdictText(comment.verdict, comment.advice.to)}</b></p><Reasons advice={comment.advice} view={view} /></>}
          </div>
        </section>
        {view && !comment && <section><h2>Tocca a te</h2><ul>{moveFacts(view).map((fact) => <li key={fact}>{fact}</li>)}</ul></section>}
        {view && <section><h2>Svolgimento</h2><HandLog view={view} /></section>}
      </aside>
    </div>
  )
}
