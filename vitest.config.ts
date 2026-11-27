import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    /**
     * Vitest's 5s default is too tight here: suites generate whole campaigns
     * for several seeds, and on a saturated worker pool a merely slow test
     * would fail at random. A hung test still fails, just later.
     */
    testTimeout: 30_000,
    passWithNoTests: true
  }
})
