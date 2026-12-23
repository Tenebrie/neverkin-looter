import type { Page } from '@playwright/test';
import { content } from '../../src/content/gameContent.ts';
import { createGame } from '../../src/server/game.ts';
import { strictHost } from '../support/host.ts';
import { expect, test as base } from './fixtures.ts';

const calm = { ...content, room: { ...content.room, actors: [] } };

/** On a server where players choose their character, unlike in the other tests. */
const test = base.extend({
    game: async ({}, use) => {
        await use(createGame(calm, undefined, () => 1, strictHost, undefined, undefined, {}));
    },
});

const screen = (page: Page) => page.locator('#characters');
const isPlaying = (page: Page) => page.locator('body[data-ready="true"]');
const listed = (page: Page) => screen(page).locator('li button');

async function create(page: Page, name: string, kind: string, body: string, gender: string) {
    await page.getByLabel('Name').fill(name);
    await page.getByLabel('Class').selectOption(kind);
    await page.getByLabel('Body').selectOption(body);
    await page.getByLabel('Gender').selectOption(gender);
    await page.getByRole('button', { name: 'Create and play' }).click();
    await expect(isPlaying(page)).toBeAttached();
    await expect(screen(page)).toBeHidden();
}
async function leave(page: Page) {
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Leave to characters' }).click();
    await expect(screen(page)).toBeVisible();
}

test('create a character, go back in after a reload, and leave for another', async ({
    browser,
    context,
    game,
    serverUrl,
}, testInfo) => {
    const open = async (from = context) => {
        const page = await from.newPage();
        await page.addInitScript((server) => (window.gameConfig = { server }), serverUrl);
        await page.goto('/?renderer=flat');
        return page;
    };
    const who = () =>
        game.world.actors.map(({ name, kind, body, gender }) => [name, kind, body, gender]);
    const page = await open();
    await expect(screen(page)).toBeVisible();
    await expect(page.getByText('Your characters')).toBeHidden();
    await expect(screen(page).getByText('Town portal')).toBeVisible();
    expect(game.world.actors).toEqual([]);
    // Keys are for typing here, and nothing of the game opens.
    await page.getByLabel('Name').press('Escape');
    await page.getByLabel('Name').pressSequentially(' i ');
    await expect(page.locator('#menu')).toBeHidden();
    await page.getByLabel('Name').fill('  ');
    await page.getByRole('button', { name: 'Create and play' }).click();
    await expect(page.getByText('A name has 1 to 24')).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath('creator.png') });

    // Text from players never becomes a part of the page.
    const name = '<b id="bold">Wren</b>';
    await create(page, name, 'hexdealer', 'human', 'nonbinary');
    const wren = [name, 'hexdealer', 'human', 'nonbinary'];
    expect(who()).toEqual([wren]);
    await page.reload();
    await expect(isPlaying(page)).toBeAttached();
    await expect(screen(page)).toBeHidden();
    expect(who()).toEqual([wren]);

    // Another window of the browser can't have the same one.
    const other = await open();
    await expect(listed(other)).toBeDisabled();
    await expect(listed(other)).toContainText(name);
    await create(other, 'Ash', 'sentinel', 'cervitaur', 'male');
    await expect(page.locator('#friends .name')).toHaveText('Ash');
    await expect(other.locator('#friends .name')).toHaveText(name);
    await expect(other.locator('#bold')).toHaveCount(0);

    await leave(page);
    await expect(listed(page)).toHaveCount(2);
    await expect(listed(page).nth(1)).toBeDisabled();
    await expect.poll(who).toEqual([['Ash', 'sentinel', 'cervitaur', 'male']]);
    await page.screenshot({ path: testInfo.outputPath('list.png') });
    // Whoever left on purpose is asked again.
    await page.reload();
    await listed(page).first().click();
    await expect(isPlaying(page)).toBeAttached();
    await expect.poll(who).toContainEqual(wren);

    // Someone else's browser knows nothing of these.
    const stranger = await open(await browser.newContext());
    await expect(screen(stranger)).toBeVisible();
    await expect(listed(stranger)).toHaveCount(0);
    await stranger.context().close();
});

test('there is no way to the characters from a rift', async ({ context, game, serverUrl }) => {
    const page = await context.newPage();
    await page.addInitScript((server) => (window.gameConfig = { server }), serverUrl);
    await page.goto('/?renderer=flat');
    await create(page, 'Wren', 'hexdealer', 'human', 'female');
    await page.evaluate(() => window.game?.run('rift 1'));
    await expect.poll(() => (game.world.actors[0]?.position.x ?? 0) > 900).toBe(true);
    await page.keyboard.press('Escape');
    await expect(page.getByText('Paused')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Leave to characters' })).toBeHidden();
});
