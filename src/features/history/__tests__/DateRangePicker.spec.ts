import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, ref } from 'vue'

import DateRangePicker from '../components/DateRangePicker.vue'

/** The picker with its label; `applied` counts the "Aplicar" clicks. */
function render(start = '2026-11-20', end = '2026-11-26') {
  const startDate = ref(start)
  const endDate = ref(end)
  const applied = ref(0)
  const Host = defineComponent({
    components: { DateRangePicker },
    setup: () => ({ startDate, endDate, applied }),
    template: `
      <div>
        <label for="range">Fechas</label>
        <DateRangePicker
          id="range"
          v-model:start-date="startDate"
          v-model:end-date="endDate"
          max="2026-11-26"
          @apply="applied++"
        />
      </div>`,
  })
  const wrapper = mount(Host, { attachTo: document.body })
  return { wrapper, startDate, endDate, applied }
}

type Wrapper = ReturnType<typeof render>['wrapper']

const field = (wrapper: Wrapper) => wrapper.get('#range')
const day = (wrapper: Wrapper, date: string) => wrapper.get(`[data-date="${date}"]`)
const labelled = (wrapper: Wrapper, text: string) =>
  wrapper.findAll('button').find((b) => b.text() === text)!
const openCalendar = async (wrapper: Wrapper) => {
  await field(wrapper).trigger('click')
  await flushPromises()
}
const press = async (wrapper: Wrapper, date: string, key: string) => {
  await day(wrapper, date).trigger('keydown', { key })
  await flushPromises()
}

describe('DateRangePicker', () => {
  enableAutoUnmount(afterEach)

  it('shows the range in a field named by its label', () => {
    const { wrapper } = render()

    expect(wrapper.get('label').attributes('for')).toBe('range')
    expect(field(wrapper).text()).toBe('20/11/2026 – 26/11/2026')
    expect(field(wrapper).attributes()).toMatchObject({
      'aria-haspopup': 'dialog',
      'aria-expanded': 'false',
    })
  })

  it('opens two months ending in the chosen one, with the range marked', async () => {
    const { wrapper } = render()

    await openCalendar(wrapper)

    expect(wrapper.get('[role="dialog"]').attributes('aria-label')).toBe('Elegir rango de fechas')
    expect(wrapper.findAll('h2').map((h) => h.text())).toEqual(['Octubre 2026', 'Noviembre 2026'])
    expect(day(wrapper, '2026-11-20').attributes('aria-pressed')).toBe('true')
    expect(day(wrapper, '2026-11-26').attributes('aria-pressed')).toBe('true')
    expect(day(wrapper, '2026-11-23').attributes('aria-pressed')).toBe('false')
    expect(day(wrapper, '2026-11-26').attributes('aria-label')).toBe(
      'jueves, 26 de noviembre de 2026',
    )
    expect(document.activeElement?.getAttribute('data-date')).toBe('2026-11-26')
    expect(wrapper.text()).toContain('Del 20/11/2026 al 26/11/2026 · 7 días')
  })

  it('marks today and does not let a later day be picked', async () => {
    const { wrapper } = render()

    await openCalendar(wrapper)

    expect(day(wrapper, '2026-11-26').attributes('aria-current')).toBe('date')
    expect(day(wrapper, '2026-11-27').attributes('disabled')).toBeDefined()
    expect(wrapper.get('button[aria-label="Mes siguiente"]').attributes('disabled')).toBeDefined()
  })

  it('takes the first click as the start and the second as the end', async () => {
    const { wrapper, startDate, endDate, applied } = render()

    await openCalendar(wrapper)
    await day(wrapper, '2026-11-03').trigger('click')
    expect(labelled(wrapper, 'Aplicar').attributes('disabled')).toBeDefined()
    await day(wrapper, '2026-11-10').trigger('click')
    await labelled(wrapper, 'Aplicar').trigger('click')
    await flushPromises()

    expect([startDate.value, endDate.value]).toEqual(['2026-11-03', '2026-11-10'])
    expect(applied.value).toBe(1)
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    expect(document.activeElement?.id).toBe('range')
  })

  it('previews the range under the pointer, and drops it when the pointer leaves', async () => {
    const { wrapper } = render()

    await openCalendar(wrapper)
    await day(wrapper, '2026-11-03').trigger('click')
    await day(wrapper, '2026-11-10').trigger('mouseenter')
    expect(day(wrapper, '2026-11-10').attributes('aria-pressed')).toBe('true')

    await day(wrapper, '2026-11-10')
      .element.closest('.grid')!
      .dispatchEvent(new Event('mouseleave'))
    await flushPromises()
    expect(day(wrapper, '2026-11-10').attributes('aria-pressed')).toBe('false')
  })

  it('keeps a shown day reachable with Tab after changing month with the arrows', async () => {
    const { wrapper } = render()

    await openCalendar(wrapper)
    for (let i = 0; i < 3; i++) {
      await wrapper.get('button[aria-label="Mes anterior"]').trigger('click')
    }

    const reachable = wrapper.findAll('[data-date][tabindex="0"]')
    expect(reachable).toHaveLength(1)
    expect(reachable[0]!.attributes('data-date')).toBe('2026-08-26')
  })

  it('starts again when the second click is before the first', async () => {
    const { wrapper } = render()

    await openCalendar(wrapper)
    await day(wrapper, '2026-11-10').trigger('click')
    await day(wrapper, '2026-11-03').trigger('click')

    expect(wrapper.text()).toContain('Desde el 03/11/2026 · elige el día final')
  })

  it('moves by day, week and month with the keyboard', async () => {
    const { wrapper } = render()

    await openCalendar(wrapper)
    await press(wrapper, '2026-11-26', 'ArrowLeft')
    expect(document.activeElement?.getAttribute('data-date')).toBe('2026-11-25')
    await press(wrapper, '2026-11-25', 'ArrowUp')
    expect(document.activeElement?.getAttribute('data-date')).toBe('2026-11-18')
    await press(wrapper, '2026-11-18', 'PageUp')
    expect(document.activeElement?.getAttribute('data-date')).toBe('2026-10-18')
    // Never past today.
    await press(wrapper, '2026-10-18', 'PageDown')
    await press(wrapper, '2026-11-18', 'ArrowDown')
    expect(document.activeElement?.getAttribute('data-date')).toBe('2026-11-25')
    await press(wrapper, '2026-11-25', 'ArrowDown')
    expect(document.activeElement?.getAttribute('data-date')).toBe('2026-11-26')
  })

  it('shows earlier months when the keyboard goes past them', async () => {
    const { wrapper } = render()

    await openCalendar(wrapper)
    await press(wrapper, '2026-11-26', 'PageUp')
    await press(wrapper, '2026-10-26', 'PageUp')

    expect(wrapper.findAll('h2').map((h) => h.text())).toEqual(['Setiembre 2026', 'Octubre 2026'])
    expect(document.activeElement?.getAttribute('data-date')).toBe('2026-09-26')
  })

  it('keeps the range as it was when closed with Escape or "Cancelar"', async () => {
    const { wrapper, startDate, applied } = render()

    await openCalendar(wrapper)
    await day(wrapper, '2026-11-03').trigger('click')
    await wrapper.get('[role="dialog"]').trigger('keydown', { key: 'Escape' })
    await flushPromises()
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    expect(document.activeElement?.id).toBe('range')

    await openCalendar(wrapper)
    await day(wrapper, '2026-11-03').trigger('click')
    await labelled(wrapper, 'Cancelar').trigger('click')

    expect(startDate.value).toBe('2026-11-20')
    expect(applied.value).toBe(0)
  })
})
