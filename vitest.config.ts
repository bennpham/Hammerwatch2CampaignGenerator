import { defineConfig } from 'vitest/config'

export default defineConfig({
  // the app's components are rendered to text in src/renderer/*.test.tsx
  esbuild: { jsx: 'automatic' },
  test: {
    /**
     * Vitest's 5s default is too tight here: suites generate whole campaigns
     * for several seeds, and on a saturated worker pool a merely slow test
     * would fail at random. A hung test still fails, just later.
     */
    testTimeout: 120_000,
    passWithNoTests: true
  }
})
