// SPDX-License-Identifier: GPL-3.0-or-later
// Deleting a training, with "Undo" (SPEC 6.1, 6.7).
import { t } from '../../i18n'
import { showSnackbar } from '../../ui/snackbar'
import type { HistoryRepository } from './repository'

/** false if it failed; ask before. */
export async function deleteTraining(history: HistoryRepository, uuid: string): Promise<boolean> {
  const state = history.state.value
  const entry = state.status === 'ready' ? state.entries.find((e) => e.uuid === uuid) : undefined
  if (!(await history.delete(uuid))) return false
  if (entry) {
    showSnackbar(t('undo_deleted_training', entry.planName), {
      actionLabel: t('undo_action'),
      onAction: () => void history.add(entry).then((ok) => {
        if (!ok) showSnackbar(t('undo_failed', entry.planName), { error: true })
      }),
    })
  }
  return true
}
