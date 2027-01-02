import type { Action } from '../engine/hand.ts'
import { createTable, type CoachMode, type Speed, type TableUpdate } from '../table/controller.ts'
import { createRelay } from '../table/relay.ts'
import type { HandRecord } from '../table/session.ts'
import type { SavedTournament } from '../table/tournament.ts'

/** Comandi dell'interfaccia. Partita, mazzo e bot vivono solo qui dentro. */
export type TableCommand =
  | { type: 'start'; seats: number; speed: Speed; showProfiles: boolean; coach: CoachMode }
  /** Un torneo nuovo o da riprendere, dall'ultima mano finita. */
  | { type: 'tournament'; tournament: SavedTournament; speed: Speed; coach: CoachMode }
  | { type: 'act'; action: Action }
  /** `close` salva quello che manca e basta, `leave` è alzarsi: solo dopo quello la pagina riceve i profili nascosti. */
  | { type: 'next' | 'rebuy' | 'finish' | 'close' | 'leave' }
  | { type: 'speed'; speed: Speed }
  | { type: 'coach'; mode: CoachMode }
  | { type: 'saved'; id: string; accepted: boolean | null }

/** `save` porta anche il mazzo di una mano già finita e, nei tornei, il seed dei profili: va all'archivio, mai nello stato di React. */
export type TableReply = TableUpdate | { type: 'closed'; unsaved: number } | { type: 'save'; record: HandRecord; tournament?: SavedTournament | null }

const scope = self as unknown as { onmessage: (event: MessageEvent<TableCommand>) => void; postMessage(reply: TableReply): void }
const relay = createRelay((record, tournament) => scope.postMessage({ type: 'save', record, tournament }))
let table: ReturnType<typeof createTable>

scope.onmessage = async ({ data }) => {
  switch (data.type) {
    case 'start':
    case 'tournament':
      table = createTable({
        seed: crypto.randomUUID(),
        ...(data.type === 'start' ? { seats: data.seats, showProfiles: data.showProfiles } : { tournament: data.tournament }),
        speed: data.speed,
        coach: data.coach,
        emit: (update) => scope.postMessage(update),
        wait: (ms) => new Promise((done) => setTimeout(done, ms)),
        save: relay.save,
        newId: () => crypto.randomUUID(),
        now: () => new Date().toISOString(),
      })
      return table.next()
    case 'act': return table.act(data.action)
    case 'next': return table.next()
    case 'rebuy':
      await table.rebuy()
      return table.next()
    case 'finish': return table.finish()
    case 'close': return scope.postMessage({ type: 'closed', unsaved: await table.close() })
    case 'leave': return table.leave()
    case 'saved': return relay.saved(data.id, data.accepted)
    case 'speed': return table.setSpeed(data.speed)
    case 'coach': return table.setCoach(data.mode)
  }
}
