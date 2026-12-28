// SPDX-License-Identifier: GPL-3.0-or-later
// What a training that is over leaves for the log (SPEC 6.7).
import { DURATION_RANGES } from '../duration'
import type { Bundle, HistoryEntry, HistoryExercise, Seconds } from '../model'
import { completedEntries, phases } from '../sequencer/sequencer'
import type { SequencerState } from '../sequencer/sequencer'

const { min, max } = DURATION_RANGES.history
const withinADay = (seconds: number): Seconds => Math.min(Math.max(seconds, min), max)

/**
 * One exercise per entry of the plan, also for those not reached. `countdown` is the one the training ran with (the
 * index of `state` depends on it); the time up to the end must already be counted in `state`.
 */
export function trainingResult(
  bundle: Bundle,
  countdown: Seconds | null,
  state: SequencerState,
  startedAt: string,
  uuid: string,
  aborted: boolean,
): HistoryEntry {
  const exercises = new Map(bundle.exercises.map((exercise) => [exercise.id, exercise]))
  const completed = completedEntries(phases(bundle.plan.entries, exercises, countdown), state)
  const trained: HistoryExercise[] = bundle.plan.entries.map((entry, index) => ({
    id: entry.exercise,
    name: exercises.get(entry.exercise)!.name,
    active: withinADay(Math.floor((state.activeMs[index] ?? 0) / 1000)),
    skipped: !completed.has(index),
  }))
  return {
    uuid,
    startedAt,
    planId: bundle.plan.id,
    planName: bundle.plan.name,
    totalDuration: withinADay(trained.reduce((sum, exercise) => sum + exercise.active, 0)),
    aborted,
    exercises: trained,
  }
}
