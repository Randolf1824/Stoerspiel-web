// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment jsdom
// SPEC 4.5 and 6.3: the drawing, the builder page and its sheets.
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import type { Arrow, Diagram } from '../src/core/model'
import { setLocale } from '../src/i18n'
import DiagramBuilder from '../src/ui/builder/DiagramBuilder.vue'
import DiagramView from '../src/ui/diagram/DiagramView.vue'
import LegendSheet from '../src/ui/diagram/LegendSheet.vue'
import { closeTopOverlay } from '../src/ui/overlays'

enableAutoUnmount(afterEach)

const arrow = (more: Partial<Arrow> = {}): Arrow =>
  ({ from: { x: -40, y: -150 }, to: { x: 50, y: 90 }, spin: [], bend: 0, both: false, times: 1, also: [], ...more })
const drawing = (more: Partial<Diagram> = {}): Diagram => ({ arrows: [], strokes: [], markers: [], ...more })

const settle = async () => {
  await nextTick()
  await vi.advanceTimersByTimeAsync(500)
}
const all = (selector: string) => [...document.body.querySelectorAll<HTMLElement>(selector)]
const named = (name: string) => {
  const found = all('button').find((b) => (b.getAttribute('aria-label') ?? b.textContent?.trim()) === name)
  if (!found) throw new Error(`no button "${name}"`)
  return found
}
const press = async (name: string) => {
  named(name).click()
  await settle()
}

beforeEach(() => {
  vi.useFakeTimers()
  setLocale('de')
})
afterEach(() => {
  vi.useRealTimers()
  document.body.innerHTML = ''
})

describe('DiagramView', () => {
  const full = drawing({
    arrows: [arrow({ n: 1, times: 2, spin: ['top', 'side'], both: true }), arrow({ spin: ['back'] })],
    strokes: [{ pos: { x: 30, y: -100 }, hand: 'fh', stroke: 'topspin' }],
    markers: [{ pos: { x: 60, y: 100 }, label: '3' }],
  })

  it('shows numbers, boxes and markers, with a pattern beside each colour', () => {
    const view = mount(DiagramView, { props: { diagram: full } })
    expect(view.attributes('aria-label')).toBe('Diagramm, Pfeile: 2')
    expect(view.findAll('text').map((t) => t.text())).toEqual(['3', '1–2', 'VH-T'])
    const lines = view.findAll('[data-line]')
    expect(lines[0]!.attributes('stroke-dasharray')).toBeUndefined()
    expect(lines[1]!.attributes('stroke-dasharray')).toBeDefined()
    expect(view.findAll('[data-side]')).toHaveLength(1)
    expect(view.findAll('[data-head]')).toHaveLength(3)
  })

  it('has no texts and no ball as a thumbnail, and says nothing about an empty table', () => {
    const thumb = mount(DiagramView, { props: { diagram: full, thumbnail: true, animated: true } })
    expect(thumb.findAll('text')).toHaveLength(0)
    expect(thumb.find('[data-ball]').exists()).toBe(false)
    expect(mount(DiagramView, { props: { diagram: drawing() } }).attributes('aria-label')).toBeUndefined()
  })

  it('mirrors the half of a left-handed player', () => {
    const props = { diagram: drawing({ arrows: [arrow()] }), leftHanded: { leftA: true, leftB: false } }
    expect(mount(DiagramView, { props }).find('[data-line]').attributes('d')).toMatch(/^M40 150 /)
  })

  it('flies a ball only where asked and without "reduce motion"', () => {
    const diagram = drawing({ arrows: [arrow()] })
    expect(mount(DiagramView, { props: { diagram } }).find('[data-ball]').exists()).toBe(false)
    expect(mount(DiagramView, { props: { diagram, animated: true } }).find('[data-ball]').exists()).toBe(true)
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }))
    expect(mount(DiagramView, { props: { diagram, animated: true } }).find('[data-ball]').exists()).toBe(false)
    vi.unstubAllGlobals()
  })

  it('has a legend with every short form', async () => {
    mount(LegendSheet, { props: { open: true } })
    await settle()
    expect(document.body.textContent).toContain('VH = Vorhand')
    expect(document.body.textContent).toContain('AS = Aufschlag')
  })
})

