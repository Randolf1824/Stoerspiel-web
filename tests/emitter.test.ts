// SPDX-License-Identifier: GPL-3.0-or-later
// Writing rules of SPEC 4.1.
import { describe, expect, it } from 'vitest'
import { emit } from '../src/core/json/emitter'
import type { Arrow, Bundle, Exercise, Plan, Schedule } from '../src/core/model'

const minimal: Exercise = {
  kind: 'exercise', id: 'x', name: 'X Y', category: 'warmup', duration: 60,
  playStyles: [], rubbers: [], playerSwitch: false,
}
const arrow = (values: Partial<Arrow> = {}): Arrow => ({
  from: { x: 0, y: 0 }, to: { x: 1, y: 1 }, spin: [], bend: 0, both: false, times: 1, also: [], ...values,
})
const compact = (exercise: Exercise) => emit(exercise, 'compact')
const head = '{"format":1,"kind":"exercise","id":"x","name":"X Y","category":"warmup"'
const minimalCompact = `${head},"duration":"1m"}`

describe('emit', () => {
  it('writes the file style by default', () => {
    expect(emit(minimal)).toBe(
      '{\n  "format": 1,\n  "kind": "exercise",\n  "id": "x",\n  "name": "X Y",\n' +
      '  "category": "warmup",\n  "duration": "1m"\n}\n')
    expect(compact(minimal)).toBe(minimalCompact)
  })

  it('keeps scalar arrays on one line and spreads arrays of objects', () => {
    const text = emit({
      ...minimal,
      diagram: {
        playerB: { x: 0, y: 180 }, strokes: [], markers: [],
        arrows: [arrow({ spin: ['side', 'top'] }), arrow()],
      },
    })
    expect(text).toContain(
      '  "diagram": {\n    "players": {\n      "b": [0, 180]\n    },\n    "arrows": [\n      {\n' +
      '        "from": [0, 0],\n        "to": [1, 1],\n        "spin": ["top", "side"]\n      },\n')
  })

  it('writes all fields in table order', () => {
    expect(compact({
      ...minimal, playStyles: ['allrounder', 'attacker', 'allrounder'], rubbers: ['anti', 'inverted'],
      playerSwitch: true, language: 'de', description: 'd',
      diagram: {
        playerA: { x: 1, y: 2 },
        arrows: [arrow({ n: 2, hand: 'fh', stroke: 'push', bend: -3, both: true, times: 2, also: [9, 7] })],
        markers: [{ pos: { x: 6, y: 7 }, label: 'M' }],
        strokes: [{ pos: { x: 1, y: 1 }, stroke: 'flip' }],
      },
    })).toBe(
      `${head},"play_styles":["attacker","allrounder"],"rubbers":["inverted","anti"],"duration":"1m",` +
      '"player_switch":true,"language":"de","description":"d","diagram":{"players":{"a":[1,2]},' +
      '"arrows":[{"from":[0,0],"to":[1,1],"n":2,"hand":"fh","stroke":"push","bend":-3,"both":true,' +
      '"times":2,"also":[9,7]}],"strokes":[{"pos":[1,1],"stroke":"flip"}],' +
      '"markers":[{"pos":[6,7],"label":"M"}]}}')
  })

  it('omits defaults and empty content', () => {
    expect(compact({ ...minimal, description: '', diagram: { arrows: [], strokes: [], markers: [] } }))
      .toBe(minimalCompact)
  })

  it('writes plan overrides even when false, and bundles without nested format', () => {
    const plan: Plan = {
      kind: 'plan', id: 'p', name: 'P', language: 'en', description: '',
      entries: [{ exercise: 'x', duration: 90, playerSwitch: false, pauseAfter: 5 }, { exercise: 'x' }],
    }
    const bundle: Bundle = { kind: 'bundle', plan, exercises: [minimal] }
    expect(emit(bundle, 'compact')).toBe(
      '{"format":1,"kind":"bundle","plan":{"id":"p","name":"P","language":"en","entries":[' +
      '{"exercise":"x","duration":"1m30s","player_switch":false,"pause_after":"5s"},{"exercise":"x"}]},' +
      '"exercises":[{"id":"x","name":"X Y","category":"warmup","duration":"1m"}]}')
  })

  it('writes schedule days from Monday to Sunday', () => {
    const schedule: Schedule = { kind: 'schedule', days: { sun: 'b', mon: 'a' } }
    expect(emit(schedule, 'compact')).toBe('{"format":1,"kind":"schedule","days":{"mon":"a","sun":"b"}}')
    expect(emit({ kind: 'schedule', days: {} })).toBe('{\n  "format": 1,\n  "kind": "schedule"\n}\n')
  })

  it('writes false and zero values of the history', () => {
    const text = emit({
      kind: 'history', exportedAt: '2026-10-21T18:05:00+02:00',
      entries: [{
        uuid: 'u', startedAt: '2026-10-21T18:05:00+02:00', planId: 'p', planName: 'P', totalDuration: 0,
        aborted: false, partner: '', exercises: [{ id: 'x', name: 'X', active: 0, skipped: false }],
      }],
    }, 'compact')
    expect(text).toContain('"total_duration":"0s","aborted":false,"exercises":[{"id":"x","name":"X",' +
      '"active":"0s","skipped":false}]')
    expect(emit({ kind: 'history', exportedAt: 't', entries: [] }, 'compact')).toContain('"entries":[]')
  })

  it('escapes only quote, backslash, newline and tab', () => {
    expect(compact({ ...minimal, name: 'q" b\\ s/ ä 😀', description: '1\n\t2' })).toBe(
      '{"format":1,"kind":"exercise","id":"x","name":"q\\" b\\\\ s/ ä 😀","category":"warmup",' +
      '"duration":"1m","description":"1\\n\\t2"}')
  })

  it.each([0x00, 0x08, 0x0c, 0x0d, 0x1f, 0xd800, 0xdc00])('refuses to write code unit %i', (code) => {
    expect(() => compact({ ...minimal, name: `a${String.fromCharCode(code)}b` })).toThrow()
  })
})
