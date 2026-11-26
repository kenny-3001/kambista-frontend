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

  it('keeps "updated … ago" current between refreshes', async () => {
    const wrapper = mount(RateCard, { props })
    expect(wrapper.text()).toContain('actualizado hace unos segundos')

    await vi.advanceTimersByTimeAsync(40_000)

    expect(wrapper.text()).toContain('actualizado hace 45 s')
    wrapper.unmount()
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
