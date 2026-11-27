import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import RateCard from '../components/RateCard.vue'

const RATE = {
  compra: 3.49,
  venta: 3.496,
  origen: 'SUNAT',
  moneda: 'USD',
  fecha: '2026-11-26',
  actualizadoEn: '2026-11-26T13:00:00.000Z',
}

const props = { rate: RATE, loading: false, problem: null, refreshFailed: false }

describe('RateCard', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-11-26T13:00:05.000Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('keeps "updated … ago" current, second by second, between refreshes', async () => {
    vi.setSystemTime(new Date('2026-11-26T13:00:02.000Z'))
    const wrapper = mount(RateCard, { props })
    expect(wrapper.text()).toContain('actualizado justo ahora')

    await vi.advanceTimersByTimeAsync(10_000)
    expect(wrapper.text()).toContain('actualizado hace 12 s')

    await vi.advanceTimersByTimeAsync(1_000)
    expect(wrapper.text()).toContain('actualizado hace 13 s')
    wrapper.unmount()
  })

  it.each([
    ['sell', 'Venta'],
    ['buy', 'Compra'],
  ] as const)('highlights the %s price when the operation uses it', (applied, label) => {
    const wrapper = mount(RateCard, { props: { ...props, applied } })

    const highlighted = wrapper.findAll('[data-applied]')
    expect(highlighted).toHaveLength(1)
    expect(highlighted[0]!.text()).toContain(label)
    expect(highlighted[0]!.text()).toContain('Se aplica')
  })

  it('highlights no price while the operation is not a valid pair', () => {
    const wrapper = mount(RateCard, { props: { ...props, applied: null } })

    expect(wrapper.find('[data-applied]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Se aplica')
  })

  it('says when the shown rate could not be updated', () => {
    const wrapper = mount(RateCard, { props: { ...props, refreshFailed: true } })

    expect(wrapper.text()).toContain('Sin actualizar')
    expect(wrapper.text()).toContain(
      'No se pudo actualizar; se muestra el último tipo de cambio conocido.',
    )
    expect(wrapper.text()).not.toContain('En vivo')
  })

  it('marks the rate as live otherwise', () => {
    const wrapper = mount(RateCard, { props })

    expect(wrapper.text()).toContain('En vivo')
    expect(wrapper.text()).not.toContain('No se pudo actualizar')
  })
})
