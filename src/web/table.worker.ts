import type { Action } from '../engine/hand.ts'
import { createTable, type Speed, type TableUpdate } from '../table/controller.ts'

/** Comandi dell'interfaccia. Partita, mazzo e bot vivono solo qui dentro. */
export type TableCommand =
  | { type: 'start'; seats: number; speed: Speed }
  | { type: 'act'; action: Action }
  | { type: 'next' | 'rebuy' | 'finish' | 'close' }
  | { type: 'speed'; speed: Speed }

export type TableReply = TableUpdate | { type: 'closed'; unsaved: number }

const scope = self as unknown as { onmessage: (event: MessageEvent<TableCommand>) => void; postMessage(reply: TableReply): void }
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
          if (import.meta.env.MODE === 'prova') return true
          const reply = await fetch('/api/hands', {
            method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(record), signal: AbortSignal.timeout(5000),
          })
          if (!reply.ok && reply.status !== 400) throw new Error(`Salvataggio non riuscito (${reply.status})`)
          return reply.ok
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
    case 'close': return scope.postMessage({ type: 'closed', unsaved: await table.close() })
    case 'speed': return table.setSpeed(data.speed)
  }
}
