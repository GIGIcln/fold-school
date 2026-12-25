import { useEffect, useState } from 'react'
import { resultLines } from '../cli/testo.ts'
import { allExercises, LESSONS } from '../course/index.ts'
import { NEW_LESSON, QUIZ_SIZE, type Progress, type Update } from '../data/progress.ts'
import type { HandsReply, PlayedHand } from '../data/replies.ts'
import { archive, exportData, reason } from './archive.ts'
import { HandVerdicts } from './CoachPanel.tsx'
import { CardFace } from './Cards.tsx'
import { ExerciseView } from './ExerciseView.tsx'
import { Felt } from './Felt.tsx'
import { HandLog, signed } from './PlayPage.tsx'
import { StepTitle } from './StepTitle.tsx'

const date = (iso: string) => new Date(iso).toLocaleString('it-IT', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })

export function CoursePage({ progress, go }: { progress: Progress; go: (hash: string) => void }) {
  const isNew = LESSONS.every(({ id }) => !progress.lessons[id])
  const current = LESSONS.find(({ id }) => !progress.lessons[id]?.passedAt)
  return (
    <div className="column">
      <h1>Corso</h1>
      <p>{isNew
        ? 'Si parte da zero: non serve sapere niente. Ogni passo è una spiegazione breve con un esercizio.'
        : current ? 'Riprendi da dove eri rimasto, oppure apri la lezione che vuoi.' : 'Hai superato tutte le lezioni disponibili. Ora la cosa migliore è giocare qualche mano.'}</p>
      <ol className="lessons">
        {LESSONS.map((lesson) => {
          const { step, best, passedAt } = progress.lessons[lesson.id] ?? NEW_LESSON
          const status = passedAt ? `Superata con ${best} su ${QUIZ_SIZE}`
            : best !== null ? `Verifica da ripetere: ${best} su ${QUIZ_SIZE}`
            : !progress.lessons[lesson.id] ? `${lesson.steps.length} passi e una verifica`
            : step === lesson.steps.length ? 'Manca la verifica' : `Sei al passo ${step + 1} di ${lesson.steps.length}`
          return (
            <li key={lesson.id} className="placard">
              <h2>{lesson.title}</h2>
              <p>{lesson.summary}</p>
              <p className="status">{status}</p>
              <button type="button" className={lesson === current ? 'primary' : undefined} onClick={() => go(`corso/${lesson.id}`)}>
                {passedAt ? 'Rivedi' : progress.lessons[lesson.id] ? 'Riprendi' : 'Comincia'}
              </button>
            </li>
          )
        })}
      </ol>
      <p>Le lezioni su gioco dopo il flop, avversari, casinò dal vivo, gestione dei soldi e tornei arriveranno con le prossime versioni.</p>
    </div>
  )
}

export function TrainingPage({ due, waiting, save }: { due: string[]; waiting: number; save: (update: Update) => void }) {
  // La serie si fissa all'inizio: ogni risposta giusta toglie l'esercizio da `due`.
  const [series, setSeries] = useState<string[] | null>(null)
  const [index, setIndex] = useState(0)
  const exercise = series && allExercises.find(({ id }) => id === series[index])

  if (exercise) {
    return (
      <div className="column">
        <h1>Allenamento</h1>
        <StepTitle key={index}>Esercizio {index + 1} di {series.length}</StepTitle>
        <ExerciseView key={exercise.id} exercise={exercise} onAnswer={(correct) => save({ type: 'answer', exercise: exercise.id, correct })}
          next={{ label: index === series.length - 1 ? 'Fine' : 'Avanti', go: () => setIndex(index + 1) }} />
      </div>
    )
  }
  return (
    <div className="column">
      <h1>Allenamento</h1>
      <p>Qui tornano gli esercizi che hai sbagliato. Ognuno esce dal ripasso dopo due risposte giuste in giorni diversi.</p>
      {due.length > 0
        ? <button type="button" className="primary" onClick={() => { setSeries(due); setIndex(0) }}>{due.length === 1 ? 'Ripassa 1 esercizio' : `Ripassa ${due.length} esercizi`}</button>
        : <p>{waiting > 0 ? 'Per oggi hai finito.' : 'Non hai esercizi da ripassare.'}</p>}
      {waiting > 0 && <p>{waiting === 1 ? 'Un esercizio torna' : `${waiting} esercizi tornano`} un altro giorno.</p>}
    </div>
  )
}

