// SPDX-License-Identifier: GPL-3.0-or-later
// What the start page shows (SPEC 6.0), ported from the Android TodayViewModel.
import { clockTime, planTotal } from '../../../core/library/library'
import type { Plan, Seconds } from '../../../core/model'
import { resolveToday, type TodayHint } from '../../../core/schedule/schedule'
import type { Locale } from '../../../i18n'
import { documents, exerciseMap, type LibraryState } from '../../library/library'

export interface TodayPlan { id: string; name: string; entries: number; total: string }

export interface TodayModel {
  status: 'loading' | 'failed' | 'noPlans' | 'ready'
  /** the plan of the day; `exercises` are their names */
  due?: TodayPlan & { exercises: string[] }
  /** the other plans that can be started */
  plans: TodayPlan[]
  notice?: TodayHint
}

export function todayModel(state: LibraryState, date: Date, countdown: Seconds | null, language: Locale): TodayModel {
  if (state.status !== 'ready') return { status: state.status, plans: [] }
  const { library } = state
  const exercises = exerciseMap(library)
  const collator = new Intl.Collator(language)
  const plans = documents(library.plans).sort((a, b) => collator.compare(a.name, b.name))
  const file = library.schedule
  const invalid = file !== null && file.status !== 'valid'
  const today = resolveToday(date, file?.status === 'valid' ? file.document : null, invalid, plans, exercises)
  const row = (plan: Plan): TodayPlan => ({
    id: plan.id,
    name: plan.name,
    entries: plan.entries.length,
    total: clockTime(planTotal(plan.entries, exercises, countdown).duration),
  })
  switch (today.type) {
    case 'noPlans':
      // An invalid schedule is announced even when there is nothing to choose (SPEC 4.10).
      return { status: 'noPlans', plans: [], notice: invalid ? { type: 'scheduleInvalid' } : undefined }
    case 'due':
      return {
        status: 'ready',
        // A plan that is due can be started, so all its exercises exist.
        due: { ...row(today.plan), exercises: today.plan.entries.map((e) => exercises.get(e.exercise)?.name ?? '') },
        plans: today.others.map(row),
      }
    case 'choose':
      return { status: 'ready', plans: today.plans.map(row), notice: today.hint }
  }
}

/** Weekday and date in the language of the texts, such as "Donnerstag, 17. Dezember". */
export const dateLabel = (date: Date, language: Locale): string =>
  new Intl.DateTimeFormat(language, { weekday: 'long', day: 'numeric', month: 'long' }).format(date)

/** Date and time of a timestamp of SPEC 5.3, as the clock showed them where it was written. */
export const startedLabel = (startedAt: string, language: Locale): string =>
  new Intl.DateTimeFormat(language, {
    day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC',
  }).format(new Date(`${startedAt.slice(0, 19)}Z`))
