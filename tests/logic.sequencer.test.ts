// SPDX-License-Identifier: GPL-3.0-or-later
// SPEC 6.5: phases, sounds, time base.
import { describe, expect, it } from 'vitest'
import type { Exercise, PlanEntry } from '@/core/model'
import { completedEntries, phases, Sequencer } from '@/core/sequencer/sequencer'
import type { TimedEvent } from '@/core/sequencer/sequencer'

const ex = (id: string, duration: number, playerSwitch = false): Exercise =>
  ({ kind: 'exercise', id, name: id, category: 'warmup', duration, playStyles: [], rubbers: [], playerSwitch })
const exercises = new Map([['a', ex('a', 30, true)], ['b', ex('b', 20)]])
const entries: PlanEntry[] = [{ exercise: 'a', pauseAfter: 60 }, { exercise: 'b', pauseAfter: 10 }]
const make = (countdown: number | null = 5, warning = true) =>
  new Sequencer(phases(entries, exercises, countdown), warning)
const run = (s: Sequencer, from: number, until: number) => {
  const events: TimedEvent[] = []
  for (let now = from; now <= until; now += 100) events.push(...s.tick(now))
  return events
}
const sounds = (events: TimedEvent[]) => events.filter((e) => e.event !== 'phaseStarted')

describe('phases', () => {
  it('follow the order of the spec without a pause after the last entry', () => {
    expect(phases(entries, exercises, 5).map((p) => `${p.type}:${p.entry}:${p.durationMs}`)).toEqual([
      'countdown:0:5000', 'run:0:30000', 'run:0:30000', 'pause:0:60000', 'countdown:1:5000', 'run:1:20000',
    ])
  })

  it('use the overrides of the entry', () => {
    expect(phases([{ exercise: 'a', duration: 10, playerSwitch: false }], exercises, null))
      .toEqual([{ type: 'run', entry: 0, durationMs: 10_000, player: 'A' }])
  })
})

describe('Sequencer', () => {
  it('sounds at the right times', () => {
    const s = make()
    const events = sounds([...s.start(0), ...run(s, 0, 65_000)])
    expect(events.map((e) => [e.at, e.event])).toEqual([
      [2000, 'countdownBeep'], [3000, 'countdownBeep'], [4000, 'countdownBeep'], [5000, 'runStarted'],
      [25_000, 'warning'], [35_000, 'playerSwitched'], [55_000, 'warning'], [65_000, 'exerciseEnded'],
    ])
  })

  it('ends the last exercise with the plan', () => {
    const s = make(null, false)
    const events = sounds([...s.start(0), ...run(s, 0, 141_000)])
    expect(events.map((e) => e.event))
      .toEqual(['runStarted', 'playerSwitched', 'exerciseEnded', 'runStarted', 'planFinished'])
    expect(s.state.finished).toBe(true)
    expect(s.tick(200_000)).toEqual([])
  })

  it('does not warn in a phase of 10 s', () => {
    const s = new Sequencer(phases([{ exercise: 'b', duration: 10 }], exercises, null), true)
    s.start(0)
    expect(run(s, 0, 10_000).some((e) => e.event === 'warning')).toBe(false)
  })

  it('crosses several phases in one late tick and tells when each event was due', () => {
    const s = make()
    s.start(1000)
    const events = s.tick(1000 + 5000 + 30_000 + 2500)
    expect(s.state).toMatchObject({ index: 2, remainingMs: 27_500 })
    expect(s.state.activeMs[0]).toBe(32_500)
    expect(sounds(events).map((e) => [e.at, e.event])).toEqual([
      [3000, 'countdownBeep'], [4000, 'countdownBeep'], [5000, 'countdownBeep'], [6000, 'runStarted'],
      [26_000, 'warning'], [36_000, 'playerSwitched'],
    ])
  })

  it('drops fractions of the clock so that whole seconds stay whole', () => {
    const s = make(null)
    s.start(0.7)
    for (let now = 100.9; now <= 30_100; now += 100.3) s.tick(now)
    s.tick(30_000.2)
    expect(Number.isInteger(s.state.activeMs[0])).toBe(true)
  })

  it('announces the coming events without changing anything', () => {
    const s = make()
    s.start(0)
    s.tick(1000)
    const before = s.state
    const upcoming = sounds(s.upcoming(6000))
    expect(upcoming.map((e) => e.at)).toEqual([2000, 3000, 4000, 5000])
    expect(s.state).toEqual(before)
    expect(sounds(s.tick(6000))).toEqual(upcoming)
    s.pause(6000)
    expect(s.upcoming(100_000)).toEqual([])
  })

  it('stops the time while paused', () => {
    const s = make()
    s.start(0)
    s.tick(8000)
    s.pause(9000)
    s.tick(100_000)
    expect(s.state).toMatchObject({ remainingMs: 26_000, paused: true })
    s.resume(100_000)
    s.tick(101_000)
    expect(s.state.remainingMs).toBe(25_000)
    expect(s.state.activeMs[0]).toBe(5000)
  })

  it('loses no time when resumed while running', () => {
    const s = make()
    s.start(0)
    s.resume(5000)
    s.tick(5000)
    expect(s.state.index).toBe(1)
  })

  it('skips to the next phase and marks a skipped exercise', () => {
    const s = make()
    s.start(0)
    s.skip(1000)
    expect(s.state).toMatchObject({ index: 1, skipped: [] })
    s.skip(3000)
    expect(s.state).toMatchObject({ index: 2, remainingMs: 30_000, skipped: [0] })
    expect(s.state.activeMs[0]).toBe(2000)
  })

  it('stays paused when skipping and only tells the end of the plan', () => {
    const s = make(null)
    s.start(0)
    s.pause(1000)
    expect(s.skip(2000)).toEqual([])
    expect(s.state).toMatchObject({ index: 1, paused: true })
    s.skip(2000)
    s.skip(2000)
    expect(s.skip(2000).map((e) => e.event)).toEqual(['planFinished'])
  })

  it('restarts a phase and keeps the active time', () => {
    const s = make()
    s.start(0)
    s.tick(9000)
    s.restartPhase(9000)
    s.tick(10_000)
    expect(s.state.remainingMs).toBe(29_000)
    expect(s.state.activeMs[0]).toBe(5000)
  })

  it('tells from a saved state which entries are complete', () => {
    const list = phases(entries, exercises, 5)
    const s = new Sequencer(list, false)
    s.start(0)
    s.tick(64_999)
    expect([...completedEntries(list, s.state)]).toEqual([])
    s.tick(65_000)
    expect([...completedEntries(list, s.state)]).toEqual([0])
    s.tick(135_000)
    s.skip(136_000)
    expect(s.state.finished).toBe(true)
    expect(s.completedEntries()).toBe(1)
  })

  it('comes back paused where it was', () => {
    const first = make()
    first.start(0)
    first.tick(12_000)
    const second = new Sequencer(first.phases, true, first.state)
    expect(second.state).toMatchObject({ paused: true, index: 1, remainingMs: 23_000 })
    second.resume(500_000)
    second.tick(501_000)
    expect(second.state.remainingMs).toBe(22_000)
  })
})
