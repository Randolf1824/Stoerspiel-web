// SPDX-License-Identifier: GPL-3.0-or-later
// SPEC 6.5 and 11.3: sounds, the training controller and what is stored.
import { describe, expect, it } from 'vitest'
import { decodeSounds, encodeSounds, SAMPLE_RATE, SOUND_STYLES, soundOf, toneSamples, TONES, withSound }
  from '@/core/audio/tones'
import type { Bundle, History } from '@/core/model'
import { finishSnapshot, restoredRequest, TrainingController } from '@/core/run/controller'
import type { RunningTraining, ScheduledTone, Snapshot, TrainingRequest } from '@/core/run/controller'
import { remainingTime, runView } from '@/core/run/runState'
import { decodeResult, decodeSnapshot, encodeResult, encodeSnapshot } from '@/core/run/snapshot'

function beeps(samples: Float32Array): number {
  const gap = (SAMPLE_RATE * 30) / 1000
  let quiet = gap
  let count = 0
  for (const sample of samples) {
    if (Math.abs(sample) < 200 / 32767) quiet++
    else {
      if (quiet >= gap) count++
      quiet = 0
    }
  }
  return count
}

describe('tones', () => {
  const notes = { countdown: 1, start: 1, warning: 1, switch: 2, exerciseEnd: 3, planEnd: 6 }

  it.each(TONES)('%s keeps its sequence in every sound, without clipping or clicks', (tone) => {
    for (const style of SOUND_STYLES) {
      const samples = toneSamples(tone, style)
      expect(beeps(samples), style).toBe(notes[tone])
      expect(samples.length).toBeLessThanOrEqual(SAMPLE_RATE * 2.5)
      const peak = samples.reduce((max, v) => Math.max(max, Math.abs(v)), 0)
      expect(peak).toBeGreaterThan(0.8)
      expect(peak).toBeLessThan(0.95)
      expect(Math.abs(samples[0]!)).toBeLessThan(0.004)
      expect(Math.abs(samples[samples.length - 1]!)).toBeLessThan(0.004)
    }
  })

  it('keeps only choices that differ from the standard', () => {
    expect(TONES.map((t) => soundOf({}, t))).toEqual(['wood', 'whistle', 'bell', 'horn', 'bell', 'bell'])
    const sounds = withSound(withSound({}, 'start', 'horn'), 'planEnd', 'wood')
    expect(decodeSounds(encodeSounds(sounds))).toEqual(sounds)
    expect(withSound(sounds, 'start', 'whistle')).toEqual({ planEnd: 'wood' })
    expect(decodeSounds(['start=nope', 'nope=bell', 'junk', 3])).toEqual({})
  })
})

const bundle: Bundle = {
  kind: 'bundle',
  plan: { kind: 'plan', id: 'plan', name: 'Plan', entries: [{ exercise: 'a', pauseAfter: 30 }, { exercise: 'a' }] },
  exercises: [{
    kind: 'exercise', id: 'a', name: 'A', category: 'warmup', duration: 20, playStyles: [], rubbers: [],
    playerSwitch: false,
  }],
}
const request: TrainingRequest = {
  bundle, options: { countdown: 5, warning: true, sounds: {} }, startedAt: '2026-10-21T18:05:00+02:00',
}

function harness(from: TrainingRequest = request) {
  const log = {
    now: 0, played: [] as ScheduledTone[], running: false, silenced: 0,
    published: undefined as RunningTraining | undefined, saved: [] as Snapshot[], results: [] as History[],
  }
  const controller = new TrainingController(from, {
    clock: () => log.now,
    wallClock: () => new Date(2026, 9, 21, 18, 10),
    uuid: () => '00000000-0000-4000-8000-000000000001',
    play: (t) => log.played.push(t),
    silence: () => log.silenced++,
    running: (r) => (log.running = r),
    publish: (t) => (log.published = t),
    save: (s) => log.saved.push(s),
    finish: (h) => log.results.push(h),
  })
  const runFor = (millis: number) => {
    for (let i = 0; i < millis / 100; i++) {
      log.now += 100
      controller.tick()
    }
  }
  const played = () => log.results[0]!.entries[0]!.exercises.map((e) => [e.active, e.skipped])
  return { log, controller, runFor, played }
}

