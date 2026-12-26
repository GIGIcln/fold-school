import { useState } from 'react'
import type { GridView } from '../course/exercises.ts'
import { GRID, handName, parseRange } from '../strategy/ranges.ts'
import { Text } from './Text.tsx'

/** Le 169 mani in griglia, piene quelle del range. Chi non vede la griglia legge la notazione sotto. */
export function RangeGrid({ grids }: { grids: GridView[] }) {
  const [shown, setShown] = useState(0)
  const { range, caption } = grids[shown]
  const played = new Set(parseRange(range).map(handName))
  return (
    <figure className="range">
      {grids.length > 1 && (
        <div className="choices" role="group" aria-label="Quale tabella">
          {grids.map(({ label }, i) => <button key={label} type="button" aria-pressed={i === shown} onClick={() => setShown(i)}>{label}</button>)}
        </div>
      )}
      {grids.length === 1 && grids[0].label && <b>{grids[0].label}</b>}
      <div className="grid" aria-hidden="true">
        {GRID.flat().map((hand) => <span key={hand} className={played.has(hand) ? 'in' : undefined}>{hand}</span>)}
      </div>
      <figcaption>
        <p className="notation">{range}</p>
        {caption && <p><Text>{caption}</Text></p>}
      </figcaption>
    </figure>
  )
}
