// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment jsdom
// SPEC 11.4: "Back" closes the import preview, also on the page the app was entered with.
import { afterEach, describe, expect, it } from 'vitest'
import { createRouter, createWebHistory } from 'vue-router'
import { Navigator } from '../src/app/navigation/navigator'
import { registerOverlay } from '../src/ui/overlays'

const settle = () => new Promise((resolve) => setTimeout(resolve, 100))
const unregister: (() => void)[] = []
afterEach(() => unregister.splice(0).forEach((remove) => remove()))

describe('back on the entry page', () => {
  it('closes what is open and stays in the app', async () => {
    window.history.replaceState(null, '', '/')
    const history = createWebHistory()
    const router = createRouter({
      history,
      routes: [{ path: '/', component: { render: () => null }, meta: { tab: 'today' } }],
    })
    const navigator = new Navigator(router, history)
    await router.push('/')
    await router.isReady()
    const start = window.history.length

    await navigator.holdBack()
    expect(window.history.length).toBe(start + 1)
    let closed = 0
    unregister.push(registerOverlay(() => closed++))
    window.history.back()
    await settle()

    expect(closed).toBe(1)
    expect(router.currentRoute.value.path).toBe('/')
  })
})
