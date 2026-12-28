// SPDX-License-Identifier: GPL-3.0-or-later
// The form after a training (SPEC 6.7). While a result waits, the app shows nothing else.
import { applyHistoryForm, validateHistoryForm, type HistoryForm, type HistoryFormError } from '../core/history/form'
import type { HistoryRepository } from './history/repository'
import type { SessionStore } from './session/sessionStore'

export type SaveTraining =
  | { result: 'saved' }
  | { result: 'invalid'; errors: HistoryFormError[] }
  | { result: 'failed' }

export class PendingTraining {
  constructor(private readonly sessions: SessionStore, private readonly history: HistoryRepository) {}

  /** reactive; `status` is 'waiting' with the `entry` while the form has to be shown */
  get result() {
    return this.sessions.result.value
  }

  /** First the log, then the result is dropped: the other way round a crash would lose it. */
  async save(form: HistoryForm): Promise<SaveTraining> {
    const pending = this.sessions.result.value
    if (pending.status !== 'waiting') return { result: 'failed' }
    const checked = validateHistoryForm(form)
    if (!checked.ok) return { result: 'invalid', errors: checked.errors }
    if (!(await this.history.add(applyHistoryForm(pending.entry, checked)))) return { result: 'failed' }
    await this.sessions.settle(pending.entry.uuid)
    return { result: 'saved' }
  }

  /** Ask before. */
  async discard(): Promise<void> {
    const pending = this.sessions.result.value
    if (pending.status === 'waiting') await this.sessions.settle(pending.entry.uuid)
  }
}
