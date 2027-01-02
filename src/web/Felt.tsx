import { CardBack, CardFace } from './Cards.tsx'
import type { Card } from '../engine/cards.ts'
import { bestFive } from '../engine/evaluator.ts'
import { num } from '../course/numbers.ts'
import type { PlayerView } from '../engine/view.ts'
import { inBigBlinds, positionName } from '../table/facts.ts'
import type { Standing } from '../table/game.ts'
import { placeText } from '../table/tournament.ts'

interface FeltProps {
  view: PlayerView
  positions?: boolean
  /** Segna chi deve parlare e l'ultima mossa di ognuno. Spento negli esercizi, dove svelerebbe la risposta. */
  live?: boolean
  /** Nasconde le puntate, anche dagli stack. */
  hideBets?: boolean
  /** Se c'è, i posti si possono cliccare. */
  onSeat?: (seat: number) => void
  chosen?: number | null
  /** Il posto giusto, dopo la risposta. */
  right?: number | null
  disabled?: boolean
  /** Nei tornei: i posti restano fermi anche quando qualcuno esce, e gli stack si leggono anche in big blind. */
  standing?: Standing | null
}

/** Punto sull'ovale, in percentuale: io in basso, gli altri in senso orario. */
function spot(seat: number, count: number, reachX: number, reachY = reachX) {
  const angle = Math.PI / 2 + (seat * 2 * Math.PI) / count
  return { left: `${50 + 50 * reachX * Math.cos(angle)}%`, top: `${48 + 43 * reachY * Math.sin(angle)}%` }
}

/** Ultima mossa del giocatore nella street in corso; il fold resta visibile per tutta la mano. */
function lastMove(view: PlayerView, seat: number): string | null {
  if (view.seats[seat].folded) return 'fold'
  if (view.result) return null
  const streetStart = view.log.findLastIndex((e) => e.type === 'street')
  const event = view.log.slice(streetStart + 1).findLast((e) => e.type === 'action' && e.seat === seat)
  if (event?.type !== 'action') return null
  return event.allIn ? 'all-in' : event.action
}

/** Le cinque carte di chi vince il piatto principale, se le ha mostrate. */
function winningCards(view: PlayerView): Set<Card> {
  const winners = view.result?.shown.length ? view.result.pots[0].winners : []
  return new Set(winners.flatMap(({ seat }) => bestFive([...view.seats[seat].hole!, ...view.board])))
}

export function Felt({ view, positions, live, hideBets, onSeat, chosen, right, disabled, standing }: FeltProps) {
  const inHand = view.seats.length
  const count = standing?.players.length ?? inHand
  /** Il posto al tavolo di chi siede al posto `seat` della mano. */
  const at = (seat: number) => (standing ? standing.players.findIndex(({ id }) => id === view.seats[seat].id) : seat)
  const gone = standing?.players.flatMap(({ id, place }, seat) => (place && !view.seats.some((s) => s.id === id) ? [{ id, place, seat }] : [])) ?? []
  const lit = winningCards(view)
  const face = (card: Card) => <CardFace key={card} card={card} lit={lit.has(card)} dim={lit.size > 0 && !lit.has(card)} />
  const won = new Set(view.result?.pots.flatMap((pot) => pot.winners.map((w) => w.seat)))

  return (
    <div className={`table seats-${count}`}>
      <div className="felt oval" />
      <div className="middle">
        <div className="board" aria-label="Carte comuni">
          {Array.from({ length: 5 }, (_, i) => (i < view.board.length ? face(view.board[i]) : <span key={`slot${i}`} className="card slot" />))}
        </div>
        {!hideBets && <div className="pot">Piatto <b>{num(view.pot)}</b></div>}
      </div>
      {gone.map(({ id, place, seat }) => (
        <div key={id} className="seat out" style={spot(seat, count, 0.9)}><span className="who">{id}</span><span>{placeText(place)} posto</span></div>
      ))}
      {view.seats.map((s, seat) => {
        // A mano finita, chi è appena uscito ha già il suo piazzamento.
        const place = standing?.players[at(seat)].place
        const move = place ? `${placeText(place)} posto` : live ? lastMove(view, seat) : s.folded ? 'fold' : null
        const mine = seat === view.seat
        const classes = ['seat', mine && 'mine', s.folded && 'folded', live && view.toAct === seat && 'acting', won.has(seat) && 'won', chosen === seat && 'chosen', right === seat && 'right']
        const content = (
          <>
            {!s.folded && <span className="hole">{s.hole ? s.hole.map(face) : <><CardBack /><CardBack /></>}</span>}
            <span className="plate">
              <span className="who">{s.id}{positions && <em>{positionName(seat, view.button, inHand, view.deadSmall)}</em>}</span>
              <span className="stack">{num(hideBets ? s.stack + s.committed : s.stack)}</span>
              {standing && s.stack > 0 && <span className="blinds">{inBigBlinds(s.stack, view.bigBlind)} BB</span>}
              {move && <span className="move">{move}</span>}
              {seat === view.button && <span className="dealer" title="Dealer button" role="img" aria-label={`Bottone: ${s.id}`}>D</span>}
            </span>
          </>
        )
        const props = { className: classes.filter(Boolean).join(' '), style: spot(at(seat), count, 0.9) }
        return onSeat
          ? <button key={seat} type="button" {...props} disabled={disabled} aria-pressed={chosen === seat} onClick={() => onSeat(seat)}>{content}</button>
          : <div key={seat} {...props}>{content}</div>
      })}
      {!hideBets && view.seats.map((s, seat) => s.committed > 0 && !view.result && (
        <span key={`bet${seat}`} className={`bet${seat === view.seat ? ' mine' : ''}`} style={spot(at(seat), count, 0.56, seat === view.seat ? 0.44 : 0.5)}>{num(s.committed)}</span>
      ))}
    </div>
  )
}
