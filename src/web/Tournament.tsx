import { useState } from 'react'
import { PROFILES } from '../bots/profiles.ts'
import { num } from '../course/numbers.ts'
import type { Suspended } from '../data/replies.ts'
import { inBigBlinds } from '../table/facts.ts'
import type { Standing } from '../table/game.ts'
import { ratesText } from '../table/observe.ts'
import { HANDS_PER_LEVEL, handsToNextLevel, levelOf, LEVELS, placeText, PRIZES, prizeOf, SEATS, START, type Place } from '../table/tournament.ts'
import { StepTitle } from './StepTitle.tsx'
import { Text } from './Text.tsx'
import type { Opponents, Table } from './useTable.ts'

const PAID = PRIZES.length
const blinds = (level: number) => `${num(LEVELS[level - 1].smallBlind)}/${num(LEVELS[level - 1].bigBlind)}`

/** Sopra il tavolo: bui, quando salgono, quanti restano e che cosa manca ai premi. */
export function TournamentBar({ hand, standing }: { hand: number; standing: Standing }) {
  const level = levelOf(hand)
  const wait = handsToNextLevel(hand)
  const left = standing.players.filter(({ place }) => place === null || place.from === 1).length
  return (
    <dl className="tournament">
      <div><dt>Livello {level}</dt><dd>{blinds(level)}, ante {num(LEVELS[level - 1].bigBlind)}</dd></div>
      {!standing.place && <div><dt>I bui salgono</dt><dd>{wait === null ? 'Non più: è l’ultimo livello' : `${wait === 1 ? 'Dalla prossima mano' : `Tra ${wait} mani`}, a ${blinds(level + 1)}`}</dd></div>}
      <div><dt>In gioco</dt><dd>{left} su {standing.players.length}</dd></div>
      <div><dt>Premi: {PRIZES.join(', ')} su 100</dt><dd>{prizeNote(left, standing.place)}</dd></div>
    </dl>
  )
}

function prizeNote(left: number, place: Place | null): string {
  if (place) return prizeOf(place) > 0 ? `Hai preso ${points(prizeOf(place))}` : 'Non hai preso un premio'
  if (left > PAID + 1) return `Mancano ${left - PAID} uscite`
  if (left === PAID + 1) return 'Bolla: il prossimo che esce non prende niente'
  return `Sei già a premio: almeno ${PRIZES[left - 1]}`
}
const points = (prize: number) => (prize === 1 ? '1 punto' : `${num(prize, Number.isInteger(prize) ? 0 : 1)} punti`)

/** Il torneo da riprendere, in cima alla pagina prima di sedersi. */
export function SuspendedCard({ tournament: { hand, stack, left }, busy, resume, abandon }: { tournament: Suspended; busy: boolean; resume: () => void; abandon: () => void }) {
  const [asking, setAsking] = useState(false)
  const level = levelOf(hand)
  return (
    <section className="weak">
      <h2>Torneo in sospeso</h2>
      <p>Mano {hand}, livello {level}, bui {blinds(level)}. Restate in {left} su {SEATS}, hai {num(stack)} fiches ({inBigBlinds(stack, LEVELS[level - 1].bigBlind)} big blind).</p>
      {asking ? (
        <>
          <p role="alert">Se lo abbandoni non puoi più riprenderlo e non prendi premi. Le mani già giocate restano in Revisione.</p>
          <div className="choices">
            <button type="button" onClick={abandon}>Abbandona davvero</button>
            <button type="button" className="quiet" onClick={() => setAsking(false)}>Tienilo in sospeso</button>
          </div>
        </>
      ) : (
        <div className="choices">
          <button type="button" className="primary" disabled={busy} onClick={resume}>Riprendi</button>
          <button type="button" className="quiet" disabled={busy} onClick={() => setAsking(true)}>Abbandona</button>
        </div>
      )}
    </section>
  )
}

/** Le regole del torneo, prima di cominciarlo. */
export function TournamentRules() {
  return (
    <>
      <p><Text>{`Si gioca in ${SEATS}, con ${num(START)} fiches finte a testa e senza [[ricompra]]. I bui salgono ogni ${HANDS_PER_LEVEL} mani, e il [[big blind]] paga anche l’[[ante]] per tutti. Il montepremi è 100: al primo vanno ${PRIZES[0]}, al secondo ${PRIZES[1]}, al terzo ${PRIZES[2]}.`}</Text></p>
      <details>
        <summary>I {LEVELS.length} livelli</summary>
        <table className="rates">
          <thead><tr><th scope="col">Livello</th><th scope="col">Dalla mano</th><th scope="col">Bui</th><th scope="col">Ante</th></tr></thead>
          <tbody>{LEVELS.map(({ bigBlind }, i) => (
            <tr key={bigBlind}><th scope="row">{i + 1}</th><td>{i * HANDS_PER_LEVEL + 1}</td><td>{blinds(i + 1)}</td><td>{num(bigBlind)}</td></tr>
          ))}</tbody>
        </table>
      </details>
    </>
  )
}

const ORDINALS = ['primo', 'secondo', 'terzo', 'quarto', 'quinto', 'sesto', 'settimo', 'ottavo', 'nono']
function placeTitle({ from, to }: Place): string {
  if (to > from) return `Posto diviso tra ${ORDINALS[from - 1]} e ${ORDINALS[to - 1]}`
  return from === 1 ? 'Hai vinto il torneo' : `${ORDINALS[from - 1][0].toUpperCase()}${ORDINALS[from - 1].slice(1)} posto`
}

/** Com'è andato il torneo appena finito, e chi erano gli altri: dal migliore, con chi è ancora in gioco in cima. */
export function TournamentEnd({ finished: { place, hands }, opponents }: { finished: NonNullable<Table['finished']>; opponents: Opponents }) {
  const prize = prizeOf(place)
  const order = opponents.toSorted((a, b) => (a.place?.from ?? 0) - (b.place?.from ?? 0))
  return (
    <section className="opponents">
      <StepTitle>{placeTitle(place)}</StepTitle>
      <p>{prize > 0 ? `Prendi ${points(prize)} su 100 del montepremi.` : `Nessun premio: pagano i primi ${PAID}.`} Hai giocato {hands === 1 ? 'una mano' : `${hands} mani`}.</p>
      <h3>Contro chi hai giocato</h3>
      <ul>{order.map(({ id, profile, seen, place: theirs }) => <li key={id}><b>{id}, {theirs ? `${placeText(theirs)} posto` : 'ancora in gioco'}: {PROFILES[profile].name}.</b> {ratesText(seen)}</li>)}</ul>
    </section>
  )
}
