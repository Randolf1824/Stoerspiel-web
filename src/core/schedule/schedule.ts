// SPDX-License-Identifier: GPL-3.0-or-later
// What the start page offers (SPEC 6.0, cases 2 to 4).
import { WEEKDAYS } from '../model'
import type { Exercise, Plan, Schedule, Weekday } from '../model'

/** The weekday of the local date. */
export const weekdayOf = (date: Date): Weekday => WEEKDAYS[(date.getDay() + 6) % 7]!

/** A plan can be shown but not started while one of its exercises is missing (SPEC 4.8). */
export const isStartable = (plan: Plan, exercises: ReadonlyMap<string, Exercise>): boolean =>
  plan.entries.every((entry) => exercises.has(entry.exercise))

/** Why the start page does not show the plan that should be due. */
export type TodayHint =
  | { type: 'planMissing'; id: string }
  | { type: 'planNotStartable'; name: string }
  | { type: 'scheduleInvalid' }

export type Today =
  | { type: 'due'; plan: Plan; others: Plan[] }
  | { type: 'choose'; plans: Plan[]; hint?: TodayHint }
  | { type: 'noPlans' }

/**
 * `schedule` is null if there is no readable one, `scheduleInvalid` says that there is a file that cannot be read.
 * Plans keep the order in which they were given.
 */
export function resolveToday(
  date: Date,
  schedule: Schedule | null,
  scheduleInvalid: boolean,
  plans: readonly Plan[],
  exercises: ReadonlyMap<string, Exercise>,
): Today {
  if (plans.length === 0) return { type: 'noPlans' }
  const startable = plans.filter((plan) => isStartable(plan, exercises))
  if (scheduleInvalid) return { type: 'choose', plans: startable, hint: { type: 'scheduleInvalid' } }
  const id = schedule?.days[weekdayOf(date)]
  if (id === undefined) return { type: 'choose', plans: startable }
  const plan = plans.find((candidate) => candidate.id === id)
  if (!plan) return { type: 'choose', plans: startable, hint: { type: 'planMissing', id } }
  if (!startable.includes(plan)) {
    return { type: 'choose', plans: startable, hint: { type: 'planNotStartable', name: plan.name } }
  }
  return { type: 'due', plan, others: startable.filter((other) => other !== plan) }
}
