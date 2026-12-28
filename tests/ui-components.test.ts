// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment jsdom
// Design system components and design-projekt.md (forms and choices).
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { setLocale } from '../src/i18n'
import AppDialog from '../src/ui/components/AppDialog.vue'
import AppSheet from '../src/ui/components/AppSheet.vue'
import Segments from '../src/ui/components/Segments.vue'
import SelectRow from '../src/ui/components/SelectRow.vue'
import Stepper from '../src/ui/components/Stepper.vue'
import Tabs from '../src/ui/components/Tabs.vue'
import { closeTopOverlay } from '../src/ui/overlays'

enableAutoUnmount(afterEach)

const settle = async () => {
  await nextTick()
  await vi.advanceTimersByTimeAsync(400)
}
const body = <T extends Element = HTMLElement>(selector: string) => document.body.querySelector<T>(selector)
const all = (selector: string) => [...document.body.querySelectorAll<HTMLElement>(selector)]

beforeEach(() => {
  vi.useFakeTimers()
  setLocale('de')
})
afterEach(() => {
  vi.useRealTimers()
  document.body.innerHTML = ''
})

describe('AppSheet', () => {
  it('closes on the scrim, on Escape and on Back', async () => {
    const sheet = mount(AppSheet, { props: { open: true, label: 'S' }, slots: { default: 'content' } })
    await settle()
    expect(body('dialog')?.textContent).toContain('content')
    body('[data-scrim]')?.click()
    await settle()
    expect(sheet.emitted('close')).toHaveLength(1)
    await sheet.setProps({ open: false })
    await settle()
    expect(body('dialog')).toBeNull()

    await sheet.setProps({ open: true })
    await settle()
    body('dialog')?.dispatchEvent(new Event('cancel', { cancelable: true }))
    await settle()
    expect(sheet.emitted('close')).toHaveLength(2)
    await sheet.setProps({ open: false })
    await settle()

    await sheet.setProps({ open: true })
    await settle()
    expect(closeTopOverlay()).toBe(true)
    await settle()
    expect(sheet.emitted('close')).toHaveLength(3)
  })
})

describe('AppSheet while it leaves', () => {
  const open = async () => {
    const sheet = mount(AppSheet, { props: { open: true, label: 'S' }, slots: { default: 'content' } })
    await settle()
    return sheet
  }
  const scrim = () => body('[data-scrim]')?.click()

  it('can be closed again after the parent closed it during the movement', async () => {
    const sheet = await open()
    scrim()
    await sheet.setProps({ open: false })
    await settle()
    await sheet.setProps({ open: true })
    await settle()
    const before = sheet.emitted('close')?.length ?? 0
    scrim()
    await settle()
    expect(sheet.emitted('close')).toHaveLength(before + 1)
  })

  it('stays when it is opened again during the movement', async () => {
    const sheet = await open()
    scrim()
    await sheet.setProps({ open: false })
    await sheet.setProps({ open: true })
    await settle()
    expect(body('dialog')).not.toBeNull()
    expect(sheet.emitted('close')).toBeUndefined()
    scrim()
    await settle()
    expect(sheet.emitted('close')).toHaveLength(1)
  })

  it('moves on from the finger after a swipe down', async () => {
    const sheet = await open()
    const handle = body('.touch-none')!
    const pointer = (type: string, y: number) =>
      handle.dispatchEvent(new MouseEvent(type, { clientY: y, bubbles: true }))
    pointer('pointerdown', 10)
    pointer('pointermove', 200)
    await nextTick()
    const panel = handle.parentElement!
    expect(panel.style.translate).toContain('190px')
    pointer('pointerup', 200)
    await nextTick()
    expect(panel.style.translate).toBe('')
    await settle()
    expect(sheet.emitted('close')).toHaveLength(1)
  })
})

describe('AppDialog', () => {
  it('asks and answers with the cancel button on the left', async () => {
    const props = { open: true, title: 'Löschen?', confirmText: 'Löschen', cancelText: 'Abbrechen' }
    const dialog = mount(AppDialog, { props })
    await settle()
    const buttons = all('dialog button')
    expect(buttons.map((b) => b.textContent?.trim())).toEqual(['Abbrechen', 'Löschen'])
    buttons[1]?.click()
    expect(dialog.emitted('confirm')).toHaveLength(1)
    body('[data-scrim]')?.click()
    expect(dialog.emitted('cancel')).toHaveLength(1)
  })
})

