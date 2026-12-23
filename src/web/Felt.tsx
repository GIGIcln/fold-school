import { CardBack, CardFace } from './Cards.tsx'
import type { Card } from '../engine/cards.ts'
import { bestFive } from '../engine/evaluator.ts'
import type { PlayerView } from '../engine/view.ts'
import { positionName } from '../table/facts.ts'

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
}

/** Punto sull'ovale, in percentuale: io in basso, gli altri in senso orario. */
function spot(seat: number, count: number, reach: number) {
  const angle = Math.PI / 2 + (seat * 2 * Math.PI) / count
  return { left: `${50 + 50 * reach * Math.cos(angle)}%`, top: `${48 + 43 * reach * Math.sin(angle)}%` }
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

export function Felt({ view, positions, live, hideBets, onSeat, chosen, right, disabled }: FeltProps) {
  const count = view.seats.length
  const lit = winningCards(view)
  const face = (card: Card) => <CardFace key={card} card={card} lit={lit.has(card)} dim={lit.size > 0 && !lit.has(card)} />
  const won = new Set(view.result?.pots.flatMap((pot) => pot.winners.map((w) => w.seat)))

  // Accanto al suo giocatore, non a metà col seguente. Le mie carte sono più grandi: lì sta un po' più in là.
  const dealerGap = view.button === view.seat ? count * 0.055 : Math.min(count * 0.055, 0.25)

  return (
    <div className={`table seats-${count}`}>
      <div className="felt oval" />
      <div className="middle">
        <div className="board" aria-label="Carte comuni">
          {Array.from({ length: 5 }, (_, i) => (i < view.board.length ? face(view.board[i]) : <span key={`slot${i}`} className="card slot" />))}
        </div>
        {!hideBets && <div className="pot">Piatto <b>{view.pot}</b></div>}
      </div>
      {view.seats.map((s, seat) => {
        const move = live ? lastMove(view, seat) : s.folded ? 'fold' : null
        const mine = seat === view.seat
        const classes = ['seat', mine && 'mine', s.folded && 'folded', live && view.toAct === seat && 'acting', won.has(seat) && 'won', chosen === seat && 'chosen', right === seat && 'right']
        const content = (
          <>
            {!s.folded && <span className="hole">{s.hole ? s.hole.map(face) : <><CardBack /><CardBack /></>}</span>}
            <span className="plate">
              <span className="who">{s.id}{positions && <em>{positionName(seat, view.button, count)}</em>}</span>
              <span className="stack">{hideBets ? s.stack + s.committed : s.stack}</span>
              {move && <span className="move">{move}</span>}
            </span>
          </>
        )
        const props = { className: classes.filter(Boolean).join(' '), style: spot(seat, count, 0.9) }
        return onSeat
          ? <button key={seat} type="button" {...props} disabled={disabled} aria-pressed={chosen === seat} onClick={() => onSeat(seat)}>{content}</button>
          : <div key={seat} {...props}>{content}</div>
      })}
      {!hideBets && view.seats.map((s, seat) => s.committed > 0 && !view.result && (
        <span key={`bet${seat}`} className={`bet${seat === view.seat ? ' mine' : ''}`} style={spot(seat, count, 0.5)}>{s.committed}</span>
      ))}
      <span className="dealer" style={spot(view.button + dealerGap, count, 0.6)} title="Dealer button" role="img" aria-label={`Bottone: ${view.seats[view.button].id}`}>D</span>
    </div>
  )
}
