import { defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        include: ['src/**/*.test.ts', 'tests/net/**/*.test.ts', 'scripts/**/*.test.ts'],
        // Only for what never ends. On a busy computer everything takes several times as long. In milliseconds.
        testTimeout: 30_000,
        setupFiles: ['tests/support/steadyBreath.ts'],
    },
});
