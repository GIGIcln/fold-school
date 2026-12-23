export interface Contribution {
  /** Fiches messe nel piatto durante tutta la mano. */
  amount: number
  folded: boolean
}

export interface Pot {
  amount: number
  /** Posti che possono vincerlo. */
  eligible: number[]
}

export interface Share {
  seat: number
  amount: number
}

/** Parte dell'ultima puntata che nessuno ha chiamato: torna a chi l'ha messa. */
export function refundUncalled(amounts: number[]): Share | null {
  const [top, second] = [...amounts].sort((a, b) => b - a)
  return top > second ? { seat: amounts.indexOf(top), amount: top - second } : null
}

/** Divide le puntate in main pot e side pot, dal più grande gruppo di aventi diritto al più piccolo. */
export function buildPots(contributions: Contribution[]): Pot[] {
  const pots: Pot[] = []
  let previous = 0
  for (const level of [...new Set(contributions.map((c) => c.amount))].sort((a, b) => a - b)) {
    if (level === 0) continue
    const amount = contributions.reduce((sum, c) => sum + Math.max(0, Math.min(c.amount, level) - previous), 0)
    const eligible = contributions.flatMap((c, seat) => (!c.folded && c.amount >= level ? [seat] : []))
    const last = pots.at(-1)
    // Stessi aventi diritto (o nessuno, se il livello è solo di chi ha foldato): è lo stesso piatto.
    if (last && (eligible.length === 0 || eligible.length === last.eligible.length)) last.amount += amount
    else pots.push({ amount, eligible })
    previous = level
  }
  return pots
}

/** Divide un piatto tra i vincitori; le fiches dispari vanno a sinistra del bottone (TDA 21-A). */
export function splitPot(amount: number, winners: number[], button: number, seatCount: number): Share[] {
  const distance = (seat: number) => (seat - button - 1 + seatCount) % seatCount
  const base = Math.floor(amount / winners.length)
  const odd = amount % winners.length
  return [...winners]
    .sort((a, b) => distance(a) - distance(b))
    .map((seat, i) => ({ seat, amount: base + (i < odd ? 1 : 0) }))
}
