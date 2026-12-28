// SPDX-License-Identifier: GPL-3.0-or-later
// What happens with a running training, without anything of the browser in it (SPEC 6.5, 11.3).
import { toneOf } from '../audio/tones'
import type { Sounds, Tone } from '../audio/tones'
import type { Bundle, History, Seconds } from '../model'
import { trainingResult } from '../history/trainingResult'
import { phases, Sequencer } from '../sequencer/sequencer'
import type { Phase, SequencerState, TimedEvent } from '../sequencer/sequencer'
import { timestampOf } from '../timestamp'

const SAVE_EVERY_MS = 5000
/** A sound that is this late is not played any more. */
export const LATE_TOLERANCE_MS = 500

/** The settings that count for one training. */
export interface TrainingOptions { countdown: Seconds | null; warning: boolean; sounds: Sounds }

/** `bundle` holds the plan and all of its exercises; `startedAt` in the notation of SPEC 5.3. */
export interface TrainingRequest {
  bundle: Bundle
  options: TrainingOptions
  startedAt: string
  restore?: SequencerState
}

/** The training as the screens see it. */
export interface RunningTraining { bundle: Bundle; phases: readonly Phase[]; state: SequencerState }

/** A training as it is kept for after a reload. */
export interface Snapshot { bundle: Bundle; options: TrainingOptions; startedAt: string; state: SequencerState }

/** A sound and the monotonic time at which it is due; the pair identifies it. */
export interface ScheduledTone { tone: Tone; at: number }

export interface TrainingDeps {
  /** monotonic, in milliseconds */
  clock: () => number
  wallClock: () => Date
  uuid: () => string
  play: (tone: ScheduledTone) => void
  /** drop the sounds that are scheduled for later */
  silence: () => void
  /** whether the time runs (for the wake lock) */
  running: (running: boolean) => void
  publish: (training: RunningTraining) => void
  save: (snapshot: Snapshot) => void
  /** the result, once; nothing is saved after it */
  finish: (history: History) => void
}

/** The result of a training that ends like this (SPEC 6.7), as it is kept until the user saves it. */
export function finishSnapshot(snapshot: Snapshot, aborted: boolean, uuid: string, endedAt: Date): History {
  const { bundle, options, state, startedAt } = snapshot
  return {
    kind: 'history',
    exportedAt: timestampOf(endedAt),
    entries: [trainingResult(bundle, options.countdown, state, startedAt, uuid, aborted)],
  }
}

export const restoredRequest = ({ bundle, options, startedAt, state }: Snapshot): TrainingRequest =>
  ({ bundle, options, startedAt, restore: state })

const toTones = (events: readonly TimedEvent[]): ScheduledTone[] =>
  events.flatMap(({ event, at }) => {
    const tone = toneOf(event)
    return tone ? [{ tone, at }] : []
  })

export class TrainingController {
  private readonly sequencer: Sequencer
  private savedAt = 0
  private wasRunning = false
  private over = false

  constructor(private readonly request: TrainingRequest, private readonly deps: TrainingDeps) {
    const exercises = new Map(request.bundle.exercises.map((e) => [e.id, e]))
    const list = phases(request.bundle.plan.entries, exercises, request.options.countdown)
    this.sequencer = new Sequencer(list, request.options.warning, request.restore)
  }

  get finished(): boolean {
    return this.over
  }

  /** A restored training waits, paused, without a sound. */
  start(): void {
    this.act(() => (this.request.restore ? [] : this.sequencer.start(this.deps.clock())))
  }

  pause(): void {
    this.command(() => this.sequencer.pause(this.deps.clock()))
  }

  resume(): void {
    this.act(() => {
      this.sequencer.resume(this.deps.clock())
      return []
    })
  }

  skip(): void {
    this.command(() => this.sequencer.skip(this.deps.clock()))
  }

  restartPhase(): void {
    this.command(() => this.sequencer.restartPhase(this.deps.clock()))
  }

  tick(): void {
    if (this.over) return
    const events = this.sequencer.tick(this.deps.clock())
    this.after(events, events.some((e) => e.event === 'phaseStarted' || e.event === 'planFinished'))
  }

  /** The user ends the training. The time since the last tick still counts, but nothing sounds any more. */
  stop(): void {
    if (this.over) return
    const events = this.sequencer.tick(this.deps.clock())
    if (this.sequencer.state.finished) return this.after(events, true)
    this.deps.silence()
    this.setRunning(false)
    this.conclude(true)
  }

  /** The sounds due within the next `horizonMs`, for scheduling them ahead. */
  upcoming(horizonMs: number): ScheduledTone[] {
    return this.over ? [] : toTones(this.sequencer.upcoming(this.deps.clock() + horizonMs))
  }

  private command(run: () => TimedEvent[]): void {
    if (this.over) return
    this.deps.silence()
    this.after(run(), true)
  }

  private act(run: () => TimedEvent[]): void {
    if (!this.over) this.after(run(), true)
  }

  private snapshot(): Snapshot {
    const { bundle, options, startedAt } = this.request
    return { bundle, options, startedAt, state: this.sequencer.state }
  }

  private conclude(aborted: boolean): void {
    this.over = true
    this.deps.finish(finishSnapshot(this.snapshot(), aborted, this.deps.uuid(), this.deps.wallClock()))
  }

  private setRunning(running: boolean): void {
    if (running === this.wasRunning) return
    this.wasRunning = running
    this.deps.running(running)
  }

  private after(events: TimedEvent[], changed: boolean): void {
    const now = this.deps.clock()
    toTones(events).filter((t) => now - t.at <= LATE_TOLERANCE_MS).forEach(this.deps.play)
    const state = this.sequencer.state
    const running = !state.paused && !state.finished
    this.setRunning(running)
    if (state.finished) {
      this.conclude(false)
    } else if (changed || (running && now - this.savedAt >= SAVE_EVERY_MS)) {
      this.savedAt = now
      this.deps.save(this.snapshot())
    }
    this.deps.publish({ bundle: this.request.bundle, phases: this.sequencer.phases, state })
  }
}
