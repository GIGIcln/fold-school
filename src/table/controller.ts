import { profileBot, type ProfileId } from '../bots/profiles.ts'
import { advise, type Advice } from '../coach/advise.ts'
import { contrast, judge, type Verdict } from '../coach/judge.ts'
import { decisionText, moveText, verdictText } from '../coach/text.ts'
import { pct } from '../course/numbers.ts'
import { applyAction, type Action } from '../engine/hand.ts'
import { createRng } from '../engine/rng.ts'
import { viewFor, type PlayerView } from '../engine/view.ts'
import { NOT_SEEN, observe, type Seen } from './observe.ts'
import { revealSteps } from './reveal.ts'
import { act, BUY_IN, createSession, HERO, heroRake, nextHand, rebuy, record, type HandRecord } from './session.ts'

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
  /** Gli errori più costosi, dal più grave; quelli senza un costo calcolato in fondo. */
  worst: { title: string; text: string }[]
}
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
  }
  /** Mi sono alzato: chi erano gli altri e, se il coach taceva, com'è andata. */
  | { type: 'left'; players: { id: string; profile: ProfileId; seen: Seen }[]; review: Review | null }
  | { type: 'unsaved'; count: number }
  | { type: 'refused' }
  | { type: 'error'; message: string }

export interface TableOptions {
  seed: string
  seats: number
  speed: Speed
  showProfiles: boolean
  coach: CoachMode
  emit(update: TableUpdate): void
  wait(ms: number): Promise<void>
  /** Falso se la mano è rifiutata e riprovare non serve; un errore se conviene riprovare. */
  save(record: HandRecord): Promise<boolean>
  newId(): string
  now(): string
}

/** Conduce la sessione: fa giocare i bot con le pause, si ferma quando tocca a me, salva le mani finite. */
export function createTable({ seed, seats, speed, showProfiles, coach, emit, wait, save, newId, now }: TableOptions) {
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

  // Il coach vede solo la mia vista, e i profili solo se li vedo anch'io.
  let last: PlayerView
  let advice: Advice | null = null
  let verdicts: Verdict[] = []
  let comment: CoachNote['comment'] = null
  const silent: { hand: number; street: PlayerView['street']; played: string; verdict: Verdict; advice: Advice }[] = []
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
    const rakePaid = session.rakePaid - (last.result ? 0 : heroRake(session.hand!))
    emit({
      type: 'view', view: last, handNumber: session.handNumber, sessionNet: mine - session.buyIns * BUY_IN, rakePaid,
      seen, profiles: showProfiles ? session.profiles : null, coach: note(),
    })
  }
  const show = (shown: PlayerView) => {
    last = shown
    if (shown.result) seen = observe(seen, shown.log) // la vista finale di ogni mano passa di qui una volta sola
    advice = shown.legal && advise(shown, showProfiles ? session.profiles : session.profiles.map(() => null))
    send()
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
      const finished = record(session, newId(), now(), showProfiles, verdicts)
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

  function review(): Review {
    const count = (grade: Verdict['grade']) => silent.filter(({ verdict }) => verdict.grade === grade).length
    return {
      total: silent.length, good: count('buona'), close: count('al limite'), errors: count('errore'),
      worst: silent.filter(({ verdict }) => verdict.grade === 'errore')
        .sort((a, b) => (b.verdict.cost ?? -1) - (a.verdict.cost ?? -1)).slice(0, WORST_SHOWN)
        .map(({ hand, street, played, verdict, advice: { to, why, numbers: { equity, required } } }) => ({
          title: `Mano ${hand}. ${decisionText(street, played)}`, text: `${verdictText(verdict, to)} ${why[0]}${required === null ? '' : ` Equity ${pct(equity)}, ne serviva ${pct(required)}.`}`,
        })),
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
      session = nextHand(session)
      skip = false
      verdicts = []
      comment = null
      show(view())
      await playBots()
    }),
    act: (action: Action) => exclusive(async () => {
      if (session.hand?.toAct !== HERO) return
      skip = false
      // Il voto si decide qui, con quello che sapevo: come finisce la mano non lo cambia.
      const before = { hand: session.handNumber, street: last.street, played: moveText(action.type, 'to' in action ? action.to : null), advice: advice! }
      const verdict = judge(before.advice, action, session.actions.length)
      applyAction(session.hand, action) // una mossa illegale si ferma qui, senza lasciare un voto
      verdicts = [...verdicts, verdict]
      comment = { verdict, advice: before.advice, played: before.played }
      if (coach === 'silenziosa') silent.push({ ...before, verdict })
      await move(action)
      await playBots()
    }),
    rebuy: () => exclusive(async () => {
      session = rebuy(session)
    }),
    /** Salta le attese fino alla fine della mano. */
    finish() { skip = true },
    setSpeed(next: Speed) { speed = next },
    /** Vale da subito: se tocca a me, il consiglio compare o sparisce. */
    setCoach(next: CoachMode) {
      coach = next
      if (session.hand) send()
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
        players: session.players.flatMap(({ id }, seat) => {
          const profile = session.profiles[seat]
          return profile ? [{ id, profile, seen: seen[seat] }] : []
        }),
        review: silent.length ? review() : null,
      })
    },
  }
}
