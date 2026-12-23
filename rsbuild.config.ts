import { defineConfig } from '@rsbuild/core';
import { listSounds, prepareGameSounds } from './scripts/soundFolder.ts';

/**
 * Set by tools whose pages must go on as they are, such as the game tests. Someone else may change
 * the code meanwhile, and a reload would start each page's game over.
 */
const isSteady = process.env.STEADY_PAGES === '1';

// Here rather than in the tools that build, so that no build can be silent because one forgot. Older
// versions of `npm run play` build newer commits too.
prepareGameSounds();

/** Set by `npm run dev`, see `cardGate.ts`. */
const cardGatePort = process.env.CARD_GATE_PORT;

export default defineConfig(({ command }) => ({
    source: {
        entry: { index: './src/client/main.ts' },
        // Known in advance, so that a game without sounds asks for none.
        define: { SOUND_FILES: JSON.stringify(listSounds()) },
    },
    html: { template: './index.html' },
    server: {
        host: 'localhost',
        ...(cardGatePort !== undefined && {
            proxy: { '/cards': { target: `http://127.0.0.1:${cardGatePort}`, ws: true } },
        }),
    },
    dev: isSteady ? { hmr: false, liveReload: false } : {},
    output: {
        overrideBrowserslist: ['last 2 Chrome versions'],
        // `verify` runs a build and a dev server at once, so only the build may clear dist.
        cleanDistPath: command === 'build',
    },
}));
