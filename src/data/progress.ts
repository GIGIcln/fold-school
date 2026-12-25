import type { Speed } from '../table/controller.ts'

export const QUIZ_SIZE = 10
export const QUIZ_PASS = 8

export interface LessonProgress {
  /** Ultimo passo aperto, per riprendere da lì. */
  step: number
  best: number | null
  passedAt: string | null
}

export interface Settings {
  seats: number
  speed: Speed
  /** Manca nei file di v0.2.0: lo aggiunge `withDefaults`. */
  showProfiles: boolean
}

export interface Progress {
  /** Solo le lezioni già aperte: le altre mancano. */
  lessons: Record<string, LessonProgress>
  /** Esercizi da ripassare, con i giorni in cui la risposta è stata giusta dopo l'ultimo sbaglio. */
  review: Record<string, string[]>
  settings: Settings
}

export type Update =
  | { type: 'step'; lesson: string; step: number }
  | { type: 'answer'; exercise: string; correct: boolean }
  | { type: 'quiz'; lesson: string; score: number }
  /** Solo le impostazioni cambiate: le altre restano quelle salvate. */
  | { type: 'settings'; settings: Partial<Settings> }

const SPEEDS: Speed[] = ['lenta', 'normale', 'veloce']
/** Risposte giuste, in giorni diversi, per uscire dal ripasso. */
const DAYS_TO_CLEAR = 2

export const emptyProgress = (): Progress => ({ lessons: {}, review: {}, settings: { seats: 6, speed: 'normale', showProfiles: true } })
/** Le scelte nate dopo il file prendono il valore predefinito. */
export const withDefaults = (progress: Progress): Progress => ({ ...progress, settings: { ...emptyProgress().settings, ...progress.settings } })
export const NEW_LESSON: LessonProgress = { step: 0, best: null, passedAt: null }

const localDay = (date: Date) =>
  [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((n) => String(n).padStart(2, '0')).join('-')

export function applyUpdate(progress: Progress, update: Update, now: Date): Progress {
  const { lessons, review } = progress
  switch (update.type) {
    case 'settings':
      return { ...progress, settings: { ...progress.settings, ...update.settings } }
    case 'step':
      return { ...progress, lessons: { ...lessons, [update.lesson]: { ...NEW_LESSON, ...lessons[update.lesson], step: update.step } } }
    case 'quiz': {
      const lesson = lessons[update.lesson] ?? NEW_LESSON
      const passedAt = lesson.passedAt ?? (update.score >= QUIZ_PASS ? now.toISOString() : null)
      return {
        ...progress,
        lessons: { ...lessons, [update.lesson]: { ...lesson, best: Math.max(lesson.best ?? 0, update.score), passedAt } },
      }
    }
    case 'answer': {
      const { [update.exercise]: days, ...others } = review
      if (!update.correct) return { ...progress, review: { ...others, [update.exercise]: [] } }
      const today = localDay(now)
      if (!days || days.includes(today)) return progress
      const cleared = days.length + 1 >= DAYS_TO_CLEAR
      return { ...progress, review: cleared ? others : { ...others, [update.exercise]: [...days, today] } }
    }
  }
}

/** Esercizi da ripassare oggi: quelli già azzeccati oggi tornano un altro giorno. */
export const dueToday = ({ review }: Progress, now: Date): string[] =>
  Object.keys(review).filter((id) => !review[id].includes(localDay(now)))

type Fields = Record<string, unknown>
const isObject = (value: unknown): value is Fields => typeof value === 'object' && value !== null && !Array.isArray(value)
const isInt = (value: unknown, min: number, max: number): value is number =>
  Number.isInteger(value) && (value as number) >= min && (value as number) <= max
const isSeats = (value: unknown): value is number => isInt(value, 2, 9)
const isSpeed = (value: unknown): value is Speed => SPEEDS.includes(value as Speed)
const isSettings = (value: unknown): value is Settings => isObject(value) && isSeats(value.seats) && isSpeed(value.speed)
  && (value.showProfiles === undefined || typeof value.showProfiles === 'boolean')

/** Le impostazioni valide tra quelle arrivate; null se una è sbagliata o non ce n'è nessuna. */
function parseSettings(value: unknown): Partial<Settings> | null {
  if (!isObject(value)) return null
  const { seats, speed, showProfiles } = value
  if ((seats !== undefined && !isSeats(seats)) || (speed !== undefined && !isSpeed(speed))) return null
  if (showProfiles !== undefined && typeof showProfiles !== 'boolean') return null
  const changed = {
    ...(seats !== undefined && { seats }), ...(speed !== undefined && { speed }), ...(showProfiles !== undefined && { showProfiles }),
  }
  return Object.keys(changed).length ? changed : null
}

/** Controlla un aggiornamento prima di salvarlo. */
export function parseUpdate(value: unknown, known: { exercises: Set<string>; steps: Record<string, number> }): Update {
  if (isObject(value)) {
    const { type, lesson, step, exercise, correct, score, settings } = value
    const isLesson = typeof lesson === 'string' && Object.hasOwn(known.steps, lesson)
    if (type === 'step' && isLesson && isInt(step, 0, known.steps[lesson])) return { type, lesson, step }
    if (type === 'quiz' && isLesson && isInt(score, 0, QUIZ_SIZE)) return { type, lesson, score }
    if (type === 'answer' && typeof exercise === 'string' && known.exercises.has(exercise) && typeof correct === 'boolean') {
      return { type, exercise, correct }
    }
    const changed = type === 'settings' && parseSettings(settings)
    if (changed) return { type: 'settings', settings: changed }
  }
  throw new Error('Aggiornamento non valido')
}

export function isProgress(value: unknown): value is Progress {
  return isObject(value) && isSettings(value.settings) && isObject(value.lessons) && isObject(value.review)
    && Object.values(value.lessons).every((l) => isObject(l) && isInt(l.step, 0, 1000)
      && (l.best === null || isInt(l.best, 0, QUIZ_SIZE)) && (l.passedAt === null || typeof l.passedAt === 'string'))
    && Object.values(value.review).every((days) => Array.isArray(days) && days.every((day) => typeof day === 'string'))
}
