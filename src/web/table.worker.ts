import type { Action } from '../engine/hand.ts'
import { createTable, type Speed, type TableUpdate } from '../table/controller.ts'

/** Comandi dell'interfaccia. Partita, mazzo e bot vivono solo qui dentro. */
export type TableCommand =
  | { type: 'start'; seats: number; speed: Speed }
  | { type: 'act'; action: Action }
  | { type: 'next' | 'rebuy' | 'finish' }
  | { type: 'speed'; speed: Speed }

const scope = self as unknown as { onmessage: (event: MessageEvent<TableCommand>) => void; postMessage(update: TableUpdate): void }
let table: ReturnType<typeof createTable>

scope.onmessage = async ({ data }) => {
  switch (data.type) {
    case 'start':
      table = createTable({
        seed: crypto.randomUUID(),
        seats: data.seats,
        speed: data.speed,
        emit: (update) => scope.postMessage(update),
        wait: (ms) => new Promise((done) => setTimeout(done, ms)),
        async save(record) {
          const reply = await fetch('/api/hands', {
            method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(record),
          })
          if (!reply.ok) throw new Error(`Salvataggio rifiutato (${reply.status})`)
        },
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
    case 'speed': return table.setSpeed(data.speed)
  }
}
