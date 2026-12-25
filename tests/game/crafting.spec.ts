import type { Page } from '@playwright/test';
import type { Game } from '../../src/server/game.ts';
import { STORAGES } from '../../src/sim/inventory.ts';
import type { Item } from '../../src/sim/items.ts';
import { expect, test } from './fixtures.ts';

test.use({ spawns: false, lag: 100 });

const getInventory = (game: Game) => {
    const player = game.world.actors.find(({ kind }) => kind === 'player');
    if (!player?.inventory) throw new Error('No player');
    return player.inventory;
};
const listAffixes = (game: Game, id: number) =>
    getInventory(game)
        .bag.find(({ item }) => item.id === id)
        ?.item.affixes?.map((one) => one.id);

async function findCell(page: Page, x: number, y: number) {
    const box = await page.locator('#inventory .bag').boundingBox();
    if (!box) throw new Error('No bag');
    const cell = box.width / STORAGES.bag.width;
    return [box.x + (x + 0.5) * cell, box.y + (y + 0.5) * cell] as const;
}

test('a key from the bag turns the affix that the player chooses, again and again', async ({
    page,
    game,
}) => {
    await page.goto('/?renderer=flat');
    const vest: Item = {
        ...{ id: 9001, kind: 'quiltedVest', level: 1, name: 'Grim Vest' },
        affixes: [
            { id: 'insulated', value: 20 },
            { id: 'ofPlanting', value: 5 },
            { id: 'ofNerve', value: 9 },
        ],
    };
    const place = (x: number, item: Item) => ({ x, y: 0, turns: 0 as const, item });
    const player = game.world.actors.find(({ kind }) => kind === 'player');
    if (!player) throw new Error('No player');
    player.inventory = {
        ...getInventory(game),
        bag: [
            place(0, { id: 9000, kind: 'windingKey', count: 2 }),
            place(2, vest),
            place(6, { id: 9002, kind: 'ropeBelt', level: 1 }),
            place(10, { id: 9003, kind: 'overwoundKey' }),
        ],
    };
    await page.keyboard.press('KeyI');
    await expect(page.locator('#inventory .bag .item')).toHaveCount(4);
    await page.mouse.click(...(await findCell(page, 0, 0)), { button: 'right' });
    await expect(page.locator('#craft-cursor')).toBeVisible();
    await expect(page.locator('#inventory [data-item=ropeBelt]').first()).toHaveAttribute(
        'data-useless',
    );
    await page.mouse.click(...(await findCell(page, 2, 0)));
    const list = page.locator('#craft-picker');
    // The only one of its family can't be turned.
    await expect(list.locator('[data-affix=ofPlanting]')).toBeDisabled();
    await list.locator('[data-affix=insulated]').click();
    await expect
        .poll(() => listAffixes(game, 9001))
        .toEqual(['fireproof', 'ofPlanting', 'ofNerve']);
    // The list goes on with what it is now, until there are no more keys.
    await expect(list.locator('[data-affix=fireproof]')).toBeVisible();
    await page.waitForTimeout(250);
    await list.locator('[data-affix=fireproof]').click();
    await expect.poll(() => listAffixes(game, 9001)?.[0]).toBe('lined');
    await expect(list).toBeHidden();
    await expect(page.locator('#craft-cursor')).toBeHidden();

    // Escape goes back one step at a time.
    await page.mouse.click(...(await findCell(page, 10, 0)), { button: 'right' });
    await page.mouse.click(...(await findCell(page, 2, 0)));
    await list.locator('[data-affix=lined]').hover();
    await expect(list.locator('[data-affix=lined] .outcome')).toHaveCount(4);
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
    await page.keyboard.press('Escape');
    await expect(list).toBeHidden();
    await expect(page.locator('#craft-cursor')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#craft-cursor')).toBeHidden();
    await expect(page.locator('#inventory')).toBeVisible();
});
