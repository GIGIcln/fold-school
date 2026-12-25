import { useEffect, useRef, useState } from 'react'
import { PROFILE_IDS, PROFILES, STATION_ENTERS_AT_9 } from '../bots/profiles.ts'
import { eventLine, madeHand, resultLines } from '../cli/testo.ts'
import { describe, evaluate } from '../engine/evaluator.ts'
import type { Action } from '../engine/hand.ts'
import type { PlayerView } from '../engine/view.ts'
import type { Settings } from '../data/progress.ts'
import type { CoachMode, Speed } from '../table/controller.ts'
import { betSizes, moveFacts } from '../table/facts.ts'
import { fewHands, rate, ratesText } from '../table/observe.ts'
import { BLINDS, BUY_IN, RAKE } from '../table/session.ts'
import { CoachPanel, ReviewSummary } from './CoachPanel.tsx'
import { Felt } from './Felt.tsx'
import { StepTitle } from './StepTitle.tsx'
import { Text } from './Text.tsx'
import type { Table, TableState } from './useTable.ts'

const SPEEDS: Speed[] = ['lenta', 'normale', 'veloce']
export const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0')

interface PlayProps {
  table: Table
  settings: Settings
  saveSettings: (changed: Partial<Settings>) => void
}

export function PlayPage({ table, settings, saveSettings }: PlayProps) {
  if (!table.state) return <SitDown table={table} settings={settings} saveSettings={saveSettings} />
  const { view, handNumber, sessionNet, rakePaid } = table.state
  return (
    <div className="play">
      <section>
        <header className="bar">
          <StepTitle key={handNumber} as="h1">Mano {handNumber}</StepTitle>
          <p>In questa sessione: <b>{signed(sessionNet)}</b> fiches{rakePaid > 0 && `, rake già tolto: ${rakePaid}`}</p>
          <label>Velocità{' '}
            <select value={settings.speed} onChange={(event) => {
              const speed = event.target.value as Speed
              saveSettings({ speed })
              table.send({ type: 'speed', speed })
            }}>{SPEEDS.map((speed) => <option key={speed}>{speed}</option>)}</select>
          </label>
          <button type="button" className="quiet" disabled={table.leaving === 'attesa'} onClick={table.leave}>{table.leaving === 'attesa' ? 'Salvo…' : 'Alzati dal tavolo'}</button>
        </header>
        <Felt view={view} positions live />
        {table.leaving === 'bloccato' ? (
          <p className="notice" role="alert">{table.unsaved === 1 ? 'Una mano finita non è ancora salvata: se ti alzi ora la perdi' : `${table.unsaved} mani finite non sono ancora salvate: se ti alzi ora le perdi`}. Controlla lo spazio sul disco, poi riprova.{' '}
            <button type="button" onClick={table.leave}>Riprova</button>{' '}
            <button type="button" className="quiet" onClick={table.leaveNow}>Alzati lo stesso</button></p>
        ) : table.unsaved > 0 && <p className="notice" role="alert">{table.unsaved === 1 ? 'Una mano non è stata salvata' : `${table.unsaved} mani non sono state salvate`}. Controlla lo spazio sul disco: riprovo alla fine della prossima mano.</p>}
        {table.refused && <p className="notice" role="alert">Una mano non è stata accettata per un errore di Fold School e non comparirà in Revisione.</p>}
        {table.error && <p className="notice" role="alert">{table.error}</p>}
        <Controls key={view.log.length} table={table} view={view} />
      </section>
      <SidePanel state={table.state} mode={settings.coach} setMode={(coach) => {
        saveSettings({ coach })
        table.send({ type: 'coach', mode: coach })
      }} />
    </div>
  )
}