describe('DiagramBuilder', () => {
  const open = async (diagram = drawing()) => {
    const builder = mount(DiagramBuilder, { props: { diagram } })
    await settle()
    return builder
  }

  it('emits cancel when nothing changed, also with words on an arrow', async () => {
    const builder = await open(drawing({ arrows: [arrow({ hand: 'fh' })] }))
    await press('Fertig')
    expect(builder.emitted('cancel')).toHaveLength(1)
    expect(builder.emitted('done')).toBeUndefined()
  })

  it('takes over with Back of the browser, words as loose strokes', async () => {
    const builder = await open(drawing({ arrows: [arrow({ n: 1, hand: 'fh' })] }))
    await press('Nummern')
    expect(closeTopOverlay()).toBe(true)
    await settle()
    const [result] = builder.emitted('done')![0] as [Diagram]
    expect(result.strokes).toHaveLength(1)
    expect(result.arrows[0]!.n).toBeUndefined()
    expect(result.arrows[0]!.hand).toBeUndefined()
    expect(closeTopOverlay()).toBe(false)
  })

  it('takes over with Escape and undoes with Ctrl+Z', async () => {
    const builder = await open()
    await press('Pfeil hinzufügen')
    await press('Übernehmen')
    const layer = document.body.querySelector('[data-builder]')!
    layer.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true }))
    layer.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await settle()
    expect(builder.emitted('cancel')).toHaveLength(1)
  })

  it('emits nothing drawn as undefined', async () => {
    const builder = await open(drawing({ arrows: [arrow({ n: 1 })] }))
    await press('Löschen: Pfeil, Ball 1, von Seite A, links nach Seite B, rechts')
    await press('Fertig')
    expect(builder.emitted('done')![0]).toEqual([undefined])
  })

  it('adds an arrow without gestures, changes it in its sheet only with Apply', async () => {
    const builder = await open()
    await press('Pfeil hinzufügen')
    expect(document.body.querySelector('dialog:not([data-builder])')).not.toBeNull()
    await press('Ober')
    await press('Übernehmen')
    expect(document.body.querySelector('dialog:not([data-builder])')).toBeNull()
    await press('Fertig')
    const [result] = builder.emitted('done')![0] as [Diagram]
    expect(result.arrows[0]).toMatchObject({ n: 1, spin: ['top'], from: { x: 0, y: -100 }, to: { x: 0, y: 80 } })
  })

  it('keeps a new arrow and drops the choice when the sheet is swiped away; Back closes the sheet first', async () => {
    const builder = await open()
    await press('Pfeil hinzufügen')
    await press('Ober')
    closeTopOverlay()
    await settle()
    expect(document.body.querySelector('dialog:not([data-builder])')).toBeNull()
    expect(builder.emitted()).not.toHaveProperty('done')
    await press('Fertig')
    const [result] = builder.emitted('done')![0] as [Diagram]
    expect(result.arrows[0]!.spin).toEqual([])
  })

  it('places a stroke only with a choice and Apply', async () => {
    const builder = await open()
    await press('Schlag hinzufügen')
    expect((named('Übernehmen') as HTMLButtonElement).disabled).toBe(true)
    await press('Vorhand')
    await press('Vorhand')
    expect((named('Übernehmen') as HTMLButtonElement).disabled).toBe(true)
    await press('Topspin')
    await press('Position')
    await press('Schlag nach rechts')
    await press('Übernehmen')
    await press('Fertig')
    const [result] = builder.emitted('done')![0] as [Diagram]
    expect(result.strokes).toEqual([{ pos: { x: 5, y: -100 }, stroke: 'topspin' }])
  })

  it('has tools, switches and undo', async () => {
    await open()
    expect(named('Pfeil zeichnen').getAttribute('aria-pressed')).toBe('true')
    await press('Auswählen und verschieben')
    expect(named('Auswählen und verschieben').getAttribute('aria-pressed')).toBe('true')
    expect(named('Raster').getAttribute('aria-checked')).toBe('true')
    expect((named('Rückgängig') as HTMLButtonElement).disabled).toBe(true)
    await press('Pfeil hinzufügen')
    await press('Übernehmen')
    await press('Rückgängig')
    expect((named('Wiederholen') as HTMLButtonElement).disabled).toBe(false)
  })
})
