/** Quanto trattiene la sala da ogni mano: una percentuale del piatto, fino a un massimo di fiches. */
export interface RakeRule {
  percent: number
  cap: number
}

/**
 * Trattenuta per ogni piatto, a partire dal main pot (Casinò di Sanremo, regolamento cash 2020).
 * Si arrotonda per difetto sul totale. Un piatto diviso non paga.
 */
export function takeRake(pots: { amount: number; split: boolean }[], { percent, cap }: RakeRule): number[] {
  let counted = 0
  let taken = 0
  return pots.map(({ amount, split }) => {
    if (split) return 0
    counted += amount
    const before = taken
    taken = Math.min(cap, Math.floor((counted * percent) / 100))
    return taken - before
  })
}
