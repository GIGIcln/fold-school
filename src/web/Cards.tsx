import { cardName, type Card } from '../engine/cards.ts'
import type { CardRow } from '../course/exercises.ts'

const SUITS: Record<string, [string, string]> = { c: ['♣', 'fiori'], d: ['♦', 'quadri'], h: ['♥', 'cuori'], s: ['♠', 'picche'] }
const RANKS: Record<string, string> = { A: 'asso', K: 're', Q: 'donna', J: 'jack', T: '10' }

export const cardLabel = (card: Card): string => {
  const [rank, suit] = cardName(card)
  return `${RANKS[rank] ?? rank} di ${SUITS[suit][1]}`
}

export function CardFace({ card, lit, dim }: { card: Card; lit?: boolean; dim?: boolean }) {
  const [rank, suit] = cardName(card)
  const red = suit === 'd' || suit === 'h'
  return (
    <span className={`card${red ? ' red' : ''}${lit ? ' lit' : ''}${dim ? ' dim' : ''}`} role="img" aria-label={cardLabel(card)}>
      <b>{rank === 'T' ? '10' : rank}</b>
      <i>{SUITS[suit][0]}{'\uFE0E'}</i>
    </span>
  )
}

export const CardBack = () => <span className="card back" role="img" aria-label="carta coperta" />

/** Righe di carte sul panno, per esempi ed esercizi. */
export function Rows({ rows, caption }: { rows: CardRow[]; caption?: string }) {
  return (
    <figure className="felt rows">
      {rows.map((row) => (
        <div className="row" key={row.label}>
          <span className="row-label">{row.label}</span>
          <span className="hand">{row.cards.map((card) => <CardFace key={card} card={card} />)}</span>
        </div>
      ))}
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  )
}
