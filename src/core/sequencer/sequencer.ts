// SPDX-License-Identifier: GPL-3.0-or-later
// The phases of a training and the walk through them (SPEC 6.5).
import type { Exercise, PlanEntry, Seconds } from '../model'

export type Player = 'A' | 'B'

/** One stretch of time of a training. `entry` is the index in the plan; a pause follows its entry. */
export type Phase =
  | { type: 'countdown'; entry: number; durationMs: number }
  | { type: 'run'; entry: number; durationMs: number; player: Player }
  | { type: 'pause'; entry: number; durationMs: number }

/** What can be heard (SPEC 6.5), and `phaseStarted` for every change of phase. */
export type TrainingEvent =
  | 'phaseStarted'
  | 'countdownBeep'
  | 'runStarted'
  | 'warning'
  | 'playerSwitched'
  | 'exerciseEnded'
  | 'planFinished'

/** `at` is the time of the monotonic clock at which the event was due, not the time of the call. */
export interface TimedEvent { event: TrainingEvent; at: number }

export interface SequencerState {
  /** of the current phase; the number of phases once finished */
  index: number
  elapsedMs: number
  remainingMs: number
  paused: boolean
  finished: boolean
  /** played time per entry of the plan */
  activeMs: number[]
  /** entries of which a part was skipped */
  skipped: number[]
}

// No warning in a phase of this length or less.
const WARNING_MS = 10_000
const BEEPS = 3

/** The phases of a plan. Every exercise of the plan must be there; `countdown` is null if it is turned off. */
export function phases(
  entries: readonly PlanEntry[],
  exercises: ReadonlyMap<string, Exercise>,
  countdown: Seconds | null,
): Phase[] {
  const result: Phase[] = []
  entries.forEach((entry, index) => {
    const exercise = exercises.get(entry.exercise)
    if (!exercise) throw new Error('missing exercise')
    const durationMs = (entry.duration ?? exercise.duration) * 1000
    if (countdown !== null) result.push({ type: 'countdown', entry: index, durationMs: countdown * 1000 })
    result.push({ type: 'run', entry: index, durationMs, player: 'A' })
    if (entry.playerSwitch ?? exercise.playerSwitch) {
      result.push({ type: 'run', entry: index, durationMs, player: 'B' })
    }
    if (entry.pauseAfter !== undefined && index < entries.length - 1) {
      result.push({ type: 'pause', entry: index, durationMs: entry.pauseAfter * 1000 })
    }
  })
  return result
}

/**
 * Entries of which every run phase ran to its end without skipping (SPEC 6.7). A saved state is enough, but `list`
 * must be the phases it was made with.
 */
export function completedEntries(list: readonly Phase[], state: SequencerState): Set<number> {
  const complete = new Map<number, boolean>()
  list.forEach((phase, index) => {
    if (phase.type !== 'run') return
    complete.set(phase.entry, (complete.get(phase.entry) ?? true) && index < state.index)
  })
  const done = [...complete].filter(([entry, ran]) => ran && !state.skipped.includes(entry))
  return new Set(done.map(([entry]) => entry))
}

/**
 * Walks through the phases of a training. It has no clock of its own: every call gets the time of a monotonic clock
 * in milliseconds. Fractions are dropped.
 */
export class Sequencer {
  private index: number
  private elapsed: number
  private paused: boolean
  private readonly active: number[]
  private readonly skipped: Set<number>
  /** Time of the last call; time since then is not counted yet. */
  private last = 0

  /** With `restore` the training waits, paused, where it was. */
  constructor(
    readonly phases: readonly Phase[],
    private readonly warning: boolean,
    restore?: SequencerState,
  ) {
    this.index = clamp(restore?.index ?? 0, phases.length)
    this.elapsed = clamp(restore?.elapsedMs ?? 0, phases[this.index]?.durationMs ?? 0)
    this.paused = restore !== undefined
    const entries = phases.reduce((count, phase) => Math.max(count, phase.entry + 1), 0)
    this.active = Array.from({ length: entries }, (_, entry) => restore?.activeMs[entry] ?? 0)
    this.skipped = new Set(restore?.skipped)
  }

  get phase(): Phase | undefined {
    return this.phases[this.index]
  }

