import { defineConfig } from '@rsbuild/core';

export default defineConfig(({ command }) => ({
    source: { entry: { index: './src/client/main.ts' } },
    html: { template: './index.html' },
    server: { host: 'localhost' },
    output: {
        overrideBrowserslist: ['last 2 Chrome versions'],
        // `verify` runs a build and a dev server at once, so only the build may clear dist.
        cleanDistPath: command === 'build',
    },
}));
