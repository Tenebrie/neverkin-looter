import { defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        include: ['src/**/*.test.ts', 'tests/net/**/*.test.ts', 'scripts/**/*.test.ts'],
        setupFiles: ['tests/support/steadyBreath.ts'],
    },
});
