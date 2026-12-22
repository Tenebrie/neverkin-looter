import type { Browser, Page } from '@playwright/test';
import { expect, test as base } from '@playwright/test';
import { content } from '../../src/content/gameContent.ts';
import type { Game } from '../../src/server/game.ts';
import type { Content } from '../../src/sim/content.ts';
import { createGame } from '../../src/server/game.ts';
import { createReportLog } from '../../src/server/reportLog.ts';
import { serve } from '../../src/server/webSocketServer.ts';

export { expect } from '@playwright/test';

/** Few enough monsters to test with, however many the real game has. */
const calmContent = {
    ...content,
    room: { ...content.room, actors: [] },
    spawner: { kind: 'grunt', interval: 1.5, limit: 8, minDistance: 8 },
};

interface Fixtures {
    /** Simulated round trip in milliseconds. */
    lag: number;
    /** Whether monsters keep appearing in the town. */
    spawns: boolean;
    /** What this test changes about the game's content. */
    changes: Partial<Content>;
    /** The game on this test's own server. Its reports go to `test.info().outputPath('reports')`. */
    game: Game;
    serverUrl: string;
    /** Opens another player's window. */
    join: () => Promise<Page>;
}

/** Points the page at this test's server, and makes `goto` wait until the player has joined. */
async function prepare(page: Page, server: string, lag: number): Promise<void> {
    await page.addInitScript(
        (config) => {
            window.gameConfig = config;
            // Without a choice, the game starts by asking for one.
            if (!localStorage.getItem('entailorment-class'))
                localStorage.setItem('entailorment-class', 'player');
        },
        { server, lag },
    );
    const goto = page.goto.bind(page);
    page.goto = async (...args) => {
        const response = await goto(...args);
        await page
            .locator('body[data-ready="true"]')
            .waitFor({ state: 'attached', timeout: 60_000 });
        return response;
    };
}

/** Resolves once our player's skill has taken effect. Checked every frame, because it is short. */
export const untilUsed = (page: Page, skill: string) =>
    page.waitForFunction((wanted) => {
        const { world, playerId } = window.game ?? {};
        const action = world?.actors.find(({ id }) => id === playerId)?.action;
        return action?.skill === wanted && action.executed;
    }, skill);

/**
 * Resolves once our player does nothing, as the screen shows it. A key pressed then starts its
 * skill at once, however slowly the game runs, while one pressed during a skill is forgotten soon.
 */
export const untilFree = (page: Page) =>
    page.waitForFunction(() => {
        const { world, playerId } = window.game ?? {};
        return world?.actors.find(({ id }) => id === playerId)?.action === null;
    });

async function openWindow(browser: Browser, server: string, lag: number): Promise<Page> {
    const page = await browser.newPage();
    await prepare(page, server, lag);
    await page.goto('/?renderer=flat');
    return page;
}

export const test = base.extend<Fixtures>({
    lag: [0, { option: true }],
    spawns: [true, { option: true }],
    changes: [{}, { option: true }],
    game: async ({ spawns, changes }, use, testInfo) => {
        const problems: unknown[] = [];
        const onError = (problem: unknown) => problems.push(problem);
        const host = { onError, onDisagreement: onError };
        const reports = createReportLog(testInfo.outputPath('reports'));
        const monitor = { record() {}, report() {}, ...reports };
        const played = { ...(spawns ? calmContent : content), ...changes };
        await use(createGame(played, 'player', Date.now, host, monitor));
        expect(problems, 'skill errors, or disagreements between client and server').toEqual([]);
    },
    serverUrl: async ({ game }, use) => {
        const server = await serve(game, '127.0.0.1', 0);
        await use(`ws://127.0.0.1:${server.port}`);
        await server.close();
    },
    page: async ({ page, serverUrl, lag }, use) => {
        await prepare(page, serverUrl, lag);
        await use(page);
    },
    join: async ({ browser, serverUrl, lag }, use) => {
        const pages: Page[] = [];
        await use(async () => {
            const page = await openWindow(browser, serverUrl, lag);
            pages.push(page);
            return page;
        });
        await Promise.all(pages.map((page) => page.close()));
    },
});
