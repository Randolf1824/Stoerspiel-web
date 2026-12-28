// SPDX-License-Identifier: GPL-3.0-or-later
// The sounds of a training with Web Audio (SPEC 6.5, 11.3): scheduled ahead on the clock of the AudioContext.
import { SAMPLE_RATE, toneSamples, type SoundStyle, type Tone } from '../../core/audio/tones'

/** What a training needs to be heard. `at` is a time of the monotonic clock of the training, in ms. */
export interface TrainingAudio {
  /** call directly from a click: browsers only allow sound after one */
  unlock(): void
  play(tone: Tone, style: SoundStyle, at: number): void
  /** drops what has not begun yet */
  silence(): void
  preview(tone: Tone, style: SoundStyle): void
  /** drops what would now be heard at the wrong time, so that it can be scheduled again */
  sync(): void
}

export interface SoundOutput {
  unlock(): void
  /** the clock the sounds are scheduled on, in ms; null while it stands still */
  time(): number | null
  /** begins the sound in `delayMs`; the result cancels it */
  start(tone: Tone, style: SoundStyle, delayMs: number): () => void
}

// The audio clock stops while a phone is locked or a call comes in; more than this and sounds would come late.
const DRIFT_MS = 200

interface Scheduled { at: number; delay: number; scheduledOn: number | null; cancel: () => void }

/** A tone is identified by (tone, at): scheduling it twice is heard once. */
export class ToneScheduler implements TrainingAudio {
  private readonly scheduled = new Map<string, Scheduled>()
  /** audio clock minus clock of the training */
  private offset: number | null = null
  private stopPreview: () => void = () => undefined

  constructor(private readonly output: SoundOutput, private readonly clock: () => number) {}

  unlock(): void {
    this.output.unlock()
  }

  play(tone: Tone, style: SoundStyle, at: number): void {
    const now = this.clock()
    for (const [key, entry] of this.scheduled) if (entry.at < now - 10_000) this.scheduled.delete(key)
    const key = `${tone}@${at}`
    if (this.scheduled.has(key)) return
    const delay = Math.max(0, at - now)
    const scheduledOn = this.output.time()
    this.scheduled.set(key, { at, delay, scheduledOn, cancel: this.output.start(tone, style, delay) })
  }

  silence(): void {
    const now = this.clock()
    const audio = this.output.time()
    for (const [key, entry] of this.scheduled) {
      // Begun by the audio clock; without one, by the clock of the training.
      const begun = audio !== null && entry.scheduledOn !== null
        ? entry.scheduledOn + entry.delay <= audio
        : entry.at <= now
      if (begun) continue
      entry.cancel()
      this.scheduled.delete(key)
    }
  }

  sync(): void {
    const audio = this.output.time()
    if (audio === null) {
      this.offset = Number.NaN
      return
    }
    const offset = audio - this.clock()
    if (this.offset === null) this.offset = offset
    // NaN after standing still: never close enough.
    if (Math.abs(offset - this.offset) <= DRIFT_MS) return
    this.offset = offset
    this.silence()
  }

  preview(tone: Tone, style: SoundStyle): void {
    this.output.unlock()
    // The next one cuts off the last.
    this.stopPreview()
    this.stopPreview = this.output.start(tone, style, 0)
  }
}

export class WebAudioOutput implements SoundOutput {
  private context: AudioContext | null = null
  private readonly buffers = new Map<string, AudioBuffer>()

  unlock(): void {
    if (typeof AudioContext === 'undefined') return
    this.context ??= new AudioContext()
    // Not awaited: it has to happen within the click.
    if (this.context.state !== 'running') void this.context.resume().catch(() => undefined)
  }

  time(): number | null {
    return this.context?.state === 'running' ? this.context.currentTime * 1000 : null
  }

  start(tone: Tone, style: SoundStyle, delayMs: number): () => void {
    this.unlock()
    const context = this.context
    if (!context) return () => undefined
    const key = `${tone}=${style}`
    let buffer = this.buffers.get(key)
    if (!buffer) {
      const samples = toneSamples(tone, style)
      buffer = context.createBuffer(1, samples.length, SAMPLE_RATE)
      buffer.copyToChannel(samples, 0)
      this.buffers.set(key, buffer)
    }
    const source = context.createBufferSource()
    source.buffer = buffer
    source.connect(context.destination)
    source.start(context.currentTime + delayMs / 1000)
    return () => {
      source.stop()
      source.disconnect()
    }
  }
}