describe('TrainingController', () => {
  it('plays, announces and saves', () => {
    const { log, controller, runFor } = harness()
    controller.start()
    expect(log.running).toBe(true)
    expect(controller.upcoming(5000).map((t) => t.at)).toEqual([2000, 3000, 4000, 5000])
    runFor(16_000)
    expect(log.played.map((t) => t.tone)).toEqual(['countdown', 'countdown', 'countdown', 'start', 'warning'])
    expect(log.saved.map((s) => s.state.index)).toEqual([0, 1, 1, 1])
    controller.pause()
    expect(log.running).toBe(false)
    expect(log.silenced).toBe(1)
    expect(log.saved.at(-1)!.state.paused).toBe(true)
  })

  it('does not replay missed sounds', () => {
    const { log, controller } = harness()
    controller.start()
    log.now = 20_000
    controller.tick()
    expect(log.played).toEqual([])
    expect(log.published!.state.index).toBe(1)
  })

  it('drops the last beep if the tick at the end of the countdown is late', () => {
    const { log, controller, runFor } = harness()
    controller.start()
    runFor(3900)
    log.played.length = 0
    log.now = 5400
    controller.tick()
    expect(log.played).toEqual([{ tone: 'start', at: 5000 }])
  })

  it('gives one result at the end of the plan', () => {
    const { log, controller, runFor, played } = harness()
    controller.start()
    runFor(81_000)
    controller.stop()
    controller.tick()
    expect(log.results).toHaveLength(1)
    expect(log.results[0]!.entries[0]).toMatchObject({ aborted: false, startedAt: request.startedAt })
    expect(played()).toEqual([[20, false], [20, false]])
    expect(log.running).toBe(false)
  })

  it('counts the time up to the end without sounds', () => {
    const { log, controller, runFor, played } = harness()
    controller.start()
    runFor(12_000)
    const sounds = log.played.length
    log.now += 6000
    controller.stop()
    expect(played()).toEqual([[13, true], [0, true]])
    expect(log.results[0]!.entries[0]!.aborted).toBe(true)
    expect(log.played).toHaveLength(sounds)
  })

  it('restores a training paused and silent', () => {
    const first = harness()
    first.controller.start()
    first.runFor(12_000)
    const stored = encodeSnapshot(first.log.saved.at(-1)!)
    const snapshot = decodeSnapshot(structuredClone(stored))!
    expect(snapshot.bundle).toEqual(bundle)
    const second = harness(restoredRequest(snapshot))
    second.controller.start()
    second.runFor(5000)
    expect(second.log.played).toEqual([])
    expect(second.log.running).toBe(false)
    expect(second.log.published!.state).toMatchObject({ paused: true, remainingMs: snapshot.state.remainingMs })
  })

  it('refuses a damaged stored state', () => {
    const { log, controller } = harness()
    controller.start()
    const stored = encodeSnapshot(log.saved[0]!)
    expect(decodeSnapshot(stored)).not.toBeNull()
    for (const damaged of [
      null, 'x', { ...stored, bundle: '{}' }, { ...stored, index: -1 }, { ...stored, elapsedMs: 0.5 },
      { ...stored, startedAt: 'yesterday' }, { ...stored, activeMs: [1, 'a'] }, { ...stored, countdown: 31 },
    ]) expect(decodeSnapshot(damaged)).toBeNull()
  })

  it('keeps the result until it is settled', () => {
    const { log, controller } = harness()
    controller.start()
    const history = finishSnapshot(log.saved[0]!, true, '00000000-0000-4000-8000-000000000002', new Date())
    expect(decodeResult(encodeResult(history))).toEqual(history.entries[0])
    expect(decodeResult('nonsense')).toBeNull()
    expect(decodeResult(encodeResult({ ...history, entries: [] }))).toBeNull()
  })

  it('tells the timer what to show', () => {
    const { log, controller, runFor } = harness()
    controller.start()
    runFor(26_000)
    const view = runView(log.published!)
    expect(view).toMatchObject({
      phase: 'pause', number: 1, count: 2, player: null, remaining: '00:29', phaseTotal: '00:30', next: null,
    })
    expect(view.exercise).toMatchObject({ id: 'a', duration: '00:20' })
    expect(view.segments).toEqual([{ weight: 20_000, done: 1 }, { weight: 20_000, done: 0 }])
    expect(remainingTime(1)).toBe('00:01')
  })

  it('names who begins in the countdown', () => {
    const { log, controller, runFor } = harness()
    controller.start()
    runFor(1500)
    expect(runView(log.published!)).toMatchObject({ phase: 'countdown', player: 'A', remaining: '00:04', number: 1 })
  })

  it('shows the end of the last phase once the training is over', () => {
    const { log, controller, runFor } = harness()
    controller.start()
    runFor(90_000)
    const view = runView(log.published!)
    expect(view).toMatchObject({ phase: 'run', remaining: '00:00', number: 2, count: 2 })
    expect(view.segments.map((s) => s.done)).toEqual([1, 1])
  })

  it('mirrors the drawing for a left-handed player, also after the roles changed', () => {
    const diagram = { arrows: [], strokes: [], markers: [{ pos: { x: 10, y: -100 }, label: '1' }] }
    const switching = { ...bundle, exercises: [{ ...bundle.exercises[0]!, diagram, playerSwitch: true }] }
    const options = { ...request.options, countdown: null }
    const { log, controller } = harness({ ...request, bundle: switching, options })
    const hands = new Map([['a', { leftA: true, leftB: false }]])
    const view = () => runView(log.published!, hands)
    controller.start()
    expect(view().exercise!.diagram!.markers[0]!.pos.x).toBe(-10)
    controller.skip()
    // B plays now and stands where the drawing has A; the left-handed A stands opposite.
    expect(view().player).toBe('B')
    expect(view().exercise!.diagram!.markers[0]!.pos.x).toBe(10)
    expect(view().leftHanded).toEqual({ leftA: true, leftB: false })
  })
})
