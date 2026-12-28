// SPDX-License-Identifier: GPL-3.0-or-later
// SPEC 6.0, 6.5, 11.3: one tap to the training, sounds ahead, interrupted trainings, one at a time.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LeftHandedStore } from '../src/app/leftHanded'
import type { Library } from '../src/app/library/library'
import { SessionStore } from '../src/app/session/sessionStore'
import { SettingsStore } from '../src/app/settings'
import { memoryKeyValue } from '../src/app/storage/idb'
import { TrainingSession, uuid4 } from '../src/app/training/session'
import { ToneScheduler, type SoundOutput } from '../src/app/training/tones'

const file = <T>(document: T) =>
  ({ fileName: 'x.json', lastModified: 1, status: 'valid' as const, document, warnings: [] })
const library: Library = {
  exercises: [file({
    kind: 'exercise', id: 'a', name: 'A', category: 'technique', duration: 30, playStyles: [], rubbers: [],
    playerSwitch: false,
  })],
  plans: [file({ kind: 'plan', id: 'p', name: 'Plan', entries: [{ exercise: 'a' }] })],
  schedule: null,
}

function setUp(kv = memoryKeyValue(), free = { value: true }) {
  let now = 0
  const started: { delay: number; cancelled: boolean }[] = []
  const output: SoundOutput = {
    unlock: () => undefined,
    time: () => now,
    start: (_tone, _style, delay) => {
      const sound = { delay, cancelled: false }
      started.push(sound)
      return () => (sound.cancelled = true)
    },
  }
  const sessions = new SessionStore(kv, async () => false)
  const settings = new SettingsStore(kv, () => undefined)
  const busy = vi.fn()
  const training = new TrainingSession({
    sessions,
    settings,
    leftHanded: new LeftHandedStore(kv),
    library: async () => library,
    audio: new ToneScheduler(output, () => now),
    lock: async () => (free.value ? () => undefined : null),
    busy,
    clock: () => now,
    wallClock: () => new Date(2026, 11, 28, 18, 0, 0),
  })
  const pass = async (ms: number) => {
    for (let i = 0; i < ms; i += 100) {
      now += 100
      await vi.advanceTimersByTimeAsync(100)
    }
  }
  return { kv, sessions, settings, training, started, pass, busy, free }
}

describe('training session', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('shows the hint before the first training only, then runs to the result', async () => {
    const t = setUp()
    await t.sessions.load()
    await t.training.start('p')
    expect(t.training.hintOpen.value).toBe(true)
    t.training.continueStart()
    expect(t.training.view.value).toMatchObject({ phase: 'countdown', planName: 'Plan' })
    expect(t.settings.values.trainingHintShown).toBe(true)
    await t.pass(36_000)
    expect(t.training.view.value).toBeNull()
    expect(t.sessions.result.value).toMatchObject({ status: 'waiting', entry: { aborted: false, totalDuration: 30 } })
  })

  it('schedules every sound once, ahead, and drops them on pause', async () => {
    const t = setUp()
    await t.settings.update({ trainingHintShown: true })
    await t.training.start('p')
    const all = t.started.length
    // 3 beeps, warning; the phase changes follow from upcoming as well
    expect(all).toBeGreaterThanOrEqual(6)
    await t.pass(1000)
    expect(t.started.length).toBe(all)
    t.training.pause()
    expect(t.started.filter((s) => s.delay > 1000 && !s.cancelled)).toHaveLength(0)
    t.training.resume()
    expect(t.started.length).toBeGreaterThan(all)
  })

  it('offers an interrupted training, and ends it instead of starting another', async () => {
    const first = setUp()
    await first.settings.update({ trainingHintShown: true })
    await first.training.start('p')
    await first.pass(12_000)
    const second = setUp(first.kv)
    await second.sessions.load()
    await second.training.refreshInterrupted()
    expect(second.training.interrupted.value).toMatchObject({ planName: 'Plan', number: 1, count: 1, exercise: 'A' })
    await second.training.start('p')
    expect(second.training.view.value).toBeNull()
    expect(second.sessions.result.value).toMatchObject({ status: 'waiting', entry: { aborted: true } })
  })

  it('neither starts nor offers to resume while another tab trains', async () => {
    const first = setUp()
    await first.settings.update({ trainingHintShown: true })
    await first.training.start('p')
    const other = setUp(first.kv, { value: false })
    await other.training.refreshInterrupted()
    expect(other.training.interrupted.value).toBeNull()
    await other.training.start('p')
    expect(other.training.view.value).toBeNull()
    expect(other.busy).toHaveBeenCalled()
  })

  it('drops and schedules again what a stopped audio clock would play late', () => {
    let now = 0
    let audio: number | null = 0
    const sounds: { delay: number; cancelled: boolean }[] = []
    const scheduler = new ToneScheduler({
      unlock: () => undefined,
      time: () => audio,
      start: (_tone, _style, delay) => {
        const sound = { delay, cancelled: false }
        sounds.push(sound)
        return () => (sound.cancelled = true)
      },
    }, () => now)
    scheduler.sync()
    scheduler.play('warning', 'bell', 5000)
    now = 8000
    audio = 1000
    scheduler.sync()
    expect(sounds[0]!.cancelled).toBe(true)
    scheduler.play('warning', 'bell', 9000)
    expect(sounds[1]!.delay).toBe(1000)
  })

  it('makes version 4 uuids without randomUUID', () => {
    expect(uuid4()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  })
})
