// SPDX-License-Identifier: GPL-3.0-or-later
// Typed access to a parsed document. All readers report their own issues and return undefined on failure.
import { DURATION_RANGES, formatDuration, parseDuration, type DurationRange } from '../duration'
import { isValidId, isValidUuid } from '../ids'
import { member, type JsonMember, type JsonNode, type JsonObject } from '../json/node'
import type { Issue, Point, Seconds, Severity } from '../model'
import { isValidTimestamp } from '../timestamp'
import { masked, textProblems, type TextLength } from './textRules'

/** Kept per severity and document (SPEC 4.8), so that a large hostile file cannot fill the memory. */
const MAX_ISSUES = 1000

export interface Range { min: number; max: number }

type Args = Record<string, string>

/** Collects the issues of one document. */
export class Issues {
  readonly all: Issue[] = []
  private readonly counts: Record<Severity, number> = { error: 0, warning: 0 }

  get hasErrors(): boolean {
    return this.counts.error > 0
  }

  add(severity: Severity, code: string, path: string, at: { line: number; column: number }, args: Args = {}): void {
    if (this.counts[severity] === MAX_ISSUES) return
    this.counts[severity]++
    const safe = Object.fromEntries(Object.entries(args).map(([key, value]) => [key, masked(value)]))
    this.all.push({ code, path, line: at.line, column: at.column, severity, args: safe })
  }
}

/** A value together with its field path. */
export class Value {
  readonly node: JsonNode
  readonly path: string
  readonly issues: Issues

  constructor(node: JsonNode, path: string, issues: Issues) {
    this.node = node
    this.path = path
    this.issues = issues
  }

  error(code: string, args?: Args): void {
    this.issues.add('error', code, this.path, this.node, args)
  }

  warning(code: string, args?: Args): void {
    this.issues.add('warning', code, this.path, this.node, args)
  }

  private wrongType(expected: 'object' | 'array' | 'string' | 'integer' | 'boolean'): undefined {
    this.error('schema.wrong_type', { expected })
    return undefined
  }

  string(): string | undefined {
    return this.node.type === 'string' ? this.node.value : this.wrongType('string')
  }

  boolean(): boolean | undefined {
    return this.node.type === 'bool' ? this.node.value : this.wrongType('boolean')
  }

  int(range: Range): number | undefined {
    if (this.node.type !== 'int') return this.wrongType('integer')
    const value = this.node.value
    if (value >= range.min && value <= range.max) return value
    this.error('value.out_of_range', { min: String(range.min), max: String(range.max) })
    return undefined
  }

  obj(): Fields | undefined {
    return this.node.type === 'object' ? new Fields(this.node, this.path, this.issues) : this.wrongType('object')
  }

  private item(node: JsonNode, index: number): Value {
    return new Value(node, `${this.path}[${index}]`, this.issues)
  }

  /** The elements of an array; `max` is the count limit of SPEC 4.9. */
  list(max = Infinity): Value[] | undefined {
    if (this.node.type !== 'array') return this.wrongType('array')
    if (this.node.items.length > max) this.error('security.too_many', { limit: String(max) })
    return this.node.items.map((node, index) => this.item(node, index))
  }

  /** Like `list`, but a list over `max` is not looked into (SPEC 4.8, training log) and gives undefined. */
  listWithin(max: number): Value[] | undefined {
    if (this.node.type !== 'array' || this.node.items.length <= max) return this.list()
    this.error('security.too_many', { limit: String(max) })
    return undefined
  }

  enumValue<T extends string>(values: readonly T[]): T | undefined {
    const text = this.string()
    if (text === undefined) return undefined
    const found = values.find((value) => value === text)
    if (found === undefined) this.error('value.unknown_enum', { value: text })
    return found
  }

  /** A list of distinct enum values, returned in the order of SPEC 4.3. */
  enumList<T extends string>(values: readonly T[]): T[] {
    const seen = new Set<T>()
    const repeated = new Set<T>()
    for (const item of this.list() ?? []) {
      const entry = item.enumValue(values)
      if (entry === undefined) continue
      // One issue per value, at its second occurrence.
      if (seen.has(entry) && !repeated.has(entry)) {
        repeated.add(entry)
        item.error('value.duplicate_enum', { value: entry })
      }
      seen.add(entry)
    }
    return values.filter((value) => seen.has(value))
  }

  private checked(isValid: (text: string) => boolean, code: string): string | undefined {
    const text = this.string()
    if (text === undefined || isValid(text)) return text
    this.error(code)
    return undefined
  }

  id(): string | undefined {
    return this.checked(isValidId, 'id.invalid')
  }

  /** The id if this value is a valid one, without reporting anything. */
  peekId(): string | undefined {
    return this.node.type === 'string' && isValidId(this.node.value) ? this.node.value : undefined
  }

  uuid(): string | undefined {
    return this.checked(isValidUuid, 'uuid.invalid')
  }

  timestamp(): string | undefined {
    return this.checked(isValidTimestamp, 'timestamp.invalid')
  }

  duration(range: DurationRange = 'training'): Seconds | undefined {
    const text = this.string()
    if (text === undefined) return undefined
    const result = parseDuration(text, range)
    if (result.ok) return result.seconds
    if (result.error === 'syntax') {
      this.error('duration.syntax')
    } else {
      const { min, max } = DURATION_RANGES[range]
      this.error('duration.out_of_range', { min: formatDuration(min), max: formatDuration(max) })
    }
    return undefined
  }

  /** Free text with a length in code points and the content rules of SPEC 4.9. */
  text(length: TextLength, multiline = false): string | undefined {
    const text = this.string()
    if (text === undefined) return undefined
    for (const problem of textProblems(text, length, multiline)) this.error(problem.code, problem.args)
    return text
  }

  /** An array of exactly two integers within `x` and `y`; anything else is `point.invalid`. */
  point(x: Range, y: Range): Point | undefined {
    const items = this.node.type === 'array' ? this.node.items : undefined
    if (items?.length !== 2 || items.some((item) => item.type !== 'int')) {
      this.error('point.invalid')
      return undefined
    }
    const px = this.item(items[0], 0).int(x)
    const py = this.item(items[1], 1).int(y)
    return px !== undefined && py !== undefined ? { x: px, y: py } : undefined
  }
}

/** The members of an object. Every field that is read counts as known; `done` warns about all others. */
export class Fields {
  readonly issues: Issues
  private readonly node: JsonObject
  private readonly path: string
  private readonly known = new Set<string>()

  constructor(node: JsonObject, path: string, issues: Issues) {
    this.node = node
    this.path = path
    this.issues = issues
  }

  private pathOf(name: string): string {
    return this.path === '' ? name : `${this.path}.${name}`
  }

  optional(name: string): Value | undefined {
    this.known.add(name)
    const node = member(this.node, name)
    return node && new Value(node, this.pathOf(name), this.issues)
  }

  required(name: string): Value | undefined {
    const value = this.optional(name)
    if (!value) this.issues.add('error', 'schema.missing_field', this.pathOf(name), this.node, { field: name })
    return value
  }

  /** Calls `report` for every member that was not read, and marks it as handled. */
  remaining(report: (path: string, entry: JsonMember) => void): void {
    for (const entry of this.node.members) {
      if (this.known.has(entry.name)) continue
      this.known.add(entry.name)
      report(masked(this.pathOf(entry.name)), entry)
    }
  }

  done(): void {
    this.remaining((path, entry) =>
      this.issues.add('warning', 'schema.unknown_field', path, entry, { field: entry.name }))
  }
}

/** Drops absent optional values, so that models never hold a key with the value undefined. */
export function compacted<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== undefined)) as T
}
