// Rigenera src/math/matchups.ts: l'equity all-in prima del flop tra ogni coppia delle 169 mani, per enumerazione completa.
// Uso: node scripts/matchups.mjs
import { writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads'
import { evaluate } from '../src/engine/evaluator.ts'
import { allCombos } from '../src/math/equity.ts'
import { GRID, handName } from '../src/strategy/ranges.ts'

const NAMES = GRID.flat()
const N = NAMES.length

/** I board diversi a meno di uno scambio di semi, ognuno con quanti ne rappresenta: 134.459 invece di 2.598.960. */
function* boards() {
  for (let a = 0; a < 52; a++) for (let b = a + 1; b < 52; b++) for (let c = b + 1; c < 52; c++) for (let d = c + 1; d < 52; d++) for (let e = d + 1; e < 52; e++) {
    const suits = [0, 0, 0, 0]
    for (const card of [a, b, c, d, e]) suits[card & 3] |= 1 << (card >> 2)
    if (suits[0] < suits[1] || suits[1] < suits[2] || suits[2] < suits[3]) continue
    let same = 1
    let weight = 24
    for (let i = 1; i < 4; i++) weight /= suits[i] === suits[i - 1] ? ++same : (same = 1)
    yield { board: [a, b, c, d, e], weight }
  }
}

if (isMainThread) {
  const workers = Math.max(1, availableParallelism() - 2)
  const points = new Float64Array(N * N)
  const cases = new Float64Array(N * N)
  let seen = 0
  await Promise.all(Array.from({ length: workers }, (_, part) => new Promise((done, fail) => {
    new Worker(new URL(import.meta.url), { workerData: { part, workers } }).on('error', fail).on('message', (m) => {
      for (let i = 0; i < N * N; i++) {
        points[i] += m.points[i]
        cases[i] += m.cases[i]
      }
      seen += m.seen
      done()
    })
  })))
  if (seen !== 2_598_960) throw new Error(`Contati ${seen} board invece di 2598960`)
  let digits = ''
  for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
    // Ogni coppia è contata in un verso solo, a caso: i due versi insieme fanno tutti i casi.
    const share = (points[i * N + j] + cases[j * N + i] * 2 - points[j * N + i]) / (cases[i * N + j] + cases[j * N + i]) / 2
    digits += Math.round(share * 10_000).toString(36).padStart(3, '0')
  }
  writeFileSync(new URL('../src/math/matchups.ts', import.meta.url), `// Generato da scripts/matchups.mjs: non modificare a mano.
/**
 * Equity all-in prima del flop tra le 169 mani, nell'ordine della griglia, su tutti i board e tutti i semi possibili.
 * Solo le coppie con la prima mano prima della seconda: tre cifre in base 36 ciascuna, in decimillesimi.
 */
export const MATCHUPS =
  '${digits}'
`)
} else {
  const combos = allCombos([])
  const classes = combos.map((combo) => NAMES.indexOf(handName(combo)))
  const points = new Float64Array(N * N)
  const cases = new Float64Array(N * N)
  const first = new Uint8Array(1326), second = new Uint8Array(1326), kind = new Uint8Array(1326), score = new Int32Array(1326)
  let seen = 0
  let turn = 0
  for (const { board, weight } of boards()) {
    if (turn++ % workerData.workers !== workerData.part) continue
    seen += weight
    let live = 0
    combos.forEach(([a, b], i) => {
      if (board.includes(a) || board.includes(b)) return
      first[live] = a
      second[live] = b
      kind[live] = classes[i]
      score[live++] = evaluate([a, b, ...board])
    })
    for (let i = 0; i < live; i++) {
      const a = first[i], b = second[i], row = kind[i] * N, mine = score[i]
      for (let j = i + 1; j < live; j++) {
        if (first[j] === a || first[j] === b || second[j] === a || second[j] === b) continue
        const cell = row + kind[j], theirs = score[j]
        cases[cell] += weight
        if (mine > theirs) points[cell] += 2 * weight
        else if (mine === theirs) points[cell] += weight
      }
    }
  }
  parentPort.postMessage({ points, cases, seen })
}
