import { defineConfig } from 'vitest/config';
import { countCores } from './scripts/lentCores.ts';

export default defineConfig({
    test: {
        include: ['src/**/*.test.ts', 'tests/net/**/*.test.ts', 'scripts/**/*.test.ts'],
        // Only for what never ends. On a busy computer everything takes several times as long. In milliseconds.
        testTimeout: 30_000,
        // Its own choice, unless a computer lends only some of its cores.
        ...(process.env.ENTAILORMENT_CORES ? { maxWorkers: countCores() } : {}),
        setupFiles: ['tests/support/steadyBreath.ts'],
    },
});
