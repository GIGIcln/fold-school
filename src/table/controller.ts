import { profileBot, type ProfileId } from '../bots/profiles.ts'
import { advise, type Advice } from '../coach/advise.ts'
import { contrast, judge, type Verdict } from '../coach/judge.ts'
import { decisionText, moveText, verdictText } from '../coach/text.ts'
import { pct } from '../course/numbers.ts'
import { applyAction, type Action } from '../engine/hand.ts'
import { createRng } from '../engine/rng.ts'
import { viewFor, type PlayerView } from '../engine/view.ts'
import { cashGame, tournamentGame, type Standing } from './game.ts'
import { observe, type Seen } from './observe.ts'
import { revealSteps } from './reveal.ts'
import { HERO, heroRake, type HandRecord } from './session.ts'
import type { Place, SavedTournament } from './tournament.ts'

export type Speed = 'lenta' | 'normale' | 'veloce'
const PAUSE: Record<Speed, number> = { lenta: 1800, normale: 900, veloce: 300 }

/** Quando parla il coach: prima della mia mossa, subito dopo, o solo quando mi alzo. */
export const COACH_MODES = ['guidata', 'feedback', 'silenziosa'] as const
export type CoachMode = (typeof COACH_MODES)[number]

/** Che cosa dice il coach adesso: ogni parte è null finché non è il suo momento. */
export interface CoachNote {
  /** Il consiglio, prima della mossa. */
  advice: Advice | null
  /** Il commento alla mia ultima mossa della mano. */
  comment: { verdict: Verdict; advice: Advice; played: string } | null
  /** A mano finita, se il risultato dice il contrario del giudizio. */
  contrast: string | null
}

/** Le decisioni prese con il coach in silenzio. */
export interface Review {
  total: number
  good: number
  close: number
  errors: number
  /** Gli errori più costosi, dal più grave; quelli senza un costo calcolato in fondo. Nei tornei contano i big blind. */
  worst: ReviewItem[]
  /** Nei tornei, quelli che costano punti di montepremi: con le fiches non si confrontano. */
  worstPrize: ReviewItem[]
}
export interface ReviewItem { title: string; text: string }
const WORST_SHOWN = 3

/** Quello che il tavolo manda all'interfaccia. Il mazzo e le carte coperte altrui non ci sono mai. */
export type TableUpdate =
  | {
    type: 'view'; view: PlayerView; handNumber: number; sessionNet: number; rakePaid: number
    /** Per ogni posto, quanto spesso è entrato e ha rilanciato nelle mani già finite. */
    seen: Seen[]
    /** Null se l'utente ha scelto di non vederli: arrivano con `left`. */
    profiles: (ProfileId | null)[] | null
    coach: CoachNote
    /** Null nel cash. Chi esce compare solo quando la mano si è vista finire. */
    standing: Standing | null
  }
  /** Mi sono alzato: chi erano gli altri e, se il coach taceva, com'è andata. Di un torneo sospeso non si scopre nessuno. */
  | {
    type: 'left'; players: { id: string; profile: ProfileId; seen: Seen; place: Place | null }[]; review: Review | null
    /** Solo se ho finito un torneo. */
    finished: { place: Place; hands: number } | null
  }
  | { type: 'unsaved'; count: number }
  | { type: 'refused' }
  | { type: 'error'; message: string }

export interface TableOptions {
  /** Del mazzo e dei bot. Nei tornei non va mai salvato. */
  seed: string
  /** Solo nel cash, come `showProfiles`: nei tornei li dice `tournament`. */
  seats?: number
  speed: Speed
  showProfiles?: boolean
  /** Se c'è si gioca questo torneo, dall'ultima mano finita. */
  tournament?: SavedTournament
  coach: CoachMode
  emit(update: TableUpdate): void
  wait(ms: number): Promise<void>
  /**
   * Falso se la mano è rifiutata e riprovare non serve; un errore se conviene riprovare, e allora si ripete tutto.
   * `tournament`: lo stato da salvare dopo la mano, null se il torneo è finito, assente nel cash.
   */
  save(record: HandRecord, tournament?: SavedTournament | null): Promise<boolean>
  newId(): string
  now(): string
}

interface Finished { record: HandRecord; tournament: SavedTournament | null | undefined }