function SitDown({ table, settings, saveSettings }: PlayProps) {
  return (
    <div className="column">
      <header className="placard">
        <h1>Tavolo</h1>
        <p>Cash game, bui {BLINDS.smallBlind}/{BLINDS.bigBlind}, {BUY_IN} fiches finte a testa.</p>
      </header>
      <p><Text>{`Come in un casinò, la sala trattiene il [[rake]]: il ${RAKE.percent}% del piatto, al massimo ${RAKE.cap} fiches, solo se si vede il flop.`}</Text></p>
      {table.opponents && (
        <section className="opponents">
          <StepTitle>Contro chi hai giocato</StepTitle>
          <ul>{table.opponents.map(({ id, profile, seen }) => <li key={id}><b>{id}: {PROFILES[profile].name}.</b> {ratesText(seen)}</li>)}</ul>
          {fewHands(table.opponents.map(({ seen }) => seen)) && <p className="hint">{fewHands(table.opponents.map(({ seen }) => seen))}</p>}
        </section>
      )}
      {table.review && <ReviewSummary review={table.review} />}
      <fieldset>
        <legend>Quanti posti, compreso il tuo?</legend>
        <div className="choices">
          {[2, 3, 4, 5, 6, 7, 8, 9].map((seats) => (
            <button key={seats} type="button" aria-pressed={settings.seats === seats} onClick={() => saveSettings({ seats })}>{seats}</button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>A che velocità giocano i bot?</legend>
        <div className="choices">
          {SPEEDS.map((speed) => (
            <button key={speed} type="button" aria-pressed={settings.speed === speed} onClick={() => saveSettings({ speed })}>{speed}</button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>Mostra i profili?</legend>
        <div className="choices">
          {[true, false].map((showProfiles) => (
            <button key={String(showProfiles)} type="button" aria-pressed={settings.showProfiles === showProfiles} onClick={() => saveSettings({ showProfiles })}>{showProfiles ? 'Sì' : 'No, li indovino'}</button>
          ))}
        </div>
        <p className="hint">Sono i quattro modi di giocare descritti qui sotto. Se li nascondi, vedi solo quanto spesso ognuno entra e rilancia. Scopri chi erano quando ti alzi.</p>
      </fieldset>
      {table.error && <p className="notice" role="alert">Il tavolo non si apre. Riprova; se succede ancora, chiudi e riapri Fold School.</p>}
      <button type="button" className="primary" onClick={() => table.sit(settings.seats, settings.speed, settings.showProfiles, settings.coach)}>Siediti al tavolo</button>
      <section className="opponents">
        <h2>I quattro profili</h2>
        <p>I bot vedono solo le loro carte e quelle comuni, come te. Ognuno gioca in uno di quattro modi, che cambia a ogni sessione: il nome non dice quale. Le percentuali dicono in quante mani mette fiches per scelta, e in quante rilancia, prima del flop.</p>
        <Profiles />
      </section>
    </div>
  )
}

/** I quattro profili con i loro intervalli: prima di sedersi e, da aprire, durante la mano. */
function Profiles() {
  return (
    <>
      <ul>
        {PROFILE_IDS.map((id, i) => {
          const { name, enters, raises, after } = PROFILES[id]
          return <li key={id}><b><Text>{id === 'station' ? `[[calling station|${name}]]` : name}</Text></b>: entra {enters[0]}-{enters[1]}%, rilancia {raises[0]}-{raises[1]}%. <Text>{`Dopo il ${i === 0 ? '[[flop]]' : 'flop'} ${after}.`}</Text></li>
        })}
      </ul>
      <p>Sono caricature, non statistiche di giocatori veri: gli intervalli li abbiamo scelti noi per renderli riconoscibili. Valgono in 6 posti, se non rilanci quasi ogni mano. In 9 posti tutti entrano circa un terzo in meno: una calling station {STATION_ENTERS_AT_9} mani su 100. Con meno di 6 giocatori entrano di più.</p>
    </>
  )
}

/** Le mosse. Chi la usa le dà una `key` che cambia a ogni mossa, così l'importo riparte dal minimo. */
function Controls({ table, view }: { table: Table; view: PlayerView }) {
  const { legal } = view
  const raise = legal?.raise
  const [amount, setAmount] = useState(String(raise?.min ?? ''))
  const field = useRef<HTMLInputElement>(null)
  const me = view.seats[view.seat]
  const to = Number(amount)
  const validAmount = raise && /^\d+$/.test(amount) && to >= raise.min && to <= raise.max
  const broke = view.result !== null && me.stack === 0

  const act = (action: Action) => { if (!table.waiting) table.request({ type: 'act', action }) }
  const goOn = () => { if (!table.waiting) table.request({ type: broke ? 'rebuy' : 'next' }) }
  const fold = () => act({ type: 'fold' })
  const stay = () => act({ type: legal!.canCheck ? 'check' : 'call' })
  const increase = () => { if (raise && validAmount) act({ type: raise.type, to }) }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.repeat || event.target instanceof HTMLSelectElement) return
      if (event.target instanceof HTMLInputElement) return
      const key = event.key.toLowerCase()
      if (legal && key === 'f' && !legal.canCheck) fold()
      else if (legal && key === 'c') stay()
      else if (raise && key === 'r') field.current?.select()
      else if (view.result && key === 'n') goOn()
      else return
      event.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (view.result) {
    return (
      <div className="controls">
        {broke && <p>Hai finito le fiches. Puoi ricomprarne {BUY_IN} o alzarti dal tavolo.</p>}
        <button type="button" className="primary" disabled={table.waiting} onClick={goOn}>{broke ? `Ricompra ${BUY_IN} fiches` : 'Prossima mano'} <kbd>N</kbd></button>
      </div>
    )
  }
  if (!legal) {
    const out = me.folded || me.allIn
    return (
      <div className="controls">
        <p>{me.folded ? 'Hai fatto fold. ' : me.allIn ? 'Sei all-in: non devi più decidere niente. ' : ''}{view.toAct !== null ? `Tocca a ${view.seats[view.toAct].id}.` : ''}</p>
        {out && <button type="button" className="quiet" onClick={() => table.send({ type: 'finish' })}>Vai alla fine della mano</button>}
      </div>
    )
  }
  return (
    <div className="controls">
      <div className="moves">
        {!legal.canCheck && <button type="button" disabled={table.waiting} onClick={fold}>Fold <kbd>F</kbd></button>}
        <button type="button" disabled={table.waiting} onClick={stay}>{legal.canCheck ? 'Check' : `Call ${legal.callAmount}`} <kbd>C</kbd></button>
        {raise && (
          <form onSubmit={(event) => { event.preventDefault(); increase() }}>
            <button type="submit" disabled={table.waiting || !validAmount}>{raise.type === 'bet' ? 'Bet' : 'Raise a'} {validAmount ? to : ''}{to === raise.max ? ' (all-in)' : ''}</button>
            <input ref={field} inputMode="numeric" autoComplete="off" value={amount} onChange={(event) => setAmount(event.target.value.trim())}
              aria-label={`Importo, da ${raise.min} a ${raise.max}`} aria-invalid={!validAmount} />
            <kbd>R</kbd>
          </form>
        )}
      </div>
      {raise && (
        <div className="choices">
          {betSizes(view).map(({ label, to: size }) => (
            <button key={label} type="button" aria-pressed={to === size} onClick={() => setAmount(String(size))}>{label} <b>{size}</b></button>
          ))}
        </div>
      )}
      {raise && !validAmount && <p role="alert">Scrivi un numero intero da {raise.min} a {raise.max}.</p>}
    </div>
  )
}

function SidePanel({ state: { view, seen, profiles, coach }, mode, setMode }: { state: TableState; mode: CoachMode; setMode: (mode: CoachMode) => void }) {
  const me = view.seats[view.seat]
  const log = useRef<HTMLOListElement>(null)
  useEffect(() => { log.current?.scrollTo(0, log.current.scrollHeight) }, [view.log.length, view.result])
  const point = view.board.length ? madeHand(me.hole!, view.board) : describe(evaluate(me.hole!))
  const folded = me.folded
  const { hands } = seen[view.seat] // le stesse per tutti

  return (
    <aside className="panel">
      <section>
        <h2>Il tuo punto</h2>
        <p>{folded ? 'Hai lasciato la mano.' : `${point[0].toUpperCase()}${point.slice(1)}.`}</p>
      </section>
      {/* Sempre presente, anche vuota: un lettore di schermo annuncia solo ciò che cambia in una zona che c'era già. */}
      <section aria-live="polite">
        {view.result ? (
          <>
            <h2>Com’è finita</h2>
            {resultLines(view).map((line) => <p key={line}>{line}.</p>)}
          </>
        ) : view.legal && (
          <>
            <h2>Tocca a te</h2>
            <ul>{moveFacts(view).map((fact) => <li key={fact}>{fact}</li>)}</ul>
          </>
        )}
      </section>
      <CoachPanel coach={coach} view={view} mode={mode} setMode={setMode} />
      <section>
        <h2>Avversari</h2>
        <table className="rates">
          <caption>{hands === 0 ? 'Nessuna mano finita.' : `Quante volte entrano e rilanciano, su ${hands === 1 ? 'una mano' : `${hands} mani`}.`}</caption>
          <thead><tr><td /><th scope="col">Entra</th><th scope="col">Rilancia</th></tr></thead>
          <tbody>
            {view.seats.map(({ id }, seat) => seat !== view.seat && (
              <tr key={id}>
                <th scope="row">{id}{profiles && <span>, {PROFILES[profiles[seat]!].name.toLowerCase()}</span>}</th>
                <td>{rate(seen[seat].entered, hands)}</td><td>{rate(seen[seat].raised, hands)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="hint">{fewHands(seen)} {profiles ? 'Sono caricature, non giocatori veri.' : 'I profili sono nascosti: li scopri quando ti alzi.'}</p>
        <details><summary>I quattro profili</summary><Profiles /></details>
      </section>
      <section>
        <h2>Svolgimento</h2>
        <HandLog view={view} listRef={log} />
      </section>
    </aside>
  )
}

export function HandLog({ view, listRef }: { view: PlayerView; listRef?: React.Ref<HTMLOListElement> }) {
  return (
    <ol className="log" ref={listRef}>
      {view.log.map((event, i) => <li key={i} className={event.type === 'street' ? 'street' : undefined}>{eventLine(event, view).trim()}</li>)}
    </ol>
  )
}
