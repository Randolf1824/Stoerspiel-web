// SPDX-License-Identifier: GPL-3.0-or-later
// What gets written: field order of the SPEC tables, omissions and ordering (SPEC 4.1). All keys are fixed names.
// An undefined value is never written.
import { formatDuration } from '../duration'
import {
  PLAY_STYLES, RUBBERS, SPINS, WEEKDAYS,
  type Arrow, type Bundle, type Diagram, type Document, type Exercise, type History, type HistoryEntry,
  type HistoryExercise, type Marker, type Plan, type PlanEntry, type Point, type Schedule, type StrokeLabel,
} from '../model'

export type Tree = string | number | boolean | Tree[] | { [key: string]: Tree }
type Fields = { [key: string]: Tree }

const FORMAT = 1

function tree(fields: Record<string, Tree | undefined>): Fields {
  const result: Fields = {}
  for (const [name, value] of Object.entries(fields)) if (value !== undefined) result[name] = value
  return result
}

const nonEmpty = <T extends Tree[] | Fields | string>(value: T): T | undefined =>
  Object.keys(value).length > 0 ? value : undefined

const text = (value: string | undefined) => (value === '' ? undefined : value)

/** Each value once, in the order of SPEC 4.3. */
const enumList = (order: readonly string[], values: readonly string[]) =>
  nonEmpty(order.filter((value) => values.includes(value)))

const coordinates = (point: Point) => [point.x, point.y]

const arrow = (a: Arrow) => tree({
  from: coordinates(a.from),
  to: coordinates(a.to),
  n: a.n,
  hand: a.hand,
  stroke: a.stroke,
  spin: enumList(SPINS, a.spin),
  bend: a.bend === 0 ? undefined : a.bend,
  both: a.both || undefined,
  times: a.times === 1 ? undefined : a.times,
  also: nonEmpty([...a.also]),
})

const strokeLabel = (s: StrokeLabel) => tree({ pos: coordinates(s.pos), hand: s.hand, stroke: s.stroke })
const marker = (m: Marker) => tree({ pos: coordinates(m.pos), label: m.label })

const diagram = (d: Diagram) => tree({
  players: nonEmpty(tree({
    a: d.playerA && coordinates(d.playerA),
    b: d.playerB && coordinates(d.playerB),
  })),
  arrows: nonEmpty(d.arrows.map(arrow)),
  strokes: nonEmpty(d.strokes.map(strokeLabel)),
  markers: nonEmpty(d.markers.map(marker)),
})

const exercise = (e: Exercise) => tree({
  id: e.id,
  name: e.name,
  category: e.category,
  play_styles: enumList(PLAY_STYLES, e.playStyles),
  rubbers: enumList(RUBBERS, e.rubbers),
  duration: formatDuration(e.duration),
  player_switch: e.playerSwitch || undefined,
  language: e.language,
  description: text(e.description),
  diagram: e.diagram && nonEmpty(diagram(e.diagram)),
})

/** `player_switch` is an override here and is written even if it is false. */
const planEntry = (e: PlanEntry) => tree({
  exercise: e.exercise,
  duration: e.duration === undefined ? undefined : formatDuration(e.duration),
  player_switch: e.playerSwitch,
  pause_after: e.pauseAfter === undefined ? undefined : formatDuration(e.pauseAfter),
})

const plan = (p: Plan) => tree({
  id: p.id,
  name: p.name,
  language: p.language,
  description: text(p.description),
  entries: p.entries.map(planEntry),
})

const bundle = (b: Bundle) => tree({ plan: plan(b.plan), exercises: b.exercises.map(exercise) })

const schedule = (s: Schedule) => tree({
  days: nonEmpty(tree(Object.fromEntries(WEEKDAYS.map((day) => [day, s.days[day]])))),
})

const historyExercise = (e: HistoryExercise) =>
  tree({ id: e.id, name: e.name, active: formatDuration(e.active), skipped: e.skipped })

/** `aborted` and `skipped` have no default and are written even if they are false (SPEC 5.3). */
const historyEntry = (e: HistoryEntry) => tree({
  uuid: e.uuid,
  started_at: e.startedAt,
  plan_id: e.planId,
  plan_name: e.planName,
  total_duration: formatDuration(e.totalDuration),
  aborted: e.aborted,
  partner: text(e.partner),
  note: text(e.note),
  exercises: e.exercises.map(historyExercise),
})

const history = (h: History) => tree({ exported_at: h.exportedAt, entries: h.entries.map(historyEntry) })

function fields(doc: Document): Fields {
  switch (doc.kind) {
    case 'exercise': return exercise(doc)
    case 'plan': return plan(doc)
    case 'bundle': return bundle(doc)
    case 'schedule': return schedule(doc)
    case 'history': return history(doc)
  }
}

export function toTree(doc: Document): Tree {
  return { format: FORMAT, kind: doc.kind, ...fields(doc) }
}