/** Conduce la sessione: fa giocare i bot con le pause, si ferma quando tocca a me, salva le mani finite. */
export function createTable({ seed, seats, speed, showProfiles, tournament, coach, emit, wait, save, newId, now }: TableOptions) {
  const game = tournament ? tournamentGame(tournament, seed) : cashGame(seed, seats!, showProfiles!)
  const rng = createRng(`${seed}/bot`)
  // Per nome: nei tornei chi esce cambia il numero di posto degli altri.
  let seen = game.seen
  let { standing } = game
  let busy = false
  let skip = false
  let unsaved: Finished[] = []
  let saving: Promise<void> = Promise.resolve()
  let running: Promise<void> = Promise.resolve()

  const view = () => viewFor(game.hand!, HERO)
  const pause = () => wait(skip ? 0 : PAUSE[speed])

  // Il coach vede solo la mia vista, e i profili solo se li vedo anch'io.
  let last: PlayerView
  let advice: Advice | null = null
  let verdicts: Verdict[] = []
  let comment: CoachNote['comment'] = null
  const silent: { hand: number; bigBlind: number; street: PlayerView['street']; played: string; verdict: Verdict; advice: Advice }[] = []
  const note = (): CoachNote => ({
    advice: coach === 'guidata' ? advice : null,
    comment: coach === 'feedback' ? comment : null,
    contrast: coach !== 'silenziosa' ? contrast(verdicts, last) : null,
  })

  const send = () => {
    const { stack, total } = last.seats[HERO]
    // Le fiches nel piatto non sono perse finché la mano non è finita.
    const mine = last.result ? stack : stack + total
    // Finché la mano non si è vista finire, il suo rake direbbe in anticipo chi ha vinto.
    const rakePaid = game.rakePaid - (last.result ? 0 : heroRake(game.hand!))
    emit({
      type: 'view', view: last, handNumber: game.handNumber, sessionNet: standing ? 0 : mine - game.bought, rakePaid,
      seen: last.seats.map(({ id }) => seen[id]), profiles: game.showProfiles ? game.profiles : null, coach: note(), standing,
    })
  }
  const show = (shown: PlayerView) => {
    last = shown
    if (shown.result) { // la vista finale di ogni mano passa di qui una volta sola
      const counted = observe(shown.seats.map(({ id }) => seen[id]), shown.log)
      seen = { ...seen, ...Object.fromEntries(shown.seats.map(({ id }, seat) => [id, counted[seat]])) }
      standing = game.standing
    }
    advice = shown.legal && advise(shown, game.showProfiles ? game.profiles : shown.seats.map(() => null), game.prizes)
    send()
  }

  async function move(action: Action) {
    const before = view()
    game.act(action)
    const steps = revealSteps(before, view())
    for (const [i, step] of steps.entries()) {
      if (i > 0) await pause()
      show(step)
    }
  }

  async function playBots() {
    for (let seat = game.hand!.toAct; seat !== null && seat !== HERO; seat = game.hand!.toAct) {
      await pause()
      await move(profileBot(viewFor(game.hand!, seat), game.profiles[seat]!, rng, game.prizes))
    }
    if (game.hand!.result) {
      const finished = { record: game.record(newId(), now(), verdicts), tournament: game.save(seen) }
      saving = saving.then(() => store([...unsaved, finished]))
    }
  }

  /** Salva fuori dal turno dei comandi: la mano dopo non aspetta il disco. */
  async function store(hands: Finished[]) {
    const wasLate = unsaved.length > 0
    const failed: Finished[] = []
    for (const hand of hands) {
      // Dopo il primo errore le altre non si tentano: con il server fermo ogni tentativo può durare secondi.
      const accepted = failed.length ? null : await save(hand.record, hand.tournament).catch(() => null)
      if (accepted === null) failed.push(hand)
      else if (!accepted) emit({ type: 'refused' })
    }
    unsaved = failed
    if (wasLate || failed.length) emit({ type: 'unsaved', count: failed.length })
  }

  function review(): Review {
    const count = (grade: Verdict['grade']) => silent.filter(({ verdict }) => verdict.grade === grade).length
    const errors = silent.filter(({ verdict }) => verdict.grade === 'errore')
    // Nei tornei le fiches valgono meno a ogni livello: si confrontano in big blind.
    const weight = ({ verdict: { cost }, bigBlind }: (typeof silent)[number]) => (cost === null ? -1 : game.prizes ? cost / bigBlind : cost)
    const worst = (list: typeof silent): ReviewItem[] => list.toSorted((a, b) => weight(b) - weight(a)).slice(0, WORST_SHOWN)
      .map(({ hand, bigBlind, street, played, verdict, advice: { to, why, numbers: { equity, required } } }) => ({
        title: `Mano ${hand}. ${decisionText(street, played)}`,
        text: `${verdictText(verdict, to, game.prizes ? bigBlind : null)} ${why[0]}${required === null ? '' : ` Equity ${pct(equity)}, ne serviva ${pct(required)}.`}`,
      }))
    return {
      total: silent.length, good: count('buona'), close: count('al limite'), errors: errors.length,
      worst: worst(errors.filter(({ verdict }) => !verdict.unit)), worstPrize: worst(errors.filter(({ verdict }) => verdict.unit)),
    }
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
      game.next()
      skip = false
      verdicts = []
      comment = null
      show(view())
      await playBots()
    }),
    act: (action: Action) => exclusive(async () => {
      if (game.hand?.toAct !== HERO) return
      skip = false
      // Il voto si decide qui, con quello che sapevo: come finisce la mano non lo cambia.
      const before = { hand: game.handNumber, bigBlind: last.bigBlind, street: last.street, played: moveText(action.type, 'to' in action ? action.to : null), advice: advice! }
      const verdict = judge(before.advice, action, game.actions.length)
      applyAction(game.hand, action) // una mossa illegale si ferma qui, senza lasciare un voto
      verdicts = [...verdicts, verdict]
      comment = { verdict, advice: before.advice, played: before.played }
      if (coach === 'silenziosa') silent.push({ ...before, verdict })
      await move(action)
      await playBots()
    }),
    rebuy: () => exclusive(async () => game.rebuy()),
    /** Salta le attese fino alla fine della mano. */
    finish() { skip = true },
    setSpeed(next: Speed) { speed = next },
    /** Vale da subito: se tocca a me, il consiglio compare o sparisce. */
    setCoach(next: CoachMode) {
      coach = next
      if (game.hand) send()
    },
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
        players: standing && !standing.place ? [] : game.bots.map(({ id, profile }) => ({
          id, profile, seen: seen[id], place: standing?.players.find((player) => player.id === id)!.place ?? null,
        })),
        review: silent.length ? review() : null,
        finished: standing?.place ? { place: standing.place, hands: game.handNumber } : null,
      })
    },
  }
}
