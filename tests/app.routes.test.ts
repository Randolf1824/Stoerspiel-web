// SPDX-License-Identifier: GPL-3.0-or-later
// The route table: every page has an address and gets what it needs.
import { describe, expect, it } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { routes } from '../src/router'

describe('routes', () => {
  const router = createRouter({ history: createMemoryHistory(), routes })

  it.each([
    ['/share/plan/p', { kind: 'plan' }, { id: 'p' }],
    ['/share/exercise/a', { kind: 'exercise' }, { id: 'a' }],
    ['/log/u', {}, { uuid: 'u' }],
  ])('%s gives its page fixed props and params', (path, props, params) => {
    const route = router.resolve(path)
    expect(route.matched[0]!.props.default).toEqual(props)
    expect(route.params).toEqual(params)
  })

  it('sends unknown addresses to the start page', async () => {
    await router.push('/nothing/here')
    expect(router.currentRoute.value.path).toBe('/')
  })
})
