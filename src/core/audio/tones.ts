// SPDX-License-Identifier: GPL-3.0-or-later
// The synthesis of the sounds of a training (SPEC 6.5). All of them are computed, there are no audio files.
import type { TrainingEvent } from '../sequencer/sequencer'

export const SAMPLE_RATE = 44_100

const LOW = 440
const HIGH = 880
const LOUDNESS = 0.9
const ATTACK = Math.trunc((SAMPLE_RATE * 4) / 1000)
const RELEASE = Math.trunc((SAMPLE_RATE * 12) / 1000)

export const SOUND_STYLES = ['classic', 'bell', 'wood', 'whistle', 'horn'] as const
export const TONES = ['countdown', 'start', 'warning', 'switch', 'exerciseEnd', 'planEnd'] as const
export type SoundStyle = (typeof SOUND_STYLES)[number]
export type Tone = (typeof TONES)[number]

/** A note of `millis` followed by `silence`, in hertz and milliseconds. */
interface Note { pitch: number; millis: number; silence: number }
const note = (pitch: number, millis: number, silence = 60): Note => ({ pitch, millis, silence })

const DEFINITIONS: Record<Tone, { standard: SoundStyle; notes: Note[] }> = {
  countdown: { standard: 'wood', notes: [note(LOW, 180, 0)] },
  start: { standard: 'whistle', notes: [note(HIGH, 700, 0)] },
  warning: { standard: 'bell', notes: [note(660, 350, 0)] },
  switch: { standard: 'horn', notes: [note(660, 200), note(HIGH, 300, 0)] },
  exerciseEnd: { standard: 'bell', notes: [note(HIGH, 200), note(660, 200), note(LOW, 500, 0)] },
  planEnd: {
    standard: 'bell',
    notes: [
      note(523, 180), note(659, 180), note(784, 180), note(1047, 320), note(784, 160), note(1047, 700, 0),
    ],
  },
}

/** The wave at `time` seconds of a note of `length` seconds, in any loudness. */
function wave(style: SoundStyle, pitch: number, time: number, length: number): number {
  const sine = (frequency: number) => Math.sin(2 * Math.PI * frequency * time)
  const fade = (after: number) => Math.exp(-time / after)
  switch (style) {
    case 'classic':
      return sine(pitch)
    case 'bell':
      return sine(pitch) * fade(length * 0.6) +
        0.6 * sine(pitch * 2) * fade(length * 0.45) +
        0.45 * sine(pitch * 2.76) * fade(length * 0.3) +
        0.25 * sine(pitch * 5.4) * fade(length * 0.15)
    case 'wood':
      return sine(pitch) * fade(Math.min(length * 0.5, 0.12)) +
        0.5 * sine(pitch * 3.93) * fade(0.03) +
        0.3 * sine(pitch * 9.2) * fade(0.008)
    case 'whistle': {
      // The pea in the whistle: pitch and loudness waver quickly.
      const trill = Math.sin(2 * Math.PI * 34 * time)
      const phase = 2 * Math.PI * pitch * 3 * time + 2.2 * trill
      return (Math.sin(phase) + 0.15 * Math.sin(2 * phase)) * (0.75 + 0.25 * trill)
    }
    case 'horn': {
      let sum = 0
      for (let k = 1; k <= 6; k++) sum += (sine(pitch * k) + sine(pitch * 1.012 * k)) / k
      return sum
    }
  }
}

export const standardSound = (tone: Tone): SoundStyle => DEFINITIONS[tone].standard

/** Mono at `SAMPLE_RATE` within ±0.9; every note fades in and out, so that nothing clicks. */
export function toneSamples(tone: Tone, style: SoundStyle = standardSound(tone)): Float32Array<ArrayBuffer> {
  const count = (millis: number) => Math.trunc((SAMPLE_RATE * millis) / 1000)
  const { notes } = DEFINITIONS[tone]
  const result = new Float32Array(notes.reduce((sum, n) => sum + count(n.millis) + count(n.silence), 0))
  let start = 0
  for (const { pitch, millis, silence } of notes) {
    const length = count(millis)
    const values = Array.from({ length }, (_, i) => {
      const edge = Math.min(1, i / ATTACK, (length - 1 - i) / RELEASE)
      return wave(style, pitch, i / SAMPLE_RATE, millis / 1000) * edge
    })
    // Every note as loud as the others.
    const scale = LOUDNESS / values.reduce((max, v) => Math.max(max, Math.abs(v)), 0)
    values.forEach((v, i) => (result[start + i] = v * scale))
    start += length + count(silence)
  }
  return result
}

/** The chosen sound of each event; only choices that differ from the standard are kept. */
export type Sounds = Partial<Record<Tone, SoundStyle>>

export const soundOf = (sounds: Sounds, tone: Tone): SoundStyle => sounds[tone] ?? standardSound(tone)

export function withSound(sounds: Sounds, tone: Tone, style: SoundStyle): Sounds {
  const next: Sounds = { ...sounds, [tone]: style }
  if (style === standardSound(tone)) delete next[tone]
  return next
}

/** For the settings, as `tone=style`. */
export const encodeSounds = (sounds: Sounds): string[] =>
  TONES.flatMap((tone) => (sounds[tone] ? [`${tone}=${sounds[tone]}`] : []))

/** What is unknown is left out. */
export function decodeSounds(entries: readonly unknown[]): Sounds {
  return entries.reduce<Sounds>((sounds, entry) => {
    if (typeof entry !== 'string') return sounds
    const [name, value] = entry.split('=')
    const tone = TONES.find((t) => t === name)
    const style = SOUND_STYLES.find((s) => s === value)
    return tone && style ? withSound(sounds, tone, style) : sounds
  }, {})
}

const EVENT_TONES: Record<TrainingEvent, Tone | null> = {
  phaseStarted: null,
  countdownBeep: 'countdown',
  runStarted: 'start',
  warning: 'warning',
  playerSwitched: 'switch',
  exerciseEnded: 'exerciseEnd',
  planFinished: 'planEnd',
}

export const toneOf = (event: TrainingEvent): Tone | null => EVENT_TONES[event]
