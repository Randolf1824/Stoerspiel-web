// SPDX-License-Identifier: GPL-3.0-or-later
// The one timestamp notation of SPEC 5.3: YYYY-MM-DDThh:mm:ss±hh:mm

const PATTERN = new RegExp(
  '^((?:19|[2-9][0-9])[0-9]{2})-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])' +
  'T(?:[01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9]' +
  '(?!-00:00)[+-](?:(?:0[0-9]|1[0-7]):[0-5][0-9]|18:00)$',
)

/** True only for the exact notation and a day that exists. */
export function isValidTimestamp(text: string): boolean {
  const match = PATTERN.exec(text)
  if (!match) return false
  const [, year, month, day] = match
  // Day 0 of the following month is the last day of this one; years are >= 1900, so Date.UTC takes them as is.
  return Number(day) <= new Date(Date.UTC(Number(year), Number(month), 0)).getUTCDate()
}

const pad = (value: number) => String(value).padStart(2, '0')

/**
 * The notation for an instant seen at an offset east of UTC in minutes. Fractions of a second are dropped.
 * Throws a RangeError if the year is not within 1900 to 9999.
 */
export function formatTimestamp(epochMs: number, offsetMinutes: number): string {
  const offset = Math.trunc(offsetMinutes)
  const local = new Date(epochMs + offset * 60_000)
  const year = local.getUTCFullYear()
  if (!(year >= 1900 && year <= 9999)) throw new RangeError(`year out of range: ${year}`)
  const sign = offset < 0 ? '-' : '+'
  const distance = Math.abs(offset)
  return `${year}-${pad(local.getUTCMonth() + 1)}-${pad(local.getUTCDate())}` +
    `T${pad(local.getUTCHours())}:${pad(local.getUTCMinutes())}:${pad(local.getUTCSeconds())}` +
    `${sign}${pad(Math.floor(distance / 60))}:${pad(distance % 60)}`
}

/** Local time of the device with its offset. */
export function timestampOf(date: Date): string {
  return formatTimestamp(date.getTime(), -date.getTimezoneOffset())
}
