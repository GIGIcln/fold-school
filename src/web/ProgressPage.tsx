import { useEffect, useState } from 'react'
import { num } from '../course/numbers.ts'
import { LESSONS } from '../course/index.ts'
import { NEW_LESSON, QUIZ_SIZE, type Progress } from '../data/progress.ts'
import { ENOUGH_DECISIONS, ENOUGH_TOURNAMENTS, EVEN_PRIZE, TOPIC_INFO, WEAK_PERCENT, weakPoints, type Stats, type TopicStats, type TournamentStats, type TournamentTopic } from '../stats/stats.ts'
import { ENOUGH_HANDS, rate } from '../table/observe.ts'
import { placeText, prizeOf } from '../table/tournament.ts'
import { archive, exportData, reason } from './archive.ts'
import { signed } from './PlayPage.tsx'
import { Text } from './Text.tsx'
import { date } from './pages.tsx'

export function ProgressPage({ progress, suspended, dataDir }: { progress: Progress; suspended: boolean; dataDir: string }) {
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
      <TableStats suspended={suspended} />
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

function TableStats({ suspended }: { suspended: boolean }) {
  const [stats, setStats] = useState<{ cash: Stats; tournaments: TournamentStats } | null>(null)
  const [failed, setFailed] = useState(false)
  const load = () => {
    setFailed(false)
    archive().then(async (opened) => ({ cash: await opened.stats(), tournaments: await opened.tournaments() })).then(setStats, () => setFailed(true))
  }
  useEffect(load, [])

  if (!stats) {
    return (
      <>
        <h2>Al tavolo</h2>
        {failed ? <p className="notice" role="alert">Non riesco a leggere le mani giocate. <button type="button" onClick={load}>Riprova</button></p> : <p>Conto le mani giocate…</p>}
      </>
    )
  }
  const { cash, tournaments } = stats
  return (
    <>
      <h2>Cash game</h2>
      {cash.seen.hands === 0 ? <><p>Non hai ancora finito nessuna mano di cash game.</p><a className="button" href="#tavolo">Vai al tavolo</a></>
        : <><Result stats={cash} /><Decisions topics={cash.topics} /></>}
      <h2>Tornei</h2>
      <Tournaments stats={tournaments} suspended={suspended} />
    </>
  )
}

const PLACES_SHOWN = 20

function Tournaments({ stats: { places, abandoned, prize, margin, topics }, suspended }: { stats: TournamentStats; suspended: boolean }) {
  const count = places.length
  const won = places.filter(({ to }) => to === 1).length
  const paid = places.filter((place) => prizeOf(place) > 0).length
  const left = [abandoned > 0 && `${abandoned === 1 ? 'Uno abbandonato' : `${abandoned} abbandonati`}: nella media non ${abandoned === 1 ? 'conta' : 'contano'}.`, suspended && 'Uno è in sospeso: lo riprendi dal Tavolo.'].filter(Boolean).join(' ')
  return (
    <>
      {count === 0 ? <p>Non hai ancora finito nessun torneo.</p> : (
        <>
          {count === 1 ? <p>Un torneo finito: {placeText(places[0])} posto.</p>
            : <p>{count} tornei finiti: {won === 1 ? '1 vinto' : `${won} vinti`}, {paid} a premio. {count > PLACES_SHOWN ? `Ultimi ${PLACES_SHOWN} piazzamenti` : 'Piazzamenti'}, dal più recente: {places.slice(-PLACES_SHOWN).reverse().map(placeText).join(', ')}.</p>}
          <p>Premio medio: <b>{num(prize, 1)} punti su 100</b>. Chi gioca alla pari con gli altri ne prende {num(EVEN_PRIZE, 1)}.</p>
          <p className="hint">{count < ENOUGH_TOURNAMENTS
            ? `Non basta${count === 1 ? '' : 'no'} per dire se giochi bene: con ${count === 1 ? 'un torneo' : `${count} tornei`} la sola fortuna sposta la media anche di ${num(margin)} punti. Ne servono almeno ${ENOUGH_TOURNAMENTS}, una soglia nostra. Guarda le decisioni.`
            : `Con ${count} tornei la sola fortuna sposta la media di circa ${num(margin, 1)} punti. Vale contro questi bot, non contro giocatori veri.`}</p>
        </>
      )}
      {left && <p>{left}</p>}
      {count === 0 && !suspended && topics.length === 0 ? <a className="button" href="#tavolo">Vai al tavolo</a> : <Decisions topics={topics} />}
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
const cost = ({ errors, uncosted }: Pick<TopicStats, 'errors' | 'uncosted'>, known: number) =>
  errors === 0 ? '0' : uncosted === errors ? 'non si sa' : known === 0 ? '–' : `${uncosted ? 'almeno ' : ''}${num(known, 1)}`

/** Nei tornei il costo ha due misure, che non si sommano: due colonne. */
function Decisions({ topics }: { topics: TopicStats[] | TournamentTopic[] }) {
  if (topics.length === 0) return <p>Il coach non ha ancora giudicato nessuna mossa. Comincia dalla prossima mano.</p>
  const weak = weakPoints<TopicStats | TournamentTopic>(topics)
  const enough = topics.filter(({ decisions }) => decisions >= ENOUGH_DECISIONS)
  const event = 'points' in topics[0]
  return (
    <>
      <h3>Le tue decisioni</h3>
      {weak.length > 0 && (
        <div className="weak">
          <h4>Su cosa lavorare</h4>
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
        <thead><tr>
          <th scope="col">Argomento</th><th scope="col">Decisioni</th><th scope="col">Errori</th>
          {event ? <><th scope="col">Costo in premi</th><th scope="col">Costo in big blind</th></> : <th scope="col">Costo in fiches</th>}
        </tr></thead>
        <tbody>
          {topics.map((row) => (
            <tr key={row.topic}>
              <th scope="row">{TOPIC_INFO[row.topic].name}</th>
              <td>{row.decisions}</td>
              <td>{row.errors}{row.decisions >= ENOUGH_DECISIONS && ` (${num((row.errors / row.decisions) * 100)}%)`}</td>
              {'points' in row ? <><td>{cost(row, row.points)}</td><td>{cost(row, row.bigBlinds)}</td></> : <td>{cost(row, row.cost)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="hint">{event
        ? `Quando una mossa decide il torneo il coach conta i premi, in punti su 100; altrimenti le fiches, scritte in big blind perché a ogni livello valgono meno. I due costi non si sommano. Contano anche le mani dei tornei in sospeso o abbandonati.`
        : `Un argomento diventa un punto debole con almeno ${ENOUGH_DECISIONS} decisioni e il ${WEAK_PERCENT}% di errori: sono soglie nostre. Il costo è quanto perdi in media con quegli errori; dove decide una regola pratica non si può calcolare. Le decisioni al limite non sono errori.`}</p>
    </>
  )
}
