// SPDX-License-Identifier: GPL-3.0-or-later
// What the timer shows of a training (SPEC 6.5).
import { mirrored, RIGHT_HANDED, swappedHands } from '../diagram/mirror'
import type { Handedness } from '../diagram/mirror'
import { clockTime } from '../library/library'
import type { Category, Diagram } from '../model'
import type { Player } from '../sequencer/sequencer'
import type { RunningTraining } from './controller'

export type RunPhase = 'countdown' | 'run' | 'pause'

/** One exercise in the progress bar: as wide as it is long (ms), filled as far as it is done (0 to 1). */
export interface RunSegment { weight: number; done: number }

export interface RunExercise {
  id: string
  name: string
  category: Category
  /** of all players together, as `mm:ss` */
  duration: string
  switch: boolean
  /** already mirrored for left-handed players */
  diagram?: Diagram
  description?: string
}

export interface RunView {
  phase: RunPhase
  planName: string
  /** of the current exercise, from 1; in a pause the one before it */
  number: number
  count: number
  segments: RunSegment[]
  /** the one being played or counted down to; in a pause the one that comes */
  exercise: RunExercise | null
  next: RunExercise | null
  /** who plays or begins; null in a pause */
  player: Player | null
  remaining: string
  /** the length of the whole phase */
  phaseTotal: string
  paused: boolean
  /** of the players themselves at `exercise` */
  leftHanded: Handedness
}

/** A started second counts, so that 00:00 is never seen while time is left. */
export const remainingTime = (millis: number): string => clockTime(Math.floor((millis + 999) / 1000))

/** `leftHanded` by exercise id. Once the training is over this shows the end of its last phase. */
export function runView(
  training: RunningTraining,
  leftHanded: ReadonlyMap<string, Handedness> = new Map(),
): RunView {
  const { state, bundle, phases } = training
  const { plan } = bundle
  const exercises = new Map(bundle.exercises.map((e) => [e.id, e]))
  const exercise = (index: number, rolesChanged = false): RunExercise | null => {
    const entry = plan.entries[index]
    if (!entry) return null
    const found = exercises.get(entry.exercise)!
    const switches = entry.playerSwitch ?? found.playerSwitch
    const hands = leftHanded.get(found.id) ?? RIGHT_HANDED
    const view: RunExercise = {
      id: found.id,
      name: found.name,
      category: found.category,
      duration: clockTime((entry.duration ?? found.duration) * (switches ? 2 : 1)),
      switch: switches,
    }
    if (found.diagram) view.diagram = mirrored(found.diagram, rolesChanged ? swappedHands(hands) : hands)
    if (found.description !== undefined) view.description = found.description
    return view
  }
  const phase = phases[Math.min(state.index, phases.length - 1)]!
  const pause = phase.type === 'pause'
  // How far each exercise is: its played phases against all of them.
  const segments = plan.entries.map((_, entry) => {
    let weight = 0
    let done = 0
    phases.forEach((run, index) => {
      if (run.entry !== entry || run.type !== 'run') return
      weight += run.durationMs
      if (index < state.index) done += run.durationMs
      else if (index === state.index) done += state.elapsedMs
    })
    return { weight, done: weight === 0 ? 0 : done / weight }
  })
  const shown = plan.entries[pause ? phase.entry + 1 : phase.entry]
  return {
    phase: phase.type,
    planName: plan.name,
    number: phase.entry + 1,
    count: plan.entries.length,
    segments,
    exercise: exercise(pause ? phase.entry + 1 : phase.entry, phase.type === 'run' && phase.player === 'B'),
    next: pause ? null : exercise(phase.entry + 1),
    player: phase.type === 'run' ? phase.player : phase.type === 'countdown' ? 'A' : null,
    remaining: remainingTime(state.remainingMs),
    phaseTotal: clockTime(Math.floor(phase.durationMs / 1000)),
    paused: state.paused,
    leftHanded: (shown && leftHanded.get(shown.exercise)) ?? RIGHT_HANDED,
  }
}
