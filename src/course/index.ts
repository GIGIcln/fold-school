import { AVVERSARI } from './avversari.ts'
import { BASI } from './basi.ts'
import { CASINO } from './casino.ts'
import type { Exercise, Lesson } from './exercises.ts'
import { LA_MANO } from './la-mano.ts'
import { MATEMATICA } from './matematica.ts'
import { POSTFLOP } from './postflop.ts'
import { PREFLOP } from './preflop.ts'
import { SOLDI } from './soldi.ts'
import { TORNEI } from './tornei.ts'

export const LESSONS: Lesson[] = [BASI, LA_MANO, MATEMATICA, PREFLOP, POSTFLOP, AVVERSARI, CASINO, SOLDI, TORNEI]

export const allExercises: Exercise[] = LESSONS.flatMap((lesson) => [...lesson.steps.map((step) => step.exercise), ...lesson.quiz])

/** Quello che l'archivio deve conoscere per controllare gli aggiornamenti. */
export const KNOWN = {
  exercises: new Set(allExercises.map((exercise) => exercise.id)),
  steps: Object.fromEntries(LESSONS.map((lesson) => [lesson.id, lesson.steps.length])),
}
