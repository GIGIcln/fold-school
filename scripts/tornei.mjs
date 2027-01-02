// Quanto dura un torneo: mani, decisioni e quota di mani corte, con un bot solido al posto dell'utente.
// Uso: node scripts/tornei.mjs [quanti tornei]
import { availableParallelism } from 'node:os'
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads'
import { assignProfiles, profileBot, PROFILE_IDS } from '../src/bots/profiles.ts'
import { createRng } from '../src/engine/rng.ts'
import { viewFor } from '../src/engine/view.ts'
import { act, createTournament, deal, PRIZES, prizeOf } from '../src/table/tournament.ts'

function run(seed) {
  let t = createTournament('t', seed)
  const rng = createRng(`${seed}/mosse`)
  const names = t.players.map(({ id }) => id)
  const profiles = assignProfiles(seed, 9).map((id) => id ?? 'solido')
  const out = { hands: 0, mine: 0, decisions: 0, under12: 0, under20: 0, headsUp: 0, place: null, won: {} }
  // Il torneo vero finisce quando esco; qui i bot vanno avanti, per contare anche le mani in tutto.
  while (t.players.filter(({ stack }) => stack > 0).length > 1) {
    const playing = out.place === null
    t = deal({ ...t, place: null })
    const { seats, config } = t.hand
    out.hands++
    if (seats.length === 2) out.headsUp++
    if (playing) {
      // Contano le fiches che si possono perdere: le mie o quelle del più lungo degli altri.
      const big = Math.min(config.players[0].stack, Math.max(...config.players.slice(1).map(({ stack }) => stack))) / config.bigBlind
      out.mine++
      if (big <= 12) out.under12++
      if (big <= 20) out.under20++
    }
    while (t.hand.toAct !== null) {
      const view = viewFor(t.hand, t.hand.toAct)
      const { id } = view.seats[view.seat]
      if (id === names[0]) out.decisions++
      t = act(t, profileBot(view, profiles[names.indexOf(id)], rng, PRIZES))
    }
    if (playing && t.place) out.place = t.place.from
  }
  out.winner = profiles[t.players.findIndex(({ stack }) => stack > 0)]
  return { ...out, profiles }
}

if (isMainThread) {
  const total = Number(process.argv[2] ?? 200)
  const workers = Math.max(1, availableParallelism() - 2)
  const results = (await Promise.all(Array.from({ length: workers }, (_, first) => new Promise((done, fail) => {
    new Worker(new URL(import.meta.url), { workerData: { first, step: workers, total } }).on('message', done).on('error', fail)
  })))).flat()
  const at = (key, share) => results.map((r) => r[key]).sort((a, b) => a - b)[Math.floor(results.length * share)]
  const spread = (key) => `${at(key, 0.5)} (da ${at(key, 0.1)} a ${at(key, 0.9)})`
  const sum = (key) => results.reduce((all, r) => all + r[key], 0)
  const percent = (part, all) => `${((part / all) * 100).toFixed(0)}%`
  console.log(`${results.length} tornei; mediana, e tra parentesi l'intervallo di 8 tornei su 10`)
  console.log(`Mani in tutto: ${spread('hands')}; in due: ${spread('headsUp')}`)
  console.log(`Mani finché gioco: ${spread('mine')}; mie decisioni: ${spread('decisions')}`)
  console.log(`Mie mani con 12 big blind o meno in gioco: ${percent(sum('under12'), sum('mine'))}; con 20 o meno: ${percent(sum('under20'), sum('mine'))}`)
  console.log(`A premio: ${percent(results.filter((r) => r.place <= PRIZES.length).length, results.length)}; primo: ${percent(results.filter((r) => r.place === 1).length, results.length)}`)
  for (const id of PROFILE_IDS) {
    const seats = results.reduce((all, r) => all + r.profiles.filter((p) => p === id).length, 0)
    console.log(`${id}: vince ${percent(results.filter((r) => r.winner === id).length, seats)} dei tornei per ogni posto (alla pari sarebbe 11%)`)
  }
} else {
  const { first, step, total } = workerData
  const results = []
  for (let i = first; i < total; i += step) results.push(run(`durata${i}`))
  parentPort.postMessage(results)
}
