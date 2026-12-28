// SPDX-License-Identifier: GPL-3.0-or-later
// The texts for the codes of SPEC 4.11, shared by the editors and the broken files of the library
// (ErrorTexts.kt and FileMessages.kt of the app). The arguments are masked already (SPEC 4.8).
import { t } from '../../../i18n'

type Args = Readonly<Record<string, string>>

const kilobytes = (limit: string | undefined) => String(Math.floor((Number(limit) || 0) / 1024))

/** What an editor shows; a code without a text of its own is shown as it is. */
export function errorMessage(code: string, args: Args): string {
  const arg = (name: string) => args[name] ?? ''
  switch (code) {
    case 'string.length': return t('error_string_length', arg('min'), arg('max'))
    case 'string.blank': return t('error_blank')
    case 'security.control_char': return t('error_control_char')
    case 'security.bidi_char': return t('error_bidi_char')
    case 'id.invalid': return t('error_id_invalid')
    case 'id.taken': return t('error_id_taken')
    case 'name.taken': return t('error_name_taken')
    case 'duration.syntax': return t('error_duration_syntax')
    case 'duration.out_of_range': return t('error_duration_range', arg('min'), arg('max'))
    case 'schema.missing_field': return t('error_category_missing')
    case 'array.empty': return t('error_array_empty')
    case 'security.too_many': return t('error_too_many', arg('limit'))
    case 'security.too_large': return t('error_too_large', kilobytes(args.limit))
    case 'uuid.invalid': return t('error_uuid_invalid')
    case 'timestamp.invalid': return t('error_timestamp_invalid')
    case 'history.duplicate_uuid': return t('error_duplicate_uuid', arg('uuid'))
    default: return t('error_other', code)
  }
}

const WORDS: Record<string, string> = {
  object: 'word_object', array: 'word_array', string: 'word_string', integer: 'word_integer',
  boolean: 'word_boolean', exercise: 'word_exercise', plan: 'word_plan', bundle: 'word_bundle',
  history: 'word_history', schedule: 'schedule_title',
}

/** What is wrong with a file. */
export function fileMessage(code: string, args: Args): string {
  const arg = (name: string) => args[name] ?? ''
  const word = (value: string) => {
    const key = Object.hasOwn(WORDS, value) ? WORDS[value] : undefined
    return key ? t(key) : value
  }
  switch (code) {
    case 'duration.syntax': return t('file_duration_syntax')
    case 'security.too_large': return t('file_too_large', kilobytes(args.limit))
    case 'json.syntax': return t('file_json_syntax')
    case 'json.encoding': return t('file_json_encoding')
    case 'json.root_not_object': return t('file_root_not_object')
    case 'json.null_forbidden': return t('file_null')
    case 'json.not_integer': return t('file_not_integer')
    case 'json.int_out_of_range': return t('file_int_range')
    case 'security.duplicate_key': return t('file_duplicate_key')
    case 'security.depth_exceeded': return t('file_depth')
    case 'security.too_many': return t('error_too_many', arg('limit'))
    case 'schema.missing_field': return t('file_missing_field', arg('field'))
    case 'schema.wrong_type': return t('file_wrong_type', word(arg('expected')))
    case 'schema.unknown_field': return t('file_unknown_field', arg('field'))
    case 'schema.unsupported_format': return t('file_format', arg('found'))
    case 'schema.wrong_kind': return t('file_kind', word(arg('expected')), word(arg('found')))
    case 'value.unknown_enum': return t('file_unknown_value', arg('value'))
    case 'value.duplicate_enum': return t('file_duplicate_value', arg('value'))
    case 'value.out_of_range': return t('file_value_range', arg('min'), arg('max'))
    case 'array.empty': return t('file_array_empty')
    case 'id.filename_mismatch': return t('file_name_mismatch', arg('id'))
    case 'point.invalid': return t('file_point')
    case 'spin.conflict': return t('file_spin')
    case 'ref.unresolved': return t('file_unresolved', arg('id'))
    case 'bundle.duplicate_id': return t('file_duplicate_id', arg('id'))
    case 'bundle.unused_exercise': return t('file_unused_exercise', arg('id'))
    case 'plan.pause_after_last': return t('plan_pause_ignored')
    case 'share.corrupt': return t('file_share_corrupt')
    case 'file.unreadable': return t('file_unreadable')
    case 'schedule.unknown_day': return t('file_unknown_day', arg('day'))
    // The rest reads the same in an editor.
    default: return errorMessage(code, args)
  }
}
