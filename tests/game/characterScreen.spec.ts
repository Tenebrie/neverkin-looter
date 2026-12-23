import type { Page } from '@playwright/test';
import { content } from '../../src/content/gameContent.ts';
import { createGame } from '../../src/server/game.ts';
import { serve } from '../../src/server/webSocketServer.ts';
import { strictHost } from '../support/host.ts';
import { expect, test as base, startCharacter } from './fixtures.ts';

const calm = { ...content, room: { ...content.room, actors: [] } };

/** On a server where players choose their character. */
const test = base.extend({
    game: async ({}, use) => {
        await use(createGame(calm, undefined, () => 1, strictHost, undefined, undefined, {}));
    },
    page: async ({ context, serverUrl }, use) => {
        const page = await context.newPage();
        await page.addInitScript((server) => (window.gameConfig = { server }), serverUrl);
        await use(page);
    },
});

const isPlaying = (page: Page) => page.locator('body[data-ready="true"]');

async function chooseGender(page: Page) {
    await startCharacter(page, '', 'male');
    await page.getByRole('radio', { name: 'Male', exact: true }).press('f');
}
for (const [where, press] of [
    // Without it, the same steps leave the item where it is.
    ['nowhere', () => Promise.resolve()],
    ['on the list of genders', (page: Page) => chooseGender(page)],
    ['on a button', (page: Page) => page.locator('#characters button:visible').first().press('f')],
] as const)
    test(`a key pressed ${where} does nothing in the game afterwards`, async ({ page, game }) => {
        await page.goto('/?renderer=flat');
        const create = async (name: string) => {
            await startCharacter(page, name);
            await page.getByRole('button', { name: 'Step into town' }).click();
            await expect(isPlaying(page)).toBeAttached();
        };
        // The first to enter starts the world, so the item can only be there after that.
        await create('Wren');
        await page.keyboard.press('Escape');
        await page.getByRole('button', { name: 'Leave to characters' }).click();
        await expect(page.locator('#characters')).toBeVisible();
        await expect.poll(() => game.world.actors.length).toBe(0);
        const [kind = ''] = Object.keys(content.items);
        const id = game.world.nextId++;
        const position = { x: 0.5, y: 0.5 };
        const lies = { id, item: { id, kind }, position, from: position, droppedAt: 0, freeAt: 0 };
        game.world.drops = [...game.world.drops, lies];

        await press(page);
        await create('Ash');
        const { tick } = game.world;
        await expect.poll(() => game.world.tick).toBeGreaterThan(tick + 60);
        expect(game.world.drops.map((drop) => drop.id)).toContain(id);
    });

test('a key pressed while choosing does not change whether items are named', async ({ page }) => {
    await page.goto('/?renderer=flat');
    await page.getByRole('radio', { name: 'Hexdealer' }).press('z');
    await page.waitForTimeout(300);
    const stored = await page.evaluate(() => localStorage.getItem('entailorment-nameless-items'));
    expect(stored).toBeNull();
});

test('what was typed stays when the connection is lost for a moment', async ({ page, context }) => {
    const own = createGame(calm, undefined, () => 1, strictHost);
    const first = await serve(own, '127.0.0.1', 0);
    const { port } = first;
    await page.addInitScript(
        (server) => (window.gameConfig = { server }),
        `ws://127.0.0.1:${port}`,
    );
    await page.goto('/?renderer=flat');
    await page.getByLabel('Name').fill('Wren');
    await first.close();
    await page.waitForTimeout(1000);
    const second = await serve(own, '127.0.0.1', port);
    await expect(page.locator('#characters')).toBeVisible();
    await page.waitForTimeout(1500);
    const typed = await page.getByLabel('Name').inputValue();
    await context.close();
    await second.close();
    expect(typed).toBe('Wren');
});

test('leaving with everything open for another class leaves nothing behind', async ({
    page,
    game,
}) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto('/?renderer=flat');
    await page.getByLabel('Name').fill('Wren');
    await page.getByRole('button', { name: 'Step into town' }).click();
    await expect(isPlaying(page)).toBeAttached();
    await page.keyboard.press('i');
    await page.keyboard.down('d');
    // As when the tab is hidden, which opens the menu over whatever is open.
    await page.evaluate(() => {
        Object.defineProperty(document, 'hidden', { value: true, configurable: true });
        document.dispatchEvent(new Event('visibilitychange'));
        Object.defineProperty(document, 'hidden', { value: false, configurable: true });
    });
    await page.keyboard.up('d');
    await page.getByRole('button', { name: 'Leave to characters' }).click();
    await startCharacter(page, 'Ash', 'sentinel');
    await page.getByRole('button', { name: 'Step into town' }).click();
    await expect(isPlaying(page)).toBeAttached();
    await expect(page.locator('#characters')).toBeHidden();
    const at = () => game.world.actors.map(({ name, position }) => [name, position]);
    const before = at();
    const { tick } = game.world;
    await expect.poll(() => game.world.tick).toBeGreaterThan(tick + 60);
    expect(at()).toEqual(before);
    expect(before).toHaveLength(1);
    await expect(page.locator('#menu')).toBeHidden();
    expect(errors).toEqual([]);
});
