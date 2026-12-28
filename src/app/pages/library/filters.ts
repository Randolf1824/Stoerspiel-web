// SPDX-License-Identifier: GPL-3.0-or-later
// The exercise filters of the library and of the picker (SPEC 6.1) with their words.
import type { ExerciseFilter } from '../../../core/library/library'
import { CATEGORIES, PLAY_STYLES, RUBBERS } from '../../../core/model'
import type { Category, PlayStyle, Rubber } from '../../../core/model'

export interface Filters {
  categories: Category[]
  playStyles: PlayStyle[]
  rubbers: Rubber[]
}

export const noFilters = (): Filters => ({ categories: [], playStyles: [], rubbers: [] })

export const isFiltered = (filters: Filters): boolean =>
  filters.categories.length + filters.playStyles.length + filters.rubbers.length > 0

export const asQuery = (filters: Filters, query: string): ExerciseFilter => ({ ...filters, query })

export const categoryKey = (value: Category) => `category_${value}`
export const playStyleKey = (value: PlayStyle) => `play_style_${value}`
export const rubberKey = (value: Rubber) => `rubber_${value}`

export const FILTER_GROUPS = [
  { field: 'categories', title: 'library_category', values: CATEGORIES, key: categoryKey },
  { field: 'playStyles', title: 'library_play_style', values: PLAY_STYLES, key: playStyleKey },
  { field: 'rubbers', title: 'library_rubber', values: RUBBERS, key: rubberKey },
] as const

export type FilterField = (typeof FILTER_GROUPS)[number]['field']

export function toggled(filters: Filters, field: FilterField, value: string): Filters {
  const current: readonly string[] = filters[field]
  const next = current.includes(value) ? current.filter((v) => v !== value) : [...current, value]
  // The value comes from the group of this field.
  return { ...filters, [field]: next } as Filters
}
