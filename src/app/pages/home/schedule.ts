// SPDX-License-Identifier: GPL-3.0-or-later
// The week schedule while it is edited (SPEC 6.8), ported from the Android ScheduleViewModel.
import { computed, ref, shallowRef, watch, type Ref } from 'vue'
import { WEEKDAYS, type Schedule, type Weekday } from '../../../core/model'
import { isStartable } from '../../../core/schedule/schedule'
import { documents, exerciseMap, type Library } from '../../library/library'

export interface DayRow {
  day: Weekday
  planId?: string
  /** the name of the plan, or its id if there is no such plan */
  planName?: string
  problem?: 'missing' | 'notStartable'
}

/** A row per weekday, Monday first. */
export function dayRows(library: Library | null, chosen: Schedule['days']): DayRow[] {
  const exercises = library ? exerciseMap(library) : new Map()
  const plans = library ? documents(library.plans) : []
  return WEEKDAYS.map((day): DayRow => {
    const id = chosen[day]
    if (id === undefined) return { day }
    const plan = plans.find((p) => p.id === id)
    const problem = !plan ? 'missing' : isStartable(plan, exercises) ? undefined : 'notStartable'
    return { day, planId: id, planName: plan?.name ?? id, problem }
  })
}

/** The rows of the saved schedule; they follow the folder, unlike the form below. */
export const savedDayRows = (library: Library | null): DayRow[] =>
  dayRows(library, library?.schedule?.status === 'valid' ? library.schedule.document.days : {})

export type SaveSchedule = (schedule: Schedule, replaceInvalid: boolean) => Promise<'saved' | 'refused' | 'failed'>

export function createScheduleForm(library: Ref<Library | null>, store: SaveSchedule) {
  const loaded = ref(false)
  const chosen = shallowRef<Schedule['days']>({})
  let initial: Schedule['days'] = {}
  /** there is a schedule file the app cannot read; saving replaces it (SPEC 4.10) */
  const invalidFile = ref(false)
  const droppedFields = shallowRef<string[]>([])
  const saving = ref(false)
  const saveFailed = ref(false)
  const replaceAsked = ref(false)

  // Read once: what the folder says later must not undo the choices.
  watch(library, (value) => {
    if (!value || loaded.value) return
    const file = value.schedule
    if (file?.status === 'valid') {
      initial = chosen.value = file.document.days
      droppedFields.value = file.warnings
        .flatMap((w) => (w.code === 'schema.unknown_field' && w.args.field ? [w.args.field] : []))
    } else invalidFile.value = file !== null
    loaded.value = true
  }, { immediate: true })

  const days = computed(() => dayRows(library.value, chosen.value))

  const dirty = computed(() => WEEKDAYS.some((day) => chosen.value[day] !== initial[day]))

  /** `id` is null for "no training". */
  function choose(day: Weekday, id: string | null): void {
    const next = { ...chosen.value }
    if (id === null) delete next[day]
    else next[day] = id
    chosen.value = next
    saveFailed.value = false
  }

  /** True if the file has been written. */
  async function save(replace: boolean): Promise<boolean> {
    if (saving.value || !loaded.value) return false
    replaceAsked.value = invalidFile.value && !replace
    if (replaceAsked.value) return false
    saving.value = true
    saveFailed.value = false
    const entries = WEEKDAYS.flatMap((day) => (chosen.value[day] ? [[day, chosen.value[day]]] : []))
    const days = Object.fromEntries(entries) as Schedule['days']
    const result = await store({ kind: 'schedule', days }, replace)
    saving.value = false
    // The file became unreadable since it was loaded.
    if (result === 'refused') invalidFile.value = replaceAsked.value = true
    saveFailed.value = result === 'failed'
    return result === 'saved'
  }

  return { loaded, days, dirty, invalidFile, droppedFields, saving, saveFailed, replaceAsked, choose, save }
}
