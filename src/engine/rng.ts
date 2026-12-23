import { fullDeck, type Card } from './cards.ts'

export interface Rng {
  /** Numero in [0, 1). */
  next(): number
  /** Intero uniforme in [0, max). */
  int(max: number): number
}

/** Generatore sfc32 (128 bit di stato), inizializzato dal testo del seed. */
export function createRng(seed: string): Rng {
  let hash = 0x811c9dc5
  const word = () => {
    hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b)
    hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35)
    return (hash ^= hash >>> 16) >>> 0
  }
  const state = [0, 1, 2, 3].map((lane) => {
    hash = Math.imul(hash ^ lane, 0x01000193)
    for (let i = 0; i < seed.length; i++) hash = Math.imul(hash ^ seed.charCodeAt(i), 0x01000193)
    return word()
  })
  let [a, b, c, d] = state

  const uint32 = () => {
    const t = (((a + b) | 0) + d) | 0
    d = (d + 1) | 0
    a = b ^ (b >>> 9)
    b = (c + (c << 3)) | 0
    c = ((c << 21) | (c >>> 11)) + t | 0
    return t >>> 0
  }
  for (let i = 0; i < 12; i++) uint32()

  return {
    next: () => uint32() / 2 ** 32,
    int(max) {
      // Scarta la coda che renderebbe alcuni valori leggermente più probabili.
      const limit = 2 ** 32 - (2 ** 32 % max)
      let value = uint32()
      while (value >= limit) value = uint32()
      return value % max
    },
  }
}

export function shuffledDeck(seed: string): Card[] {
  const rng = createRng(seed)
  const deck = fullDeck()
  for (let i = deck.length - 1; i > 0; i--) {
    const j = rng.int(i + 1)
    ;[deck[i], deck[j]] = [deck[j], deck[i]]
  }
  return deck
}
