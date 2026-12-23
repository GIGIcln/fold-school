import { RANKING } from '../course/basi.ts'
import { CardFace } from './Cards.tsx'

export function Ranking() {
  return (
    <ol className="ranking">
      {RANKING.map((row) => (
        <li key={row.name}>
          <span className="hand small">{row.cards.map((card) => <CardFace key={card} card={card} />)}</span>
          <span><b>{row.name}</b>{row.note}</span>
        </li>
      ))}
    </ol>
  )
}
