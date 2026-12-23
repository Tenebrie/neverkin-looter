import { writeFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { content } from '../../src/content/gameContent.ts';
import { createGame } from '../../src/server/game.ts';
import { createSaveFile } from '../../src/server/saveFile.ts';
import { serve } from '../../src/server/webSocketServer.ts';
import { getLevel } from '../../src/sim/levels.ts';
import { expect, prepare, runCommand, test } from './fixtures.ts';

const calm = { ...content, room: { ...content.room, actors: [] } };

/** The class and level of our player, as its window shows it. */
const readOwn = (page: Page) =>
    page.evaluate(() => {
        const { world, playerId } = window.game ?? {};
        const own = world?.actors.find(({ id }) => id === playerId);
        return own && { kind: own.kind, experience: own.experience ?? 0 };
    });

/** Nothing in these games may go wrong unseen. */
const loud = {
    onError(error: unknown) {
        throw error;
    },
};

test('windows go on with their own characters after they close and the server restarts', async ({
    browser,
}, testInfo) => {
    const path = testInfo.outputPath('saves/play.json');
    const start = async (port: number) => {
        const file = createSaveFile(path);
        const game = createGame(calm, 'player', Date.now, loud, undefined, undefined, {}, file);
        return { game, server: await serve(game, '127.0.0.1', port) };
    };
    let running = await start(0);
    const { port } = running.server;
    const context = await browser.newContext();
    const open = async () => {
        const page = await context.newPage();
        await prepare(page, `ws://127.0.0.1:${port}`, 0);
        await page.goto('/?renderer=flat');
        return page;
    };
    const own = async (page: Page) => {
        const { kind = '', experience = 0 } = (await readOwn(page)) ?? {};
        return `${kind} ${getLevel(content, { experience })}`;
    };

    const [first, second] = [await open(), await open()];
    await runCommand(first, 'class sentinel');
    await runCommand(first, 'level 2');
    await runCommand(second, 'class hexdealer');
    await runCommand(second, 'level 3');
    await runCommand(second, 'save here');
    await expect.poll(() => own(first)).toBe('sentinel 2');

    // Both come back at once by themselves, each as who they were.
    running.game.save();
    await running.server.close();
    running = await start(port);
    await expect.poll(() => running.game.world.actors.length, { timeout: 30_000 }).toBe(2);
    await expect.poll(() => own(first)).toBe('sentinel 2');
    await expect.poll(() => own(second)).toBe('hexdealer 3');

    // What `load` can go back to is offered.
    await second.bringToFront();
    await second.keyboard.press('Backquote');
    await second.keyboard.type('load her');
    await expect(second.locator('#terminal .option .value')).toHaveText(['here']);

    await first.close();
    await second.close();
    await expect.poll(() => running.game.world.actors.length).toBe(0);
    await running.server.close();
    running = await start(port);
    // The class last chosen in this browser is the second one's.
    const later = await open();
    await expect.poll(() => own(later)).toBe('sentinel 2');
    const another = await open();
    await expect.poll(() => own(another)).toBe('hexdealer 3');
    await context.close();
    await running.server.close();
});

test('a tab with the same page id takes over once, and the other one offers to take it back', async ({
    context,
    game,
    serverUrl,
}) => {
    const [first, second] = [await context.newPage(), await context.newPage()];
    const tabs = [first, second];
    for (const tab of tabs) {
        await prepare(tab, serverUrl, 0);
        // As if it was duplicated while it showed another site, so that both know the same last page.
        await tab.addInitScript(() => {
            if (sessionStorage.getItem('was-here')) return;
            sessionStorage.setItem('was-here', 'yes');
            sessionStorage.setItem('entailorment-last-page', 'shared');
        });
        await tab.goto('/?renderer=flat');
    }
    const title = (tab: Page) => tab.locator('#menu .title');
    const other = 'The game goes on in another tab';
    await expect(title(first)).toHaveText(other);
    const played = () =>
        game.world.actors.filter(({ kind }) => kind === 'player').map(({ id }) => id);
    const before = played();
    expect(before).toHaveLength(1);
    // Longer than it takes to reconnect.
    await first.waitForTimeout(2500);
    expect(played()).toEqual(before);
    await expect(title(second)).not.toHaveText(other);

    await first.bringToFront();
    await first.getByRole('button', { name: 'Play here instead' }).click();
    await expect(title(second)).toHaveText(other);
    await expect(first.locator('#menu')).toBeHidden();
    expect(played()).toHaveLength(1);
});

test('says that nothing is saved when the save is from another version', async ({
    browser,
}, testInfo) => {
    const path = testInfo.outputPath('play.json');
    writeFileSync(path, '{"migrations": ["to2Else"]}');
    const file = createSaveFile(path, { log: () => {} });
    const game = createGame(calm, 'player', Date.now, loud, undefined, undefined, {}, file);
    const server = await serve(game, '127.0.0.1', 0);
    const page = await browser.newPage();
    await prepare(page, `ws://127.0.0.1:${server.port}`, 0);
    await page.goto('/?renderer=flat');
    const message = page.locator('#message');
    await expect(message).toContainText('from another version');
    // All of it can be read.
    await expect(message).toBeInViewport({ ratio: 1 });
    await page.keyboard.press('Escape');
    await expect(page.locator('#menu .note')).toContainText('Nothing is saved');
    await page.close();
    await server.close();
});
