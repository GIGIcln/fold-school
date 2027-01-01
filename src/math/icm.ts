/**
 * Premio atteso di ognuno secondo l'ICM (metodo Malmuth-Harville): arrivo primo con probabilità pari alla mia parte di fiches;
 * tolto il primo, lo stesso vale per il secondo posto, e così via. Suppone tutti ugualmente bravi e non guarda chi sta per pagare i bui.
 * Vanno passati solo i giocatori in gioco all'inizio della mano. Chi è a zero è uscito adesso: prende i premi che restano in fondo,
 * in parti uguali se sono più d'uno, perché con che fiches erano partiti qui non si sa.
 */
export function icm(stacks: number[], prizes: number[]): number[] {
  const value = stacks.map(() => 0)
  const assign = (left: number[], chance: number, place: number) => {
    if (left.length === 0 || place >= prizes.length) return
    const chips = left.reduce((sum, seat) => sum + stacks[seat], 0)
    if (chips === 0) {
      const rest = prizes.slice(place, place + left.length).reduce((sum, prize) => sum + prize, 0)
      for (const seat of left) value[seat] += (chance * rest) / left.length
      return
    }
    for (const seat of left) {
      if (stacks[seat] === 0) continue
      const here = (chance * stacks[seat]) / chips
      value[seat] += here * prizes[place]
      assign(left.filter((other) => other !== seat), here, place + 1)
    }
  }
  assign(stacks.map((_, seat) => seat), 1, 0)
  return value
}

/** Quanto premio costa perdere un all-in contro `other`, diviso quanto ne rende vincerlo. In fiches sarebbe 1. */
export function bubbleFactor(stacks: number[], prizes: number[], me: number, other: number): number {
  const risk = Math.min(stacks[me], stacks[other])
  const after = (mine: number) => icm(stacks.map((stack, seat) => stack + (seat === me ? mine : seat === other ? -mine : 0)), prizes)[me]
  const now = icm(stacks, prizes)[me]
  return (now - after(-risk)) / (after(risk) - now)
}
