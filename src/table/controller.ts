import { profileBot, type ProfileId } from '../bots/profiles.ts'
import type { Action } from '../engine/hand.ts'
import { createRng } from '../engine/rng.ts'
import { viewFor, type PlayerView } from '../engine/view.ts'
import { NOT_SEEN, observe, type Seen } from './observe.ts'
import { revealSteps } from './reveal.ts'
import { act, BUY_IN, createSession, HERO, heroRake, nextHand, rebuy, record, type HandRecord } from './session.ts'

export type Speed = 'lenta' | 'normale' | 'veloce'
const PAUSE: Record<Speed, number> = { lenta: 1800, normale: 900, veloce: 300 }

/** Quello che il tavolo manda all'interfaccia. Il mazzo e le carte coperte altrui non ci sono mai. */
export type TableUpdate =
  | {
    type: 'view'; view: PlayerView; handNumber: number; sessionNet: number; rakePaid: number
    /** Per ogni posto, quanto spesso è entrato e ha rilanciato nelle mani già finite. */
    seen: Seen[]
    /** Null se l'utente ha scelto di non vederli: arrivano con `left`. */
    profiles: (ProfileId | null)[] | null
  }
  /** Mi sono alzato: chi erano gli altri. */
  | { type: 'left'; players: { id: string; profile: ProfileId; seen: Seen }[] }
  | { type: 'unsaved'; count: number }
  | { type: 'refused' }
  | { type: 'error'; message: string }

export interface TableOptions {
  seed: string
  seats: number
  speed: Speed
  showProfiles: boolean
  emit(update: TableUpdate): void
  wait(ms: number): Promise<void>
  /** Falso se la mano è rifiutata e riprovare non serve; un errore se conviene riprovare. */
  save(record: HandRecord): Promise<boolean>
  newId(): string
  now(): string
}

/** Conduce la sessione: fa giocare i bot con le pause, si ferma quando tocca a me, salva le mani finite. */
export function createTable({ seed, seats, speed, showProfiles, emit, wait, save, newId, now }: TableOptions) {
  let session = createSession(seed, seats)
  const rng = createRng(`${seed}/bot`)
  let seen = session.players.map(() => NOT_SEEN)
  let busy = false
  let skip = false
  let unsaved: HandRecord[] = []
  let saving: Promise<void> = Promise.resolve()
  let running: Promise<void> = Promise.resolve()

  const view = () => viewFor(session.hand!, HERO)
  const pause = () => wait(skip ? 0 : PAUSE[speed])
  const show = (shown: PlayerView) => {
    const { stack, total } = shown.seats[HERO]
    // Le fiches nel piatto non sono perse finché la mano non è finita.
    const mine = shown.result ? stack : stack + total
    // Finché la mano non si è vista finire, il suo rake direbbe in anticipo chi ha vinto.
    const rakePaid = session.rakePaid - (shown.result ? 0 : heroRake(session.hand!))
    if (shown.result) seen = observe(seen, shown.log) // la vista finale di ogni mano passa di qui una volta sola
    emit({
      type: 'view', view: shown, handNumber: session.handNumber, sessionNet: mine - session.buyIns * BUY_IN, rakePaid,
      seen, profiles: showProfiles ? session.profiles : null,
    })
  }

  async function move(action: Action) {
    const before = view()
    session = act(session, action)
    const steps = revealSteps(before, view())
    for (const [i, step] of steps.entries()) {
      if (i > 0) await pause()
      show(step)
    }
  }

  async function playBots() {
    for (let seat = session.hand!.toAct; seat !== null && seat !== HERO; seat = session.hand!.toAct) {
      await pause()
      await move(profileBot(viewFor(session.hand!, seat), session.profiles[seat]!, rng))
    }
    if (session.hand!.result) {
      const finished = record(session, newId(), now(), showProfiles)
      saving = saving.then(() => store([...unsaved, finished]))
    }
  }

  /** Salva fuori dal turno dei comandi: la mano dopo non aspetta il disco. */
  async function store(hands: HandRecord[]) {
    const wasLate = unsaved.length > 0
    const failed: HandRecord[] = []
    for (const hand of hands) {
      // Dopo il primo errore le altre non si tentano: con il server fermo ogni tentativo può durare secondi.
      const accepted = failed.length ? null : await save(hand).catch(() => null)
      if (accepted === null) failed.push(hand)
      else if (!accepted) emit({ type: 'refused' })
    }
    unsaved = failed
    if (wasLate || failed.length) emit({ type: 'unsaved', count: failed.length })
  }

  /** Un comando alla volta: quelli arrivati nel frattempo si ignorano. */
  async function exclusive(command: () => Promise<void>) {
    if (busy) return
    busy = true
    running = command()
      .catch((error: Error) => emit({ type: 'error', message: error.message }))
      .finally(() => { busy = false })
    await running
    await saving
  }

  return {
    next: () => exclusive(async () => {
      session = nextHand(session)
      skip = false
      show(view())
      await playBots()
    }),
    act: (action: Action) => exclusive(async () => {
      if (session.hand?.toAct !== HERO) return
      skip = false
      await move(action)
      await playBots()
    }),
    rebuy: () => exclusive(async () => {
      session = rebuy(session)
    }),
    /** Salta le attese fino alla fine della mano. */
    finish() { skip = true },
    setSpeed(next: Speed) { speed = next },
    /** Prima di alzarsi: finisce la mano se non dipende più da me, ritenta i salvataggi e dice quante mani mancano. */
    async close(): Promise<number> {
      skip = true
      await running
      saving = saving.then(() => store(unsaved))
      await saving
      return unsaved.length
    },
    /** Dopo `close`, quando mi alzo davvero: solo adesso si scopre chi erano gli altri. */
    leave() {
      emit({
        type: 'left',
        players: session.players.flatMap(({ id }, seat) => {
          const profile = session.profiles[seat]
          return profile ? [{ id, profile, seen: seen[seat] }] : []
        }),
      })
    },
  }
}
