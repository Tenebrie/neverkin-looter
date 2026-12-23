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
const listed = (page: Page) => screen(page).locator('li .play');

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

test('delete a character, but only when that is what was meant', async ({
    context,
    serverUrl,
}, testInfo) => {
    const open = async () => {
        const page = await context.newPage();
        await page.addInitScript((server) => (window.gameConfig = { server }), serverUrl);
        await page.goto('/?renderer=flat');
        return page;
    };
    const page = await open();
    await create(page, 'Ash', 'dancer', 'human', 'male');
    await leave(page);
    await create(page, 'Wren', 'hexdealer', 'human', 'female');
    await leave(page);
    const entry = (of: Page, name: string) => screen(of).locator('li').filter({ hasText: name });
    const question = page.getByRole('alertdialog', { name: 'Delete Ash? Level 1, ' });
    const remove = entry(page, 'Ash').getByRole('button', { name: 'Delete' });
    const keep = page.getByRole('button', { name: 'Keep' });

    // Every way of keeping, of which a double click is one.
    await remove.click();
    await expect(question).toBeVisible();
    await expect(keep).toBeFocused();
    await page.screenshot({ path: testInfo.outputPath('question.png') });
    await page.keyboard.press('Enter');
    await expect(question).toBeHidden();
    await expect(remove).toBeFocused();
    await remove.click();
    await page.getByText('Your characters').click();
    await page.keyboard.press('Escape');
    await expect(question).toBeHidden();
    await remove.dblclick();
    await expect(question).toBeHidden();
    await expect(listed(page)).toHaveCount(2);

    // The question goes with the character that it is about, and doesn't come back by itself.
    await remove.click();
    const other = await open();
    await listed(other).filter({ hasText: 'Ash' }).click();
    await expect(isPlaying(other)).toBeAttached();
    await expect(question).toBeHidden();
    await expect(remove).toBeDisabled();
    await leave(other);
    await expect(remove).toBeEnabled();
    await expect(question).toBeHidden();

    // It stays, along with the focus, when something else in the list changes.
    await remove.click();
    await expect(keep).toBeFocused();
    await listed(other).filter({ hasText: 'Wren' }).click();
    await expect(isPlaying(other)).toBeAttached();
    await expect(listed(page).filter({ hasText: 'Wren' })).toBeDisabled();
    await expect(question).toBeVisible();
    await expect(keep).toBeFocused();
    await leave(other);

    // Wren takes the place of Ash, and a second click there doesn't play her.
    const spot = await question.getByRole('button', { name: 'Delete' }).boundingBox();
    if (!spot) throw new Error('Nothing to click');
    const [x, y] = [spot.x + spot.width / 2, spot.y + spot.height / 2];
    await page.mouse.click(x, y);
    await page.waitForFunction(() => document.querySelectorAll('#characters li').length === 1);
    await page.mouse.click(x, y);
    for (const one of [page, other]) {
        await expect(entry(one, 'Ash')).toHaveCount(0);
        await expect(entry(one, 'Wren')).toHaveCount(1);
    }
    await expect(isPlaying(page)).not.toBeAttached();
    await page.reload();
    await expect(listed(page)).toBeEnabled();
    await listed(page).click();
    await expect(isPlaying(page)).toBeAttached();
});
