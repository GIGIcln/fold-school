import { useEffect, useState } from 'react'
import { num } from '../course/numbers.ts'
import { LESSONS } from '../course/index.ts'
import { NEW_LESSON, QUIZ_SIZE, type Progress } from '../data/progress.ts'
import { ENOUGH_DECISIONS, TOPIC_INFO, WEAK_PERCENT, weakPoints, type Stats, type TopicStats } from '../stats/stats.ts'
import { ENOUGH_HANDS, rate } from '../table/observe.ts'
import { archive, exportData, reason } from './archive.ts'
import { signed } from './PlayPage.tsx'
import { Text } from './Text.tsx'
import { date } from './pages.tsx'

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
      <TableStats />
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

function TableStats() {
  const [stats, setStats] = useState<Stats | null>(null)
  const [failed, setFailed] = useState(false)
  const load = () => {
    setFailed(false)
    archive().then((opened) => opened.stats()).then(setStats, () => setFailed(true))
  }
  useEffect(load, [])

  return (
    <>
      <h2>Al tavolo</h2>
      {failed && <p className="notice" role="alert">Non riesco a leggere le mani giocate. <button type="button" onClick={load}>Riprova</button></p>}
      {!stats ? !failed && <p>Conto le mani giocate…</p>
        : stats.seen.hands === 0 ? <><p>Non hai ancora finito nessuna mano.</p><a className="button" href="#tavolo">Vai al tavolo</a></>
        : <><Result stats={stats} /><h2>Le tue decisioni</h2><Decisions topics={stats.topics} /></>}
    </>
  )
}

function Result({ stats: { net, rake, margin, seen: { hands, entered, raised } } }: { stats: Stats }) {
  const few = hands < ENOUGH_HANDS
  const limit = Math.round(margin)
  return (
    <>
      <p>{hands === 1 ? 'Una mano giocata' : `${num(hands)} mani giocate`}. Risultato: <b>{signed(net)} fiches, ±{num(limit)}</b>. <Text>{rake > 0 ? `Senza il [[rake]] dei piatti che hai vinto: ${signed(net + rake)}.` : 'Non hai ancora pagato [[rake]].'}</Text></p>
      <p className="hint"><Text>{`±${num(limit)} è il margine: circa 19 volte su 20 le sole carte spostano il risultato meno di così. È la [[varianza]].`}</Text> {Math.abs(net) <= limit
        ? 'Il tuo risultato ci sta dentro, quindi non dice ancora se giochi bene o male: guarda le decisioni.'
        : 'Il tuo risultato va oltre, e la sola fortuna lo spiega di rado. Vale contro questi bot, non contro giocatori veri.'}</p>
      <p>{few
        ? `Mani in cui sei entrato prima del flop: ${entered} su ${hands}. Mani in cui hai rilanciato: ${raised}. Per una percentuale ne servono almeno ${ENOUGH_HANDS}.`
        : `Prima del flop entri nel ${rate(entered, hands)} delle mani e rilanci nel ${rate(raised, hands)}.`}</p>
    </>
  )
}

/** Il costo degli errori, dove il coach lo sa calcolare. */
const cost = ({ errors, cost: known, uncosted }: TopicStats) =>
  errors === 0 ? '0' : uncosted === errors ? 'non si sa' : `${uncosted ? 'almeno ' : ''}${num(known, 1)}`

function Decisions({ topics }: { topics: TopicStats[] }) {
  if (topics.length === 0) return <p>Il coach non ha ancora giudicato nessuna mossa. Comincia dalla prossima mano.</p>
  const weak = weakPoints(topics)
  const enough = topics.filter(({ decisions }) => decisions >= ENOUGH_DECISIONS)
  return (
    <>
      {weak.length > 0 && (
        <div className="weak">
          <h3>Su cosa lavorare</h3>
          <ul>
            {weak.map(({ topic, errors, decisions }) => {
              const { name, lesson } = TOPIC_INFO[topic]
              return <li key={topic}><b>{name}</b>: {errors} errori su {decisions} decisioni. <a href={`#corso/${lesson}`}>Rivedi “{LESSONS.find(({ id }) => id === lesson)!.title}”</a></li>
            })}
          </ul>
        </div>
      )}
      {enough.length === 0 ? <p>I dati non bastano per dire dove sbagli di più: servono almeno {ENOUGH_DECISIONS} decisioni sullo stesso argomento.</p>
        : weak.length === 0 && <p>Nessun punto debole tra gli argomenti con almeno {ENOUGH_DECISIONS} decisioni.</p>}
      <table className="rates">
        <thead><tr><th scope="col">Argomento</th><th scope="col">Decisioni</th><th scope="col">Errori</th><th scope="col">Costo in fiches</th></tr></thead>
        <tbody>
          {topics.map((row) => (
            <tr key={row.topic}>
              <th scope="row">{TOPIC_INFO[row.topic].name}</th>
              <td>{row.decisions}</td>
              <td>{row.errors}{row.decisions >= ENOUGH_DECISIONS && ` (${num((row.errors / row.decisions) * 100)}%)`}</td>
              <td>{cost(row)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="hint">Un argomento diventa un punto debole con almeno {ENOUGH_DECISIONS} decisioni e il {WEAK_PERCENT}% di errori: sono soglie nostre. Il costo è quanto perdi in media con quegli errori; dove decide una regola pratica non si può calcolare. Le decisioni al limite non sono errori.</p>
    </>
  )
}
