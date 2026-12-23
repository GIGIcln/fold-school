import type { HandRecord } from './session.ts'

/** Dal worker non si arriva ai file: la mano finita si affida alla pagina e si aspetta la sua risposta. */
export function createRelay(ask: (record: HandRecord) => void) {
  const waiting = new Map<string, PromiseWithResolvers<boolean>>()
  return {
    save(record: HandRecord): Promise<boolean> {
      const answer = Promise.withResolvers<boolean>()
      waiting.set(record.id, answer)
      ask(record)
      return answer.promise
    },
    /** Null se la scrittura è fallita e conviene riprovare. */
    saved(id: string, accepted: boolean | null) {
      if (accepted === null) waiting.get(id)?.reject(new Error('Mano non salvata'))
      else waiting.get(id)?.resolve(accepted)
      waiting.delete(id)
    },
  }
}
