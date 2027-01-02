import type { HandRecord } from './session.ts'
import type { SavedTournament } from './tournament.ts'

/** Dal worker non si arriva ai file: la mano finita, con lo stato del torneo, si affida alla pagina e si aspetta la sua risposta. */
export function createRelay(ask: (record: HandRecord, tournament?: SavedTournament | null) => void) {
  const waiting = new Map<string, PromiseWithResolvers<boolean>>()
  return {
    save(record: HandRecord, tournament?: SavedTournament | null): Promise<boolean> {
      const answer = Promise.withResolvers<boolean>()
      waiting.set(record.id, answer)
      ask(record, tournament)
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
