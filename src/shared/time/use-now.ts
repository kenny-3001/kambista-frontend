import { onBeforeUnmount, onMounted, ref } from 'vue'

/**
 * The current time, refreshed every `intervalMs` while the component is on
 * screen: keeps texts such as "actualizado hace 12 s" current.
 */
export function useNow(intervalMs = 1_000) {
  const now = ref(new Date())
  let ticker: ReturnType<typeof setInterval> | undefined

  onMounted(() => {
    ticker = setInterval(() => (now.value = new Date()), intervalMs)
  })
  onBeforeUnmount(() => clearInterval(ticker))

  return now
}