  get state(): SequencerState {
    const phase = this.phase
    return {
      index: this.index,
      elapsedMs: this.elapsed,
      remainingMs: phase ? phase.durationMs - this.elapsed : 0,
      paused: this.paused,
      finished: this.index >= this.phases.length,
      activeMs: [...this.active],
      skipped: [...this.skipped],
    }
  }

  /** Number of entries whose exercise was played to its end without skipping. */
  completedEntries(): number {
    return completedEntries(this.phases, this.state).size
  }

  start(now: number): TimedEvent[] {
    this.last = Math.floor(now)
    const events: TimedEvent[] = []
    this.enter(events, this.last)
    return events
  }

  /** A late call may cross several phases; `at` of the events tells which of them are stale. */
  tick(now: number): TimedEvent[] {
    const time = Math.floor(now)
    let passed = Math.max(0, time - this.last)
    let at = time - passed
    this.last = time
    if (this.paused) return []
    const events: TimedEvent[] = []
    for (let current = this.phase; current; current = this.phase) {
      const step = Math.min(passed, current.durationMs - this.elapsed)
      this.sounds(current, this.elapsed, this.elapsed + step, at, events)
      this.elapsed += step
      passed -= step
      at += step
      if (current.type === 'run') this.active[current.entry] = (this.active[current.entry] ?? 0) + step
      if (this.elapsed < current.durationMs) break
      this.index++
      this.elapsed = 0
      this.end(current, events, at)
      this.enter(events, at)
    }
    return events
  }

  /** The events that will be due after the last call and up to `until`, without changing anything. */
  upcoming(until: number): TimedEvent[] {
    if (this.paused || !this.phase) return []
    const copy = new Sequencer(this.phases, this.warning, this.state)
    copy.paused = false
    copy.last = this.last
    return copy.tick(until)
  }

  pause(now: number): TimedEvent[] {
    const events = this.tick(now)
    this.paused = true
    return events
  }

  /** Does nothing while the time runs already, so that no time gets lost. */
  resume(now: number): void {
    if (!this.paused) return
    this.last = Math.floor(now)
    this.paused = false
  }

  /** Ends the current phase at once. While paused nothing sounds and the next phase waits. */
  skip(now: number): TimedEvent[] {
    const events = this.tick(now)
    const current = this.phase
    if (!current) return events
    if (current.type === 'run') this.skipped.add(current.entry)
    this.index++
    this.elapsed = 0
    const next: TimedEvent[] = []
    this.enter(next, Math.floor(now))
    events.push(...(this.paused ? next.filter((e) => e.event === 'planFinished') : next))
    return events
  }

  restartPhase(now: number): TimedEvent[] {
    const events = this.tick(now)
    if (!this.phase) return events
    this.elapsed = 0
    if (!this.paused) this.enter(events, Math.floor(now))
    return events
  }

  /** The sounds within a phase, for the time after `from` up to and including `to`; `at` is the time of `from`. */
  private sounds(phase: Phase, from: number, to: number, at: number, events: TimedEvent[]): void {
    const emit = (offset: number, event: TrainingEvent) => {
      if (offset > from && offset <= to) events.push({ event, at: at + offset - from })
    }
    if (phase.type === 'countdown') {
      for (let left = BEEPS; left >= 1; left--) {
        const offset = phase.durationMs - left * 1000
        if (offset > 0) emit(offset, 'countdownBeep')
      }
    } else if (phase.type === 'run' && this.warning && phase.durationMs > WARNING_MS) {
      emit(phase.durationMs - WARNING_MS, 'warning')
    }
  }

  /** The end of an exercise; a change of player is not one. */
  private end(done: Phase, events: TimedEvent[], at: number): void {
    const next = this.phase
    if (done.type !== 'run' || !next) return
    if (next.entry !== done.entry || next.type === 'pause') events.push({ event: 'exerciseEnded', at })
  }

  private enter(events: TimedEvent[], at: number): void {
    const next = this.phase
    if (!next) {
      events.push({ event: 'planFinished', at })
      return
    }
    events.push({ event: 'phaseStarted', at })
    if (next.type === 'run') {
      events.push({ event: next.player === 'B' ? 'playerSwitched' : 'runStarted', at })
    } else if (next.type === 'countdown' && next.durationMs <= BEEPS * 1000) {
      // A countdown of 3 s or less begins with its first beep.
      events.push({ event: 'countdownBeep', at })
    }
  }
}

function clamp(value: number, max: number): number {
  return Math.min(Math.max(value, 0), max)
}
