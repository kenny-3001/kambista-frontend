import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, ref } from 'vue'

import CurrencySelect from '../components/CurrencySelect.vue'

/** The picker with a label and something else to move the focus to. */
function render(initial = 'USD') {
  const value = ref(initial)
  const Host = defineComponent({
    components: { CurrencySelect },
    setup: () => ({ value }),
    template: `
      <div>
        <label for="currency">Moneda que envías</label>
        <CurrencySelect id="currency" v-model="value" />
        <button id="elsewhere">Otro</button>
      </div>`,
  })
  const wrapper = mount(Host, { attachTo: document.body })
  return { wrapper, value }
}

type Wrapper = ReturnType<typeof render>['wrapper']

const button = (wrapper: Wrapper) => wrapper.get('#currency')
const listbox = (wrapper: Wrapper) => wrapper.find('#currency-listbox')
const options = (wrapper: Wrapper) => wrapper.findAll('[role="option"]')
const key = async (wrapper: Wrapper, name: string) => {
  await listbox(wrapper).trigger('keydown', { key: name })
  await flushPromises()
}

describe('CurrencySelect', () => {
  enableAutoUnmount(afterEach)

  it('is a button named by its label, showing the chosen currency', () => {
    const { wrapper } = render('PEN')

    expect(wrapper.get('label').attributes('for')).toBe('currency')
    expect(button(wrapper).element.tagName).toBe('BUTTON')
    expect(button(wrapper).attributes()).toMatchObject({
      'aria-haspopup': 'listbox',
      'aria-expanded': 'false',
      'data-value': 'PEN',
    })
    expect(button(wrapper).text()).toContain('S/')
    expect(button(wrapper).text()).toContain('PEN')
    expect(listbox(wrapper).exists()).toBe(false)
  })

  it('opens a list with both currencies, the chosen one marked', async () => {
    const { wrapper } = render('USD')

    await button(wrapper).trigger('click')
    await flushPromises()

    expect(button(wrapper).attributes('aria-expanded')).toBe('true')
    expect(document.activeElement?.id).toBe('currency-listbox')
    expect(options(wrapper).map((o) => [o.text(), o.attributes('aria-selected')])).toEqual([
      ['$USDDólares', 'true'],
      ['S/PENSoles', 'false'],
    ])
    expect(options(wrapper)[0]!.find('svg').exists()).toBe(true)
  })

  it('chooses with a click and closes, back on the button', async () => {
    const { wrapper, value } = render('USD')

    await button(wrapper).trigger('click')
    await flushPromises()
    await options(wrapper)[1]!.trigger('click')
    await flushPromises()

    expect(value.value).toBe('PEN')
    expect(listbox(wrapper).exists()).toBe(false)
    expect(document.activeElement?.id).toBe('currency')
  })

  it('works with the keyboard: arrows, Home, End and Enter', async () => {
    const { wrapper, value } = render('USD')

    await button(wrapper).trigger('keydown', { key: 'ArrowDown' })
    await flushPromises()
    expect(listbox(wrapper).attributes('aria-activedescendant')).toBe('currency-option-0')

    await key(wrapper, 'ArrowDown')
    expect(listbox(wrapper).attributes('aria-activedescendant')).toBe('currency-option-1')
    await key(wrapper, 'Home')
    expect(listbox(wrapper).attributes('aria-activedescendant')).toBe('currency-option-0')
    await key(wrapper, 'End')
    await key(wrapper, 'Enter')

    expect(value.value).toBe('PEN')
    expect(listbox(wrapper).exists()).toBe(false)
  })

  it('closes with Escape without changing the currency', async () => {
    const { wrapper, value } = render('USD')

    await button(wrapper).trigger('click')
    await flushPromises()
    await key(wrapper, 'ArrowDown')
    await key(wrapper, 'Escape')

    expect(value.value).toBe('USD')
    expect(listbox(wrapper).exists()).toBe(false)
    expect(document.activeElement?.id).toBe('currency')
  })

  it('stays open on a blur with no target, as Safari gives on clicks', async () => {
    const { wrapper } = render()

    await button(wrapper).trigger('click')
    await flushPromises()
    await listbox(wrapper).trigger('focusout', { relatedTarget: null })

    expect(listbox(wrapper).exists()).toBe(true)
    // Its own button closes it, without opening it again.
    await button(wrapper).trigger('click')
    await flushPromises()
    expect(listbox(wrapper).exists()).toBe(false)
  })

  it('closes on a click anywhere else', async () => {
    const { wrapper } = render()

    await button(wrapper).trigger('click')
    await flushPromises()
    wrapper.get('#elsewhere').element.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    await flushPromises()

    expect(listbox(wrapper).exists()).toBe(false)
  })

  it('closes when the focus leaves it', async () => {
    const { wrapper } = render()

    await button(wrapper).trigger('click')
    await flushPromises()
    const elsewhere = wrapper.get('#elsewhere').element as HTMLButtonElement
    await listbox(wrapper).trigger('focusout', { relatedTarget: elsewhere })

    expect(listbox(wrapper).exists()).toBe(false)
  })
})
