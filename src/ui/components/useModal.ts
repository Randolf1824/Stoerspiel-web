// SPDX-License-Identifier: GPL-3.0-or-later
// Common part of sheet and dialog: a native modal <dialog> (focus stays inside it) that also moves out.
import { nextTick, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue'
import { registerOverlay } from '../overlays'

function reducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function useModal(isOpen: () => boolean, outMs: number, requestClose: () => void) {
  const dialog = useTemplateRef<HTMLDialogElement>('dialog')
  const rendered = ref(false)
  const visible = ref(false)
  let timer: ReturnType<typeof setTimeout> | undefined
  let unregister: (() => void) | undefined
  let leaving: { promise: Promise<boolean>; resolve: (gone: boolean) => void } | undefined
  let opener: HTMLElement | null = null

  async function show(): Promise<void> {
    settle(false)
    if (!rendered.value) opener = document.activeElement as HTMLElement | null
    rendered.value = true
    unregister ??= registerOverlay(requestClose)
    await nextTick()
    const element = dialog.value
    if (!element || !isOpen()) return
    if (!element.open) {
      if (typeof element.showModal === 'function') element.showModal()
      else element.setAttribute('open', '')
      ;(element.querySelector<HTMLElement>('[data-autofocus]') ?? element).focus()
    }
    // The start position has to be laid out before the movement can begin.
    void element.offsetWidth
    visible.value = true
  }

  function remove(): void {
    if (typeof dialog.value?.close === 'function') dialog.value.close()
    rendered.value = false
    if (opener?.isConnected) opener.focus()
    opener = null
  }

  function release(): void {
    unregister?.()
    unregister = undefined
  }

  /** Ends a pending move out; false tells whoever waits that the dialog stayed. */
  function settle(gone: boolean): void {
    clearTimeout(timer)
    leaving?.resolve(gone)
    leaving = undefined
  }

  /** Moves out, then removes the dialog. Resolves false if it was opened again meanwhile. */
  function hide(): Promise<boolean> {
    release()
    if (!rendered.value) return Promise.resolve(true)
    if (leaving) return leaving.promise
    visible.value = false
    let resolve: (gone: boolean) => void = () => undefined
    const promise = new Promise<boolean>((done) => (resolve = done))
    leaving = { promise, resolve }
    timer = setTimeout(() => {
      remove()
      settle(true)
    }, reducedMotion() ? 0 : outMs)
    return promise
  }

  watch(isOpen, (open) => void (open ? show() : hide()), { immediate: true })
  onBeforeUnmount(() => {
    settle(false)
    release()
    if (rendered.value) remove()
  })

  return { rendered, visible, hide, show }
}
