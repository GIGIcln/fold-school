/** Il posto del big blind: in due è chi non ha il bottone, e senza small blind viene subito dopo il bottone. */
export const bigBlindSeat = ({ button, seats, deadSmall }: { button: number; seats: { length: number }; deadSmall?: boolean }): number =>
  (button + (seats.length === 2 || deadSmall ? 1 : 2)) % seats.length
