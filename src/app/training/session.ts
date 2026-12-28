// SPDX-License-Identifier: GPL-3.0-or-later
// The running training (SPEC 6.0, 6.5, 11.3). It belongs to the app, not to a page: pages show `view` and send
// commands. Port of the Android TrainingService and TrainingViewModel.
import { computed, ref, shallowRef, type ComputedRef } from 'vue'
import { soundOf, type Sounds, type SoundStyle, type Tone } from '../../core/audio/tones'
import type { Handedness } from '../../core/diagram/mirror'
import type { Bundle, Exercise } from '../../core/model'
import {
  finishSnapshot, restoredRequest, TrainingController, type RunningTraining, type ScheduledTone, type Snapshot,
  type TrainingRequest,
} from '../../core/run/controller'
import { remainingTime, runView, type RunView } from '../../core/run/runState'
import { isStartable } from '../../core/schedule/schedule'
import { phases } from '../../core/sequencer/sequencer'
import { timestampOf } from '../../core/timestamp'
import type { LeftHandedStore } from '../leftHanded'
import { documents, exerciseMap, type Library } from '../library/library'
import type { SessionStore } from '../session/sessionStore'
import { countdownOf, type SettingsStore } from '../settings'
import type { AcquireLock } from './lock'
import type { TrainingAudio } from './tones'

/** How far ahead sounds are scheduled; a hidden tab may only be woken once a minute. */
export const HORIZON_MS = 90_000
const TICK_MS = 100

/** What "Continue training?" shows. */
export interface ResumeInfo {
  planName: string
  number: number
  count: number
  exercise: string
  /** `mm:ss` */
  remaining: string
  /** notation of SPEC 5.3 */
  startedAt: string
}

export interface TrainingSessionDeps {
  sessions: SessionStore
  settings: SettingsStore
  leftHanded: LeftHandedStore
  /** the library as it is now, read if necessary */
  library: () => Promise<Library | null>
  audio: TrainingAudio
  lock: AcquireLock
  /** another tab trains */
  busy: () => void
  clock?: () => number
  wallClock?: () => Date
  uuid?: () => string
}

/** `crypto.randomUUID` is missing on plain HTTP. */
export function uuid4(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6]! & 0x0f) | 0x40
  bytes[8] = (bytes[8]! & 0x3f) | 0x80
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

export class TrainingSession {
  /** null while there is no training */
  readonly running = shallowRef<RunningTraining | null>(null)
  /** the hint before the first training is open (SPEC 11.3) */
  readonly hintOpen = ref(false)
  /** an interrupted training that can be continued, else null */
  readonly interrupted = shallowRef<ResumeInfo | null>(null)
  readonly view: ComputedRef<RunView | null>
  private controller: TrainingController | null = null
  private timer: ReturnType<typeof setInterval> | undefined
  private starting = false
  private waiting: TrainingRequest | null = null
  private release: (() => void) | null = null
  /** as chosen at the start of the training */
  private sounds: Sounds = {}
  private readonly clock: () => number
  private readonly wallClock: () => Date
  private readonly uuid: () => string

  constructor(private readonly deps: TrainingSessionDeps) {
    this.clock = deps.clock ?? (() => performance.now())
    this.wallClock = deps.wallClock ?? (() => new Date())
    this.uuid = deps.uuid ?? uuid4
    this.view = computed(() => {
      const training = this.running.value
      return training && runView(training, deps.leftHanded.of(training.bundle.plan.id))
    })
  }

  /** Call directly from the click. One tap to the training; a running one is never replaced. */
  async start(planId: string): Promise<void> {
    if (this.controller || this.starting) return
    this.starting = true
    this.deps.audio.unlock()
    if (!(await this.hold())) return this.idle()
    // An interrupted one is ended first; its result has to be dealt with before another one starts (SPEC 6.5).
    const interrupted = await this.deps.sessions.snapshot()
    if (interrupted) {
      await this.end(interrupted)
      return this.idle()
    }
    if (this.deps.sessions.result.value.status === 'waiting') return this.idle()
    const request = await this.request(planId)
    if (!request) return this.idle()
    if (this.deps.settings.values.trainingHintShown) this.launch(request)
    else {
      this.waiting = request
      this.hintOpen.value = true
    }
  }

  /** "Start training" of the hint; call directly from the click. */
  continueStart(): void {
    const request = this.waiting
    if (!request) return
    this.deps.audio.unlock()
    this.waiting = null
    this.hintOpen.value = false
    this.launch(request)
    void this.deps.settings.update({ trainingHintShown: true })
  }

  dismissHint(): void {
    if (!this.waiting) return
    this.waiting = null
    this.hintOpen.value = false
    this.idle()
  }

  /** Looks for an interrupted training; one that another tab runs is not one. */
  async refreshInterrupted(): Promise<void> {
    if (this.controller || this.starting) {
      this.interrupted.value = null
      return
    }
    const snapshot = await this.deps.sessions.snapshot()
    let free = false
    if (snapshot) {
      const release = await this.deps.lock()
      release?.()
      free = release !== null
    }
    this.interrupted.value = snapshot && free && !this.controller ? resumeInfo(snapshot) : null
  }

