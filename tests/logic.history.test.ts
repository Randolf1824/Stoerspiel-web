// SPDX-License-Identifier: GPL-3.0-or-later
// SPEC 5.2 and 6.7: result, form, overview, export.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { historyCsv } from '@/core/history/csv'
import { exportHistory } from '@/core/history/export'
import { historyFileDate, historyJsonName, importableNames } from '@/core/history/files'
import { applyHistoryForm, validateHistoryForm } from '@/core/history/form'
import { mergeHistory } from '@/core/history/merge'
import { exerciseCount, months, monthSummary, partnerSuggestions } from '@/core/history/overview'
import { trainingResult } from '@/core/history/trainingResult'
import type { Bundle, HistoryEntry, HistoryExercise } from '@/core/model'
import { importDocument } from '@/core/security/safeImporter'
import { phases, Sequencer } from '@/core/sequencer/sequencer'

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const played = (name: string, active = 60, skipped = false): HistoryExercise =>
  ({ id: 'a', name, active, skipped })
const entry = (n = 1, extra: Partial<HistoryEntry> = {}): HistoryEntry => ({
  uuid: uuid(n), startedAt: '2026-10-21T18:05:00+02:00', planId: 'p', planName: 'Grundlagen', totalDuration: 60,
  aborted: false, exercises: [played('Falkenberg')], ...extra,
})
const exportedAt = '2026-10-22T19:30:00+02:00'

describe('training result', () => {
  const exercise = (id: string, duration: number, playerSwitch = false) => ({
    kind: 'exercise' as const, id, name: `Übung ${id}`, category: 'warmup' as const, duration, playStyles: [],
    rubbers: [], playerSwitch,
  })
  const bundle: Bundle = {
    kind: 'bundle',
    plan: {
      kind: 'plan', id: 'p', name: 'Mein Plan',
      entries: [{ exercise: 'a', pauseAfter: 60 }, { exercise: 'b' }, { exercise: 'a', playerSwitch: false }],
    },
    exercises: [exercise('a', 30, true), exercise('b', 20)],
  }
  const result = (train: (s: Sequencer) => void) => {
    const exercises = new Map(bundle.exercises.map((e) => [e.id, e]))
    const s = new Sequencer(phases(bundle.plan.entries, exercises, 5), false)
    s.start(0)
    train(s)
    return trainingResult(bundle, 5, s.state, exportedAt, uuid(1), true)
  }

  it('counts every entry of the plan', () => {
    const whole = result((s) => s.tick(1_000_000))
    expect(whole.totalDuration).toBe(110)
    expect(whole.exercises.map((e) => [e.active, e.skipped])).toEqual([[60, false], [20, false], [30, false]])
  })

  it('keeps the time of skipped and interrupted exercises and rounds down', () => {
    const skipped = result((s) => {
      s.skip(5000 + 30_000 + 10_900)
      s.tick(50_000)
    })
    expect(skipped.exercises.map((e) => [e.active, e.skipped])).toEqual([[40, true], [0, true], [0, true]])
    const inPause = result((s) => s.tick(5000 + 60_000 + 10_000))
    expect(inPause.exercises.map((e) => e.skipped)).toEqual([false, true, true])
  })

  it('caps at 24 hours', () => {
    const state = {
      index: 0, elapsedMs: 0, remainingMs: 0, paused: true, finished: false,
      activeMs: [86_405_000, 7000, -5000], skipped: [],
    }
    const capped = trainingResult(bundle, 5, state, exportedAt, uuid(1), true)
    expect(capped.exercises.map((e) => e.active)).toEqual([86_400, 7, 0])
    expect(capped.totalDuration).toBe(86_400)
  })
})

describe('form', () => {
  it('cleans partner and note', () => {
    expect(validateHistoryForm({ partner: ' \u{a0}\t', note: '\r\n \u{85}\n' })).toEqual({ ok: true })
    expect(validateHistoryForm({ partner: ' Jo\u{d800}nas\u{85}', note: 'a\r\nb\rc' }))
      .toEqual({ ok: true, partner: 'Jonas', note: 'a\nb\nc' })
    expect(applyHistoryForm(entry(1, { partner: 'x', note: 'y' }), { note: 'z' })).toEqual(entry(1, { note: 'z' }))
  })

  it('reports problems at their field', () => {
    const codes = (partner: string, note: string) => {
      const r = validateHistoryForm({ partner, note })
      return r.ok ? [] : r.errors.map((e) => `${e.field}:${e.code}`)
    }
    expect(codes('a'.repeat(81), 'a'.repeat(2001))).toEqual(['partner:string.length', 'note:string.length'])
    expect(codes('a\nb', 'a\nb')).toEqual(['partner:security.control_char'])
    expect(codes('a\u{202e}b', '')).toEqual(['partner:security.bidi_char'])
    expect(codes('😀'.repeat(80), '')).toEqual([])
  })
})

