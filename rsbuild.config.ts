import { readFileSync } from 'node:fs';
import { defineConfig } from '@rsbuild/core';
import { answerPile } from './scripts/pileFiles.ts';
import {
    listSounds,
    PILE_FOLDER,
    prepareGameSounds,
    prepareOwnPile,
} from './scripts/soundFolder.ts';

/**
 * Set by tools whose pages must go on as they are, such as the game tests. Someone else may change
 * the code meanwhile, and a reload would start each page's game over.
 */
const isSteady = process.env.STEADY_PAGES === '1';

// Here rather than in the tools that build, so that no build can be silent because one forgot. Older
// versions of `npm run play` build newer commits too.
prepareGameSounds();
prepareOwnPile();

/**
 * The styles of the game's page, for its fonts in the tools, and for the item workshop, which shows the
 * game's own tooltips. So those look the same in both without being written twice.
 */
const readGameStyles = (): string =>
    /<style>(.*)<\/style>/s.exec(readFileSync('./index.html', 'utf8'))?.[1] ?? '';

/** Set by `npm run dev`, see `cardGate.ts`. */
const cardGatePort = process.env.CARD_GATE_PORT;

export default defineConfig(({ command }) => ({
    source: {
        entry: {
            index: './src/client/main.ts',
            workshop: './src/workshop/workshopPage.ts',
            sounds: './src/soundLibrary/soundPage.ts',
            numbers: './src/numberWorkshop/numbersPage.ts',
            rifts: './src/riftWorkshop/riftPage.ts',
            // The game itself, in a frame of that page.
            riftGame: './src/riftWorkshop/gameFrame.ts',
        },
        // Known in advance, so that a game without sounds asks for none.
        define: { SOUND_FILES: JSON.stringify(listSounds()) },
    },
    html: {
        template: ({ entryName }) =>
            entryName === 'riftGame' ? './index.html' : `./${entryName}.html`,
        templateParameters: (_, { entryName }) =>
            entryName === 'index' ? {} : { gameStyles: readGameStyles() },
    },
    server: {
        host: 'localhost',
        // Served rather than built, as `npm run play` does too, so that no build has it.
        setup({ server }) {
            server.middlewares.use((request, response, next) => {
                if (!answerPile(request, response, PILE_FOLDER)) next();
            });
        },
        ...(cardGatePort !== undefined && {
            proxy: { '/cards': { target: `http://127.0.0.1:${cardGatePort}`, ws: true } },
        }),
    },
    // The changelog, which the game shows, see `changesPanel.ts`. By itself, `?raw` is only for scripts, styles and pictures.
    tools: {
        rspack: {
            module: { rules: [{ test: /\.md$/, resourceQuery: /^\?raw$/, type: 'asset/source' }] },
        },
    },
    dev: isSteady ? { hmr: false, liveReload: false } : {},
    output: {
        overrideBrowserslist: ['last 2 Chrome versions'],
        // Names stay as the code has them, so that a browser's profiler says which function takes how long.
        minify: { jsOptions: { minimizerOptions: { mangle: false } } },
        // `verify` runs a build and a dev server at once, so only the build may clear dist.
        cleanDistPath: command === 'build',
    },
}));
