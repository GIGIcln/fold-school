import type { Action } from '../engine/hand.ts'
import { createTable, type CoachMode, type Speed, type TableUpdate } from '../table/controller.ts'
import { createRelay } from '../table/relay.ts'
import type { HandRecord } from '../table/session.ts'

/** Comandi dell'interfaccia. Partita, mazzo e bot vivono solo qui dentro. */
export type TableCommand =
  | { type: 'start'; seats: number; speed: Speed; showProfiles: boolean; coach: CoachMode }
  | { type: 'act'; action: Action }
  /** `close` salva quello che manca e basta, `leave` è alzarsi: solo dopo quello la pagina riceve i profili nascosti. */
  | { type: 'next' | 'rebuy' | 'finish' | 'close' | 'leave' }
  | { type: 'speed'; speed: Speed }
  | { type: 'coach'; mode: CoachMode }
  | { type: 'saved'; id: string; accepted: boolean | null }

/** `save` porta anche il mazzo di una mano già finita: va all'archivio, mai nello stato di React. */
export type TableReply = TableUpdate | { type: 'closed'; unsaved: number } | { type: 'save'; record: HandRecord }

const scope = self as unknown as { onmessage: (event: MessageEvent<TableCommand>) => void; postMessage(reply: TableReply): void }
const relay = createRelay((record) => scope.postMessage({ type: 'save', record }))
let table: ReturnType<typeof createTable>

scope.onmessage = async ({ data }) => {
  switch (data.type) {
    case 'start':
      table = createTable({
        seed: crypto.randomUUID(),
        seats: data.seats,
        speed: data.speed,
        showProfiles: data.showProfiles,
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
