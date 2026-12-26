import type { Action } from '../engine/hand.ts'
import type { PlayerView } from '../engine/view.ts'
import { answerSpot, findSpot, type SpotId } from '../training/spots.ts'

export type TrainingCommand = { type: 'deal'; spot: SpotId; seed: string } | { type: 'answer'; action: Action }
export type TrainingReply = { type: 'spot'; view: PlayerView } | ({ type: 'judged'; view: PlayerView } & ReturnType<typeof answerSpot>)

const scope = self as unknown as { onmessage: (event: MessageEvent<TrainingCommand>) => void; postMessage(reply: TrainingReply): void }
let view: PlayerView

// Cercare una mano può durare quasi un secondo: qui non blocca la pagina. Niente si salva.
scope.onmessage = ({ data }) => {
  if (data.type === 'deal') {
    view = findSpot(data.spot, data.seed)
    scope.postMessage({ type: 'spot', view })
  } else scope.postMessage({ type: 'judged', view, ...answerSpot(view, data.action) })
}
