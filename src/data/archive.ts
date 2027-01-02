import { PROFILE_IDS } from '../bots/profiles.ts'
import { isVerdicts } from '../coach/judge.ts'
import { viewFor } from '../engine/view.ts'
import { factsOf, stats, tournamentStats, type HandFacts, type Stats, type TournamentStats } from '../stats/stats.ts'
import { HERO, replay, type HandRecord, type TournamentTag } from '../table/session.ts'
import { handPlaces, parseTournament, type SavedTournament } from '../table/tournament.ts'
import { applyUpdate, dueToday, emptyProgress, isProgress, parseUpdate, withDefaults, type Progress, type Update } from './progress.ts'
import type { HandsReply, PlayedHand, ProgressReply } from './replies.ts'
import { openStore, type Disk } from './store.ts'

const HANDS_SHOWN = 100
/** Rigiocare una mano costa circa mezzo millesimo di secondo: ogni tante mani si lascia respirare la pagina. */
const HANDS_PER_TURN = 200

/** Dati che nessun nuovo tentativo può far accettare. Ogni altro errore viene dal disco e conviene riprovare. */
export class Invalid extends Error {}

export interface Archive {
  progress(): ProgressReply
  update(value: unknown): Promise<ProgressReply>
  hands(): HandsReply
  /** I conti su tutte le mani del cash, non solo su quelle mostrate. */
  stats(): Promise<Stats>
  tournaments(): Promise<TournamentStats>
  /** Il torneo in sospeso, tutto intero: va al tavolo, mai nello stato dell'interfaccia. */
  suspended(): SavedTournament | null
  /** Falso se il motore non la rigioca fino in fondo. */
  addHand(value: unknown): Promise<boolean>
  /** Progressi e mani in un testo solo, come stanno nei file. */
  exportText(): string
}

const isHands = (value: unknown): value is HandRecord[] =>
  Array.isArray(value) && value.every((hand) => typeof hand?.id === 'string')

function played(hand: HandRecord): PlayedHand {
  const view = viewFor(replay(hand), HERO)
  // Dal file possono arrivare giudizi di un'altra versione: quelli che non si riconoscono non si mostrano.
  const verdicts = isVerdicts(hand.verdicts, hand.actions.length) ? hand.verdicts : []
  return {
    id: hand.id, at: hand.at, net: view.seats[HERO].stack - hand.players[HERO].stack, view, verdicts,
    ...(isTag(hand) && { tournament: hand.tournament }),
  }
}

/** Una mano di torneo di cui si sa quale. */
const isTag = (hand: HandRecord): hand is HandRecord & { tournament: TournamentTag } =>
  hand.tournament !== undefined && isTournament(hand.tournament, hand.players.length)

/** Una mano di torneo rigiocata dopo un'interruzione prende il posto di quella di prima: vale l'ultima con lo stesso numero. */
function current(hands: HandRecord[]): HandRecord[] {
  const key = (hand: HandRecord) => (isTag(hand) ? `${hand.tournament.id}/${hand.tournament.hand}` : hand.id)
  const last = new Map(hands.map((hand) => [key(hand), hand]))
  return hands.filter((hand) => last.get(key(hand)) === hand)
}

const isProfiles = (value: unknown, seats: number) =>
  Array.isArray(value) && value.length === seats && value.every((id) => id === null || PROFILE_IDS.includes(id))

const isTournament = (value: TournamentTag | null, seats: number) =>
  value !== null && typeof value === 'object' && typeof value.id === 'string'
    && [value.hand, value.level, value.out + 1].every((n) => Number.isInteger(n) && n >= 1) && seats + value.out <= 9

/** Una mano è valida se il motore la rigioca fino in fondo. */
function parseHand(value: unknown): HandRecord | null {
  try {
    const { id, at, players, button, smallBlind, bigBlind, deck, rake, ante, deadSmall, tournament, profiles, actions, verdicts } = value as HandRecord
    if (typeof id !== 'string' || typeof at !== 'string' || Number.isNaN(Date.parse(at))) return null
    const hand: HandRecord = {
      id, at, players: players.map(({ id: name, stack }) => ({ id: String(name), stack })), button, smallBlind, bigBlind, deck,
      ...(rake !== undefined && { rake: { percent: rake.percent, cap: rake.cap } }),
      ...(ante !== undefined && { ante }), ...(deadSmall !== undefined && { deadSmall }),
      ...(tournament !== undefined && { tournament }),
      ...(profiles !== undefined && { profiles }), actions,
      ...(verdicts !== undefined && { verdicts }),
    }
    if (verdicts !== undefined && !isVerdicts(verdicts, actions.length)) return null
    if (deadSmall !== undefined && (deadSmall !== true || players.length > 8)) return null
    if (tournament !== undefined && !isTournament(tournament, players.length)) return null
    if (profiles !== undefined && !isProfiles(profiles, players.length)) return null
    played(hand)
    return hand
  } catch {
    return null
  }
}

