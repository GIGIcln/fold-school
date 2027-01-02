import type { Advice } from '../coach/advise.ts'
import { contrast, type Verdict } from '../coach/judge.ts'
import { adviceTitle, byTable, decisionText, gradesText, moveText, numbersText, verdictText } from '../coach/text.ts'
import type { PlayerView } from '../engine/view.ts'
import { COACH_MODES, type CoachMode, type CoachNote, type Review, type ReviewItem } from '../table/controller.ts'
import { Text } from './Text.tsx'

/** I numeri del consiglio, sempre insieme alle mani supposte e a che cosa decide: un conto o una regola. */
export function Reasons({ advice, view }: { advice: Advice; view: PlayerView }) {
  const { why, numbers, assumptions, basis, calc, prize } = advice
  const reasons = why.map((line) => <p key={line}><Text>{line}</Text></p>)
  const decides = basis === 'calcolo' ? 'Decide il calcolo.' : 'Decide una regola pratica.'
  const sums = calc.length > 0 && <details><summary>I conti</summary><ul className="calc">{calc.map((line) => <li key={line}>{line}</li>)}</ul></details>
  if (byTable(numbers)) return <>{reasons}<p className="basis">{decides}</p>{sums}</>
  return (
    <>
      {reasons}
      <p className="numbers"><Text>{`${numbersText(numbers, prize)}.`}</Text></p>
      <p className="basis">Mani che suppongo: {assumptions.map(({ seat, percent }) => `${view.seats[seat].id} ${percent < 1 ? 'meno dell’1' : Math.round(percent)}%`).join(', ')}. {decides}</p>
      {sums}
      <details><summary>Perché queste mani</summary>
        <ul>{assumptions.map(({ seat, text }) => <li key={seat}>{text}</li>)}</ul>
        <p className="hint">Sono ipotesi nostre, non misure: se l’avversario gioca altre mani, cambia anche l’equity. Non guardo quanto punta.</p>
      </details>
    </>
  )
}

/** Quando parla, in ogni modalità: si legge finché non ha niente da dire. */
const WHEN: Record<CoachMode, string> = {
  guidata: 'Ti consiglia quando tocca a te.',
  feedback: 'Commenta dopo ogni tua mossa.',
  silenziosa: 'Tace finché giochi. Il riepilogo arriva quando ti alzi.',
}

/** Il coach al tavolo. La zona dei messaggi c'è sempre, anche vuota, perché un lettore di schermo ne annunci i cambiamenti. */
export function CoachPanel({ coach: { advice, comment, contrast: divided }, view, mode, setMode }:
  { coach: CoachNote; view: PlayerView; mode: CoachMode; setMode: (mode: CoachMode) => void }) {
  return (
    <section className="coach">
      <label><h2>Coach</h2>
        <select value={mode} onChange={(event) => setMode(event.target.value as CoachMode)}>{COACH_MODES.map((name) => <option key={name}>{name}</option>)}</select>
      </label>
      {!advice && !comment && !divided && <p className="hint">{WHEN[mode]}</p>}
      <div aria-live="polite">
        {advice && <><h3>{adviceTitle(advice)}</h3><Reasons advice={advice} view={view} /></>}
        {comment && <><h3>Il tuo {comment.played}</h3><p><b>{verdictText(comment.verdict, comment.advice.to)}</b></p><Reasons advice={comment.advice} view={view} /></>}
        {divided && <p><b>{divided}</b></p>}
      </div>
    </section>
  )
}

/** Quando mi alzo dopo aver giocato con il coach in silenzio. */
export function ReviewSummary({ review: { total, good, close, errors, worst, worstPrize } }: { review: Review }) {
  return (
    <section className="opponents">
      <h2>Le tue decisioni</h2>
      <p>{total === 1 ? 'Una decisione' : `${total} decisioni`} con il coach in silenzio: {gradesText(good, close, errors)}.</p>
      {worstPrize.length > 0 && <Worst title="Errori che costano premio, dal più caro:" items={worstPrize} />}
      {worst.length > 0 && <Worst title={worstPrize.length ? 'Gli altri errori, dal più caro in big blind:' : worst.length === errors ? 'Gli errori, dal più costoso:' : `I ${worst.length} più costosi:`} items={worst} />}
      <p className="hint">Le mani intere, con i giudizi, sono in Revisione.</p>
    </section>
  )
}

function Worst({ title, items }: { title: string; items: ReviewItem[] }) {
  return <><p>{title}</p><ul>{items.map((item) => <li key={item.title}><b>{item.title}.</b> {item.text}</li>)}</ul></>
}

/** I giudizi di una mano già giocata, in Revisione. */
export function HandVerdicts({ verdicts, view }: { verdicts: Verdict[]; view: PlayerView }) {
  if (verdicts.length === 0) return null
  const actions = view.log.filter((event) => event.type === 'action')
  const played = ({ street, action, amount, to }: (typeof actions)[number]) => decisionText(street, action === 'call' ? `call ${amount}` : moveText(action, to))
  const divided = contrast(verdicts, view)
  return (
    <section>
      <h3>Il coach</h3>
      <ul>{verdicts.map((verdict) => <li key={verdict.action}><b>{played(actions[verdict.action])}.</b> {verdictText(verdict)}</li>)}</ul>
      {divided && <p><b>{divided}</b></p>}
    </section>
  )
}