describe('overview', () => {
  it('counts exercises and hides skipped ones of an aborted training', () => {
    const exercises = [played('A'), played('B', 0, true)]
    expect(exerciseCount(entry(1, { exercises }))).toEqual({ completed: 1, total: 2, skipped: 1 })
    expect(exerciseCount(entry(1, { exercises, aborted: true })).skipped).toBeNull()
  })

  it('sorts by local time and groups by month', () => {
    const entries = [
      entry(1, { startedAt: '2026-10-25T02:10:00+01:00' }),
      entry(2, { startedAt: '2026-10-25T02:30:00+02:00', totalDuration: 30 }),
      entry(3, { startedAt: '2025-12-31T23:59:59+01:00' }),
    ]
    expect(months(entries).map((m) => [m.year, m.month, m.entries.map((e) => e.uuid)])).toEqual([
      [2026, 10, [uuid(2), uuid(1)]], [2025, 12, [uuid(3)]],
    ])
    expect(monthSummary(entries, new Date(2027, 0, 1)))
      .toEqual({ year: 2026, month: 10, trainings: 2, hours: 0, minutes: 1, otherYear: true })
    expect(monthSummary([], new Date())).toBeNull()
  })

  it('suggests at most five partners, last used first, in their last spelling', () => {
    const list = ['Jonas', 'Anna', ' jonas ', undefined, '  ', 'Änne', 'Bo', 'Cem', 'Dora', 'Emil']
      .map((partner, i) => entry(i, { startedAt: `2026-10-${i + 10}T10:00:00+02:00`, partner }))
    expect(partnerSuggestions(list, '')).toEqual(['Emil', 'Dora', 'Cem', 'Bo', 'Änne'])
    expect(partnerSuggestions(list, ' JO')).toEqual(['jonas'])
  })
})

describe('export', () => {
  it('writes the example of the spec byte for byte', () => {
    const example = new URL('../testdata/valid/history/spec-example.json', import.meta.url)
    const bytes = new Uint8Array(readFileSync(example))
    const read = importDocument(bytes, 'history')
    if (!read.ok || read.document.kind !== 'history') throw new Error('unreadable')
    const result = exportHistory(read.document.entries, read.document.exportedAt)
    expect(result.type === 'ready' && result.json).toEqual(bytes)
  })

  it('refuses what an import would refuse', () => {
    expect(exportHistory([entry(1), entry(1)], exportedAt)).toMatchObject({
      type: 'refused', issues: [{ code: 'history.duplicate_uuid' }],
    })
    for (const note of ['a\u{0}', '\u{d800}', '\u{202e}']) {
      expect(exportHistory([entry(1, { note })], exportedAt).type, note).toBe('refused')
    }
  })

  it('takes at most 10000 trainings', () => {
    const many = (count: number) => Array.from({ length: count }, (_, i) => entry(i))
    expect(exportHistory(many(10_000), exportedAt).type).toBe('ready')
    expect(exportHistory(many(10_001), exportedAt).type).toBe('tooLarge')
  }, 60_000)

  it('writes a CSV file with protected texts', () => {
    const bom = String.fromCharCode(0xfeff)
    const csv = historyCsv([entry(1, {
      totalDuration: 2480, aborted: true, planName: 'Vorhand "kurz"', partner: '+4930', note: 'gut\nweiter; so',
      exercises: [played('@A'), played('Block; lang'), played('Aufschlag', 0, true)],
    })])
    const header = '"date","time","plan","active_time","aborted","exercises_completed","exercises_total",' +
      '"partner","note","exercises"'
    const line = '"2026-10-21","18:05","Vorhand ""kurz""","0:41:20","true","2","3","\'+4930","gut\nweiter; so",' +
      '"\'@A; Block, lang; Aufschlag"'
    expect(csv).toBe(`${bom}${header}\r\n${line}\r\n`)
  })

  it('names the files by date and offers only exports', () => {
    expect(historyJsonName(new Date(2026, 2, 4))).toBe('training-log-2026-03-04.json')
    expect(importableNames([
      'training-log-2025-12-31.json', 'training-log-2026-10-21.csv', 'training-log-2026-10-21.json',
      'training-log-2026-10-21.json.tmp', '../training-log-2026-10-21.json',
    ])).toEqual(['training-log-2026-10-21.json', 'training-log-2025-12-31.json'])
    expect(historyFileDate('training-log-2028-02-29.json')).toBe('2028-02-29')
    expect(historyFileDate('training-log-2026-02-31.json')).toBeNull()
  })

  it('merges by uuid', () => {
    const file = { kind: 'history' as const, exportedAt, entries: [entry(1), entry(2)] }
    expect(mergeHistory(file, new Set([uuid(1)]))).toEqual({ added: [entry(2)], known: 1 })
  })
})
