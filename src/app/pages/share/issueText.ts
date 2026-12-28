// SPDX-License-Identifier: GPL-3.0-or-later
// The text for an error code of a file or a code (SPEC 4.11), as in the Android app.
import type { Issue } from '../../../core/model'
import { t } from '../../../i18n'

const PLAIN: Record<string, string> = {
  'duration.syntax': 'file_duration_syntax',
  'json.syntax': 'file_json_syntax',
  'json.encoding': 'file_json_encoding',
  'json.root_not_object': 'file_root_not_object',
  'json.null_forbidden': 'file_null',
  'json.not_integer': 'file_not_integer',
  'json.int_out_of_range': 'file_int_range',
  'security.duplicate_key': 'file_duplicate_key',
  'security.depth_exceeded': 'file_depth',
  'array.empty': 'file_array_empty',
  'point.invalid': 'file_point',
  'spin.conflict': 'file_spin',
  'plan.pause_after_last': 'plan_pause_ignored',
  'share.corrupt': 'file_share_corrupt',
  'file.unreadable': 'file_unreadable',
  // The rest reads the same in an editor.
  'string.blank': 'error_blank',
  'security.control_char': 'error_control_char',
  'security.bidi_char': 'error_bidi_char',
  'id.invalid': 'error_id_invalid',
  'id.taken': 'error_id_taken',
  'name.taken': 'error_name_taken',
  'uuid.invalid': 'error_uuid_invalid',
  'timestamp.invalid': 'error_timestamp_invalid',
}

const WITH_ARGUMENTS: Record<string, [key: string, ...args: string[]]> = {
  'security.too_many': ['error_too_many', 'limit'],
  'schema.missing_field': ['file_missing_field', 'field'],
  'schema.unknown_field': ['file_unknown_field', 'field'],
  'schema.unsupported_format': ['file_format', 'found'],
  'value.unknown_enum': ['file_unknown_value', 'value'],
  'value.duplicate_enum': ['file_duplicate_value', 'value'],
  'value.out_of_range': ['file_value_range', 'min', 'max'],
  'id.filename_mismatch': ['file_name_mismatch', 'id'],
  'ref.unresolved': ['file_unresolved', 'id'],
  'bundle.duplicate_id': ['file_duplicate_id', 'id'],
  'bundle.unused_exercise': ['file_unused_exercise', 'id'],
  'schedule.unknown_day': ['file_unknown_day', 'day'],
  'string.length': ['error_string_length', 'min', 'max'],
  'duration.out_of_range': ['error_duration_range', 'min', 'max'],
  'history.duplicate_uuid': ['error_duplicate_uuid', 'uuid'],
}

const WORDS = ['object', 'array', 'string', 'integer', 'boolean', 'exercise', 'plan', 'bundle', 'history']

/** The word for a JSON type or a `kind`; anything else, such as an unknown `kind`, stays as it is. */
function word(value: string): string {
  if (value === 'schedule') return t('schedule_title')
  return WORDS.includes(value) ? t(`word_${value}`) : value
}

export function fileMessage({ code, args }: Issue): string {
  const arg = (name: string) => String(args[name] ?? '')
  if (code === 'security.too_large') return t('file_too_large', String(Math.floor(Number(arg('limit')) / 1024)))
  if (code === 'schema.wrong_type') return t('file_wrong_type', word(arg('expected')))
  if (code === 'schema.wrong_kind') return t('file_kind', word(arg('expected')), word(arg('found')))
  const plain = PLAIN[code]
  if (plain) return t(plain)
  const filled = WITH_ARGUMENTS[code]
  if (!filled) return t('error_other', code)
  const [key, ...names] = filled
  return t(key, ...names.map(arg))
}
