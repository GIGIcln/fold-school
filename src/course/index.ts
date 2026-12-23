import { BASI } from './basi.ts'
import type { Exercise, Lesson } from './exercises.ts'
import { LA_MANO } from './la-mano.ts'

export const LESSONS: Lesson[] = [BASI, LA_MANO]

export const allExercises: Exercise[] = LESSONS.flatMap((lesson) => [...lesson.steps.map((step) => step.exercise), ...lesson.quiz])

/** Quello che l'archivio deve conoscere per controllare gli aggiornamenti. */
export const KNOWN = {
  exercises: new Set(allExercises.map((exercise) => exercise.id)),
  steps: Object.fromEntries(LESSONS.map((lesson) => [lesson.id, lesson.steps.length])),
}