describe('Tabs and Segments', () => {
  const options = [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }]

  it('moves through tabs with the arrow keys', async () => {
    const tabs = mount(Tabs, { props: { tabs: options, modelValue: 'a', label: 'x' }, attachTo: document.body })
    const [first, second] = tabs.findAll('[role=tab]')
    expect(first?.attributes('aria-selected')).toBe('true')
    expect(second?.attributes('tabindex')).toBe('-1')
    await first?.trigger('keydown', { key: 'ArrowRight' })
    expect(tabs.emitted('update:modelValue')).toEqual([['b']])
  })

  it('is a radio group', async () => {
    const segments = mount(Segments, { props: { options, modelValue: 'b', label: 'x' }, attachTo: document.body })
    expect(segments.find('[role=radiogroup]').exists()).toBe(true)
    const [first, second] = segments.findAll('[role=radio]')
    expect(second?.attributes('aria-checked')).toBe('true')
    await second?.trigger('keydown', { key: 'ArrowRight' })
    expect(segments.emitted('update:modelValue')).toEqual([['a']])
    await first?.trigger('click')
    expect(segments.emitted('update:modelValue')).toHaveLength(2)
  })
})

describe('SelectRow', () => {
  const options = [{ value: 'a', label: 'Alpha' }, { value: 'b', label: 'Beta' }]

  it('closes on a single choice', async () => {
    const row = mount(SelectRow, { props: { label: 'L', options, modelValue: 'a' }, attachTo: document.body })
    expect(row.text()).toContain('Alpha')
    await row.find('button').trigger('click')
    await settle()
    all('[role=radio]')[1]?.click()
    await settle()
    expect(row.emitted('update:modelValue')).toEqual([['b']])
    expect(body('dialog')).toBeNull()
  })

  it('shows "Alle" for no choice and takes several only with "Fertig"', async () => {
    const row = mount(SelectRow, {
      props: { label: 'L', options, modelValue: [] as string[], multiple: true },
      attachTo: document.body,
    })
    expect(row.text()).toContain('Alle')
    await row.find('button').trigger('click')
    await settle()
    all('[role=checkbox]')[1]?.click()
    await nextTick()
    expect(row.emitted('update:modelValue')).toBeUndefined()
    all('dialog button').find((b) => b.textContent?.trim() === 'Fertig')?.click()
    await settle()
    expect(row.emitted('update:modelValue')).toEqual([[['b']]])
  })
})

describe('Stepper', () => {
  const stepper = (modelValue: number | null) =>
    mount(Stepper, { props: { modelValue, label: 'Dauer' }, attachTo: document.body })
  const press = async (wrapper: ReturnType<typeof stepper>, name: string) =>
    wrapper.find(`button[aria-label="${name}"]`).trigger('click')

  it('steps by 30 s between 0:30 and 60:00', async () => {
    const at = stepper(300)
    expect(at.text()).toContain('05:00')
    await press(at, 'Mehr Zeit')
    await press(at, 'Weniger Zeit')
    expect(at.emitted('update:modelValue')).toEqual([[330], [270]])
    expect(stepper(30).find('button[aria-label="Weniger Zeit"]').attributes('disabled')).toBeDefined()
    expect(stepper(3600).find('button[aria-label="Mehr Zeit"]').attributes('disabled')).toBeDefined()
  })

  it('starts at 5:00 and jumps from a short time to 0:30 only upwards', async () => {
    const empty = stepper(null)
    await press(empty, 'Mehr Zeit')
    expect(empty.emitted('update:modelValue')).toEqual([[330]])
    const short = stepper(10)
    expect(short.find('button[aria-label="Weniger Zeit"]').attributes('disabled')).toBeDefined()
    await press(short, 'Mehr Zeit')
    expect(short.emitted('update:modelValue')).toEqual([[30]])
  })

  it('takes a typed time over only if it can be read', async () => {
    const typed = mount(Stepper, {
      props: { modelValue: 60, label: 'Dauer', parse: (text: string) => (text === '2:00' ? 120 : null) },
      attachTo: document.body,
    })
    await typed.find('[data-value]').trigger('click')
    await settle()
    const input = body<HTMLInputElement>('dialog input')!
    const done = () => all('dialog button').find((b) => b.textContent?.trim() === 'Fertig')!
    input.value = 'x'
    input.dispatchEvent(new Event('input'))
    done().click()
    await settle()
    expect(typed.emitted('update:modelValue')).toBeUndefined()
    expect(body('dialog')?.textContent).toContain('Eingabe ungültig')
    input.value = '2:00'
    input.dispatchEvent(new Event('input'))
    done().click()
    await settle()
    expect(typed.emitted('update:modelValue')).toEqual([[120]])
  })
})