  /** Call directly from the click. */
  async resumeInterrupted(): Promise<void> {
    if (this.controller || this.starting) return
    this.starting = true
    this.deps.audio.unlock()
    if (!(await this.hold())) return this.idle()
    const snapshot = await this.deps.sessions.snapshot()
    if (!snapshot) return this.idle()
    this.launch(restoredRequest(snapshot))
  }

  /** What was played until the interruption becomes the result of an aborted training (SPEC 6.7). */
  async endInterrupted(): Promise<void> {
    if (this.controller || this.starting) return
    this.starting = true
    if (!(await this.hold())) return this.idle()
    const snapshot = await this.deps.sessions.snapshot()
    if (snapshot) await this.end(snapshot)
    this.idle()
  }

  pause(): void {
    this.command((c) => c.pause())
  }

  resume(): void {
    this.deps.audio.unlock()
    this.command((c) => c.resume())
  }

  skip(): void {
    this.command((c) => c.skip())
  }

  restart(): void {
    this.command((c) => c.restartPhase())
  }

  stop(): void {
    this.command((c) => c.stop())
  }

  setLeftHanded(exerciseId: string, hands: Handedness): void {
    const plan = this.running.value?.bundle.plan.id
    if (plan) void this.deps.leftHanded.set(plan, exerciseId, hands)
  }

  preview(tone: Tone, style: SoundStyle): void {
    this.deps.audio.preview(tone, style)
  }

  /** Runs what is due; called by the timer. */
  tick(): void {
    this.command((c) => c.tick())
  }

  /** The page is visible again: the sound may have been stopped meanwhile. */
  wake(): void {
    if (!this.controller) return
    this.deps.audio.unlock()
    this.tick()
  }

  private command(run: (controller: TrainingController) => void): void {
    const controller = this.controller
    if (!controller) return
    this.deps.audio.sync()
    run(controller)
    this.schedule()
  }

  private async hold(): Promise<boolean> {
    this.release ??= await this.deps.lock()
    if (!this.release) this.deps.busy()
    return this.release !== null
  }

  private idle(): void {
    this.starting = false
    this.release?.()
    this.release = null
  }

  private async end(snapshot: Snapshot): Promise<void> {
    this.interrupted.value = null
    await this.deps.sessions.finish(finishSnapshot(snapshot, true, this.uuid(), this.wallClock()))
  }

  private async request(planId: string): Promise<TrainingRequest | null> {
    const library = await this.deps.library()
    const plan = library && documents(library.plans).find((p) => p.id === planId)
    if (!library || !plan) return null
    const exercises = exerciseMap(library)
    if (!isStartable(plan, exercises)) return null
    const used = [...new Set(plan.entries.map((e) => e.exercise))].map((id) => exercises.get(id) as Exercise)
    const bundle: Bundle = { kind: 'bundle', plan, exercises: used }
    const { values } = this.deps.settings
    return {
      bundle,
      options: { countdown: countdownOf(values), warning: values.warning, sounds: { ...values.sounds } },
      startedAt: timestampOf(this.wallClock()),
    }
  }

  private launch(request: TrainingRequest): void {
    this.interrupted.value = null
    const sounds = (this.sounds = request.options.sounds)
    const play = ({ tone, at }: ScheduledTone) => this.deps.audio.play(tone, soundOf(sounds, tone), at)
    const controller = new TrainingController(request, {
      clock: this.clock,
      wallClock: this.wallClock,
      uuid: this.uuid,
      play,
      silence: () => this.deps.audio.silence(),
      running: () => undefined,
      publish: (training) => (this.running.value = training),
      save: (snapshot) => void this.deps.sessions.save(snapshot),
      finish: (history) => {
        this.controller = null
        clearInterval(this.timer)
        void this.deps.sessions.finish(history).then(() => {
          // Unless the next training runs already.
          if (this.controller) return
          this.running.value = null
          this.idle()
        })
      },
    })
    this.controller = controller
    this.starting = false
    controller.start()
    if (this.controller !== controller) return
    this.timer = setInterval(() => this.tick(), TICK_MS)
    this.schedule()
  }

  private schedule(): void {
    const controller = this.controller
    if (!controller) return
    const sounds = this.sounds
    for (const { tone, at } of controller.upcoming(HORIZON_MS)) this.deps.audio.play(tone, soundOf(sounds, tone), at)
  }
}

function resumeInfo(snapshot: Snapshot): ResumeInfo | null {
  const { plan, exercises } = snapshot.bundle
  const byId = new Map(exercises.map((e) => [e.id, e]))
  const phase = phases(plan.entries, byId, snapshot.options.countdown)[snapshot.state.index]
  if (!phase) return null
  return {
    planName: plan.name,
    number: phase.entry + 1,
    count: plan.entries.length,
    exercise: byId.get(plan.entries[phase.entry]!.exercise)?.name ?? '',
    remaining: remainingTime(snapshot.state.remainingMs),
    startedAt: snapshot.startedAt,
  }
}