export function ReviewPage({ go }: { go: (hash: string) => void }) {
  const [reply, setReply] = useState<HandsReply | null>(null)
  const [failed, setFailed] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const load = () => {
    setFailed(false)
    archive().then(({ hands }) => setReply(hands())).catch(() => setFailed(true))
  }
  useEffect(load, [])

  return (
    <div className="column wide">
      <h1>Revisione</h1>
      {failed && <p className="notice" role="alert">Non riesco a leggere le mani giocate. <button type="button" onClick={load}>Riprova</button></p>}
      {reply?.total === 0 && <><p>Non hai ancora finito nessuna mano.</p><button type="button" className="primary" onClick={() => go('tavolo')}>Vai al tavolo</button></>}
      {reply && reply.total > 0 && (
        <>
          <p>{reply.total === 1 ? 'Una mano giocata.' : `${reply.total} mani giocate.`}{reply.total > reply.hands.length && ` Qui vedi le ultime ${reply.hands.length}.`} Clicca una mano per rivederla. Le carte che gli altri non hanno mostrato restano coperte.</p>
          <ul className="hands">
            {reply.hands.map((hand) => <HandRow key={hand.id} hand={hand} open={open === hand.id} toggle={() => setOpen(open === hand.id ? null : hand.id)} />)}
          </ul>
        </>
      )}
    </div>
  )
}

function HandRow({ hand: { at, net, view, verdicts }, open, toggle }: { hand: PlayedHand; open: boolean; toggle: () => void }) {
  return (
    <li>
      <button type="button" className="hand-row" aria-expanded={open} onClick={toggle}>
        <span className="hand small">{view.seats[view.seat].hole!.map((card) => <CardFace key={card} card={card} />)}</span>
        <span className="hand small">{view.board.length ? view.board.map((card) => <CardFace key={card} card={card} />) : 'Finita prima del flop'}</span>
        <span>{view.seats.length} posti<br /><small>{date(at)}</small></span>
        <b>{signed(net)}</b>
      </button>
      {open && (
        <div className="replay">
          <Felt view={view} positions />
          <div>
            <HandLog view={view} />
            {resultLines(view).map((line) => <p key={line}>{line}.</p>)}
            <HandVerdicts verdicts={verdicts} view={view} />
          </div>
        </div>
      )}
    </li>
  )
}

export function ProgressPage({ progress, dataDir }: { progress: Progress; dataDir: string }) {
  const review = Object.keys(progress.review).length
  const [exported, setExported] = useState<string | null>(null)
  return (
    <div className="column">
      <h1>Progressi</h1>
      <ul>
        {LESSONS.map(({ id, title }) => {
          const { best, passedAt } = progress.lessons[id] ?? NEW_LESSON
          return <li key={id}><b>{title}</b>: {passedAt ? `superata il ${date(passedAt)}, miglior risultato ${best} su ${QUIZ_SIZE}` : best !== null ? `non ancora superata, miglior risultato ${best} su ${QUIZ_SIZE}` : 'verifica da fare'}</li>
        })}
        <li><b>Esercizi da ripassare</b>: {review}</li>
      </ul>
      <h2>I tuoi dati</h2>
      <p>Progressi e mani restano su questo Mac, nella cartella <code>{dataDir}</code>.</p>
      <button type="button" onClick={() => {
        setExported(null)
        exportData().then((done) => setExported(done ? 'Esportazione riuscita.' : null), (error) => setExported(reason(error)))
      }}>Esporta in un file</button>
      {exported && <p role="status">{exported}</p>}
    </div>
  )
}