/** Progressi e mani dell'utente: controlla ciò che arriva, salva e prepara ciò che si mostra. */
export async function openArchive(disk: Disk, known: Parameters<typeof parseUpdate>[1], now = () => new Date()): Promise<Archive> {
  // Se uno dei due non si legge, l'altro non si tocca: al tentativo dopo si perderebbe l'avviso.
  await Promise.all([disk.read('progressi.json'), disk.read('mani.json')])
  const progress = await openStore(disk, 'progressi.json', isProgress, emptyProgress())
  const hands = await openStore<HandRecord[]>(disk, 'mani.json', isHands, [])
  const notices = [progress, hands].flatMap(({ setAside }) => (setAside
    ? [`Un file dei progressi era illeggibile. L’ho messo da parte come ${setAside} e sono ripartito da zero per quei dati.`]
    : []))

  /** Le mani già contate: tornando in Progressi si rigiocano solo quelle nuove. Null se il motore non le accetta più. */
  const counted = new WeakMap<HandRecord, HandFacts | null>()

  const suspended = () => parseTournament(progress.value.tournament)
  // Un torneo rovinato non si riprende: lo si dice una volta, e sparisce dal file al primo salvataggio.
  if (progress.value.tournament !== undefined && !suspended()) {
    notices.push('Il torneo in sospeso non si legge più e non si può riprendere. Lezioni, impostazioni e mani giocate ci sono ancora.')
  }

  const reply = (): ProgressReply => {
    // Un esercizio tolto o rinominato non si può più ripassare: resta solo nel file.
    const review = Object.fromEntries(Object.entries(progress.value.review).filter(([id]) => known.exercises.has(id)))
    const { tournament: _, ...kept } = progress.value
    const shown = withDefaults({ ...kept, review })
    const saved = suspended()
    const tournament = saved && {
      id: saved.id, hand: saved.handNumber + 1, stack: saved.players[HERO].stack, left: saved.players.filter(({ stack }) => stack > 0).length,
    }
    return { progress: shown, tournament, due: dueToday(shown, now()), notices, dataDir: disk.dir }
  }

  const readable = ({ tournament, ...rest }: Progress): Progress => ({ ...rest, ...(parseTournament(tournament) && { tournament }) })

  /** I conti di ogni mano che vale ancora, rigiocando solo quelle nuove. */
  async function facts(): Promise<HandFacts[]> {
    const list = current(hands.value)
    for (const [i, hand] of list.entries()) {
      if (counted.has(hand)) continue
      try {
        // Di un torneo che non si riconosce non si sa che cosa contare, ma cash non è.
        if (hand.tournament !== undefined && !isTag(hand)) throw new Error('Torneo non riconosciuto')
        const { view, net, verdicts, tournament } = played(hand)
        counted.set(hand, {
          ...factsOf(view, net, verdicts),
          ...(tournament && { tournament: { ...tournament, bigBlind: hand.bigBlind, place: handPlaces(hand.players, view.seats)[HERO] } }),
        })
      } catch {
        counted.set(hand, null)
      }
      if (i % HANDS_PER_TURN === 0) await new Promise((done) => setTimeout(done))
    }
    return list.flatMap((hand) => counted.get(hand) ?? [])
  }

  return {
    progress: reply,
    suspended,
    async update(value) {
      let update: Update
      try {
        update = parseUpdate(value, known)
      } catch (error) {
        throw new Invalid((error as Error).message)
      }
      await progress.update((value) => applyUpdate(readable(value), update, now()))
      return reply()
    },
    hands() {
      const list = current(hands.value)
      return {
        total: list.length,
        hands: list.slice(-HANDS_SHOWN).reverse().flatMap((hand) => {
          try {
            return [played(hand)]
          } catch {
            return [] // registrata con regole che il motore non accetta più: resta nel file e nell'esportazione
          }
        }),
      }
    },
    stats: async () => stats((await facts()).filter(({ tournament }) => !tournament)),
    tournaments: async () => tournamentStats(await facts(), suspended()),
    async addHand(value) {
      const hand = parseHand(value)
      if (!hand) return false
      await hands.update((list) => (list.some(({ id }) => id === hand.id) ? list : [...list, hand]))
      return true
    },
    exportText: () => JSON.stringify({ progress: progress.value, hands: hands.value }),
  }
}
