import { num, pct } from '../course/numbers.ts'
import type { Street } from '../engine/hand.ts'
import type { Advice, Move } from './advise.ts'
import { TOO_BIG, type Verdict } from './judge.ts'

/** "Flop: call 20". Dopo la fine della mano non si decide più niente. */
const STREETS = { preflop: 'Preflop', flop: 'Flop', turn: 'Turn', river: 'River', finished: '' }
export const decisionText = (street: Street, played: string) => `${STREETS[street]}: ${played}`

const NAMES: Record<Move, string> = { fold: 'fold', check: 'check', call: 'call', bet: 'bet', raise: 'raise' }
export const moveText = (move: Move, to: number | null = null): string =>
  NAMES[move] + (to !== null && (move === 'bet' || move === 'raise') ? ` a ${num(to)}` : '')

/** "Call", "Raise a 18", "Call o fold". */
export function adviceTitle({ best, to }: Pick<Advice, 'best' | 'to'>): string {
  const text = best.map((move) => moveText(move, to)).join(' o ')
  return text[0].toUpperCase() + text.slice(1)
}

export const signedChips = (value: number) => `${value > 0 ? '+' : ''}${num(value, 1)}`

/** Vero quando sceglie la tabella di apertura: chi deve ancora parlare può avere qualsiasi mano, e un'equity contro tutte confonderebbe. */
export const byTable = ({ call, callEv }: Advice['numbers']): boolean => call > 0 && callEv === null

/** I numeri in breve, con i rimandi al glossario: equity con il suo errore, quella che serve ed EV del call, in fiches o in premi. */
export function numbersText({ equity, error, required, callEv }: Advice['numbers'], prize?: Advice['prize']): string {
  return [
    `[[equity|Equity]] ${pct(equity)}${error >= 0.0005 ? ` (±${num(error * 100, 1)})` : ''}`,
    required !== null && `ne serve ${pct(required)}${prize?.chips ? ` (in fiches ${pct(prize.chips)})` : ''}`,
    prize ? `${prize.move === 'call' ? 'call' : 'all-in'} contro fold ${signedChips(prize.play - prize.fold)} punti di montepremi`
    : callEv !== null && `[[EV]] del call ${signedChips(callEv)}`,
  ].filter(Boolean).join(', ')
}

const premium = (cost: number) => (cost < 0.05 ? 'meno di 0,1 punti di montepremi' : `${num(cost, 1)} punti di montepremi su 100`)

function chips(cost: number, bigBlind: number | null): string {
  const blinds = bigBlind && (cost / bigBlind < 0.05 ? 'meno di 0,1 big blind' : `${num(cost / bigBlind, 1)} big blind`)
  return `${num(cost, 1)} fiches${blinds ? ` (${blinds})` : ''}`
}

/** Il giudizio in una frase. `bigBlind`: nei tornei, per dire anche quanti big blind sono le fiches perse. */
export function verdictText({ grade, cost, unit, best, tooBig }: Pick<Verdict, 'grade' | 'cost' | 'unit' | 'best' | 'tooBig'>, to: number | null = null, bigBlind: number | null = null): string {
  const better = adviceTitle({ best, to }).toLowerCase()
  if (grade === 'buona') return 'Decisione buona.'
  if (grade === 'al limite') return best.length > 1 ? `Al limite: ${better}, nessuna delle due è un errore.` : `Accettabile. Il coach avrebbe scelto ${better}.`
  if (tooBig) return `Errore: l’importo è oltre ${TOO_BIG} volte quello normale. Il coach avrebbe scelto ${better}.`
  return `Errore: meglio ${better}. ${cost === null ? 'È una regola pratica: quanto costa non si può calcolare.' : `In media costa ${unit ? premium(cost) : chips(cost, bigBlind)}.`}`
}

/** Quante decisioni per voto: "1 buona, 0 al limite, 2 errori". */
export const gradesText = (good: number, close: number, errors: number): string =>
  `${good === 1 ? '1 buona' : `${good} buone`}, ${close} al limite, ${errors === 1 ? '1 errore' : `${errors} errori`}`
