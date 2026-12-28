// SPDX-License-Identifier: GPL-3.0-or-later
// Pause, resume and skip from the media controls of the system, where the browser offers them (SPEC 11.3).
import type { RunView } from '../../core/run/runState'

export interface MediaCommands { pause(): void; resume(): void; skip(): void }

export function updateMediaSession(view: RunView | null, commands: MediaCommands): void {
  if (typeof navigator === 'undefined' || !navigator.mediaSession) return
  const media = navigator.mediaSession
  const handlers = [
    ['play', () => commands.resume()],
    ['pause', () => commands.pause()],
    ['nexttrack', () => commands.skip()],
  ] as const
  for (const [action, handler] of handlers) {
    try {
      media.setActionHandler(action, view ? handler : null)
    } catch {
      // This browser does not know the action.
    }
  }
  media.playbackState = view ? (view.paused ? 'paused' : 'playing') : 'none'
  if (typeof MediaMetadata === 'undefined') return
  media.metadata = view
    ? new MediaMetadata({
        title: view.exercise?.name ?? view.planName,
        artist: `${view.number}/${view.count}${view.player ? ` · ${view.player}` : ''}`,
        album: view.planName,
      })
    : null
}
