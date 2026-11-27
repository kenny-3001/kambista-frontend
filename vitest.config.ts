import { fileURLToPath } from 'node:url'
import { mergeConfig, defineConfig, configDefaults } from 'vitest/config'
import viteConfig from './vite.config.ts'

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      environment: 'jsdom',
      exclude: [...configDefaults.exclude, 'e2e/**'],
      root: fileURLToPath(new URL('./', import.meta.url)),
      // The first run after a fresh clone compiles every view on demand, and
      // the tests that load them came close to the 5 s default and sometimes
      // passed it. No test waits on purpose, so a longer limit only absorbs
      // that cold start.
      testTimeout: 15_000,
      coverage: {
        include: ['src/**/*.{ts,vue}'],
        // Test helpers and the startup wiring are not product code.
        exclude: ['src/**/__tests__/**', 'src/main.ts'],
      },
    },
  }),
)
