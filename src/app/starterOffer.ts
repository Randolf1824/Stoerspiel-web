// SPDX-License-Identifier: GPL-3.0-or-later
// Asks once whether to add the examples, if there are no exercises and plans yet (SPEC 6.9, 11.2).
import { shallowRef } from 'vue'
import type { Exercise, Plan } from '../core/model'
import type { LibraryService } from './library/service'
import type { SettingsStore } from './settings'

export class StarterOffer {
  /** null while there is nothing to ask */
  readonly state = shallowRef<{ busy: boolean; failed: boolean } | null>(null)

  constructor(
    private readonly library: LibraryService,
    private readonly settings: SettingsStore,
    private readonly examples: () => (Exercise | Plan)[],
  ) {}

  async check(): Promise<void> {
    if (this.state.value || this.settings.values.starterOffered) return
    const library = this.library.repository.library
    // A folder that cannot be read is asked about the next time.
    if (!library) return
    if (library.exercises.length === 0 && library.plans.length === 0) this.state.value = { busy: false, failed: false }
    else await this.settle()
  }

  async insert(): Promise<void> {
    if (this.state.value?.busy !== false) return
    this.state.value = { busy: true, failed: false }
    if (await this.library.repository.add(this.examples())) await this.settle()
    else this.state.value = { busy: false, failed: true }
  }

  async skip(): Promise<void> {
    if (this.state.value?.busy === false) await this.settle()
  }

  private async settle(): Promise<void> {
    this.state.value = null
    await this.settings.update({ starterOffered: true })
  }
}
