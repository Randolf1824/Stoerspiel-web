// SPDX-License-Identifier: GPL-3.0-or-later
// Domain model (SPEC 4). The order of the enum lists is the order in files.

export const CATEGORIES = ['warmup', 'footwork', 'technique', 'serve_return'] as const
export const PLAY_STYLES = ['attacker', 'defender', 'disruptor', 'allrounder'] as const
export const RUBBERS = ['inverted', 'short_pips', 'medium_pips', 'long_pips', 'anti'] as const
export const HANDS = ['fh', 'bh'] as const
export const STROKES = ['serve', 'counter', 'flip', 'block', 'topspin', 'push', 'defense'] as const
export const SPINS = ['top', 'back', 'side'] as const
export const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const
export const LANGUAGES = ['de', 'en'] as const
export const DOCUMENT_KINDS = ['exercise', 'plan', 'bundle', 'schedule', 'history'] as const

export type Category = (typeof CATEGORIES)[number]
export type PlayStyle = (typeof PLAY_STYLES)[number]
export type Rubber = (typeof RUBBERS)[number]
export type Hand = (typeof HANDS)[number]
export type Stroke = (typeof STROKES)[number]
export type Spin = (typeof SPINS)[number]
export type Weekday = (typeof WEEKDAYS)[number]
export type Language = (typeof LANGUAGES)[number]
export type DocumentKind = (typeof DOCUMENT_KINDS)[number]

/** Whole seconds. */
export type Seconds = number

/** Centimetres from the centre of the table (SPEC 4.5). */
export interface Point { x: number; y: number }

export interface Arrow {
  from: Point
  to: Point
  n?: number
  hand?: Hand
  stroke?: Stroke
  spin: Spin[]
  bend: number
  both: boolean
  times: number
  also: number[]
}
export interface StrokeLabel { pos: Point; hand?: Hand; stroke?: Stroke }
export interface Marker { pos: Point; label: string }
export interface Diagram {
  playerA?: Point
  playerB?: Point
  arrows: Arrow[]
  strokes: StrokeLabel[]
  markers: Marker[]
}

export interface Exercise {
  kind: 'exercise'
  id: string
  name: string
  category: Category
  /** per player */
  duration: Seconds
  playStyles: PlayStyle[]
  rubbers: Rubber[]
  playerSwitch: boolean
  language?: Language
  description?: string
  diagram?: Diagram
}

export interface PlanEntry {
  exercise: string
  /** undefined keeps the value of the exercise */
  duration?: Seconds
  playerSwitch?: boolean
  pauseAfter?: Seconds
}

export interface Plan {
  kind: 'plan'
  id: string
  name: string
  language?: Language
  description?: string
  entries: PlanEntry[]
}

export interface Bundle { kind: 'bundle'; plan: Plan; exercises: Exercise[] }

export interface Schedule { kind: 'schedule'; days: Partial<Record<Weekday, string>> }

export interface HistoryExercise { id: string; name: string; active: Seconds; skipped: boolean }

export interface HistoryEntry {
  uuid: string
  /** Exactly the notation of SPEC 5.3: YYYY-MM-DDThh:mm:ss±hh:mm */
  startedAt: string
  planId: string
  planName: string
  totalDuration: Seconds
  aborted: boolean
  partner?: string
  note?: string
  exercises: HistoryExercise[]
}

export interface History { kind: 'history'; exportedAt: string; entries: HistoryEntry[] }

export type Document = Exercise | Plan | Bundle | Schedule | History

export type Severity = 'error' | 'warning'

/** A problem found while reading data from outside (SPEC 4.8, 4.11). */
export interface Issue {
  code: string
  path: string
  line?: number
  column?: number
  severity: Severity
  args: Record<string, string>
}

export type ImportResult =
  | { ok: true; document: Document; warnings: Issue[] }
  | { ok: false; issues: Issue[] }
