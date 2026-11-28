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
      // The first run after a fresh install compiles every view on demand:
      // on a busy machine the first tests of a file took up to 18 s. No test
      // waits on purpose (they take milliseconds), so a longer limit only
      // absorbs that cold start; a wrong result still fails right away.
      testTimeout: 30_000,
      coverage: {
        include: ['src/**/*.{ts,vue}'],
        // Test helpers and the startup wiring are not product code.
        exclude: ['src/**/__tests__/**', 'src/main.ts'],
      },
    },
  }),
)
