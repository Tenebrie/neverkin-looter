import type { Page } from '@playwright/test';
import { HIGHER_LEVELS } from '../../src/content/defineHigherBase.ts';
import type { Game } from '../../src/server/game.ts';
import { STORAGES } from '../../src/sim/inventory.ts';
import type { Inventory } from '../../src/sim/inventory.ts';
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
            { id: 'healthy', value: 10 },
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
            place(10, { id: 9003, kind: 'chaoticWindingKey' }),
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
    await expect(list.locator('[data-affix=healthy]')).toBeDisabled();
    // Clicks right after the list opened are those of a double click.
    await page.waitForTimeout(250);
    await list.locator('[data-affix=insulated]').click();
    await expect.poll(() => listAffixes(game, 9001)).toEqual(['fireproof', 'healthy', 'ofNerve']);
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
    const all = await list.locator('[data-affix=lined] .outcomes').boundingBox();
    expect((all?.y ?? 0) + (all?.height ?? 0)).toBeLessThanOrEqual(720);
    await page.keyboard.press('Escape');
    await expect(list).toBeHidden();
    await expect(page.locator('#craft-cursor')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#craft-cursor')).toBeHidden();
    await expect(page.locator('#inventory')).toBeVisible();
});

function setBag(game: Game, bag: Inventory['bag']) {
    const player = game.world.actors.find(({ kind }) => kind === 'player');
    if (player) player.inventory = { ...getInventory(game), bag };
}
const countKeys = (game: Game) =>
    getInventory(game).bag.find(({ item }) => item.id === 9000)?.item.count;
const vest: Item = {
    ...{ id: 9001, kind: 'quiltedVest', level: 1, name: 'Grim Vest' },
    affixes: [
        { id: 'insulated', value: 20 },
        { id: 'ofPlanting', value: 5 },
        { id: 'ofNerve', value: 9 },
    ],
};
const keys = { x: 0, y: 0, turns: 0 as const, item: { id: 9000, kind: 'windingKey', count: 9 } };

test('dodging after a turn does not use up another key', async ({ page, game }) => {
    await page.goto('/?renderer=flat');
    setBag(game, [keys, { x: 2, y: 0, turns: 0, item: vest }]);
    await page.keyboard.press('KeyI');
    await expect(page.locator('#inventory .bag .item')).toHaveCount(2);
    await page.mouse.click(...(await findCell(page, 0, 0)), { button: 'right' });
    await page.mouse.click(...(await findCell(page, 2, 0)));
    await page.waitForTimeout(250);
    await page.locator('#craft-picker [data-affix=insulated]').click();
    await expect.poll(() => countKeys(game)).toBe(8);
    await page.waitForTimeout(400);
    await page.keyboard.press('Space');
    await page.waitForTimeout(600);
    expect(countKeys(game)).toBe(8);
});

/** Its middle row, which the list puts at the height of the pointer, can be turned. */
const turnable: Item = {
    ...vest,
    affixes: [
        { id: 'insulated', value: 20 },
        { id: 'ofNerve', value: 9 },
        { id: 'ofTemporalDilation', value: 3 },
    ],
};
test('a double click on an item does not use a key, where the list covers it', async ({
    page,
    game,
}) => {
    await page.setViewportSize({ width: 900, height: 720 });
    await page.goto('/?renderer=flat');
    setBag(game, [
        { ...keys, x: 11 },
        { x: 0, y: 2, turns: 0, item: turnable },
    ]);
    await page.keyboard.press('KeyI');
    await expect(page.locator('#inventory .bag .item')).toHaveCount(2);
    // Anywhere on it, as the list is around the height of the pointer.
    for (const y of [2, 3, 4]) {
        await page.mouse.click(...(await findCell(page, 11, 0)), { button: 'right' });
        const spot = await findCell(page, 0, y);
        await page.mouse.click(...spot);
        await page.mouse.click(...spot);
        await page.waitForTimeout(400);
        await page.keyboard.press('Escape');
        await page.keyboard.press('Escape');
        if (await page.locator('#inventory').isHidden()) await page.keyboard.press('KeyI');
    }
    expect(countKeys(game)).toBe(9);
});

test('a memento for whole items works on a click, once for a double click', async ({
    page,
    game,
}) => {
    await page.goto('/?renderer=flat');
    setBag(game, [
        { x: 0, y: 0, turns: 0, item: { id: 9000, kind: 'blueThread', count: 5 } },
        { x: 1, y: 0, turns: 0, item: { id: 9002, kind: 'whiteThread', count: 2 } },
        { x: 3, y: 0, turns: 0, item: { id: 9001, kind: 'quiltedVest', level: 1 } },
    ]);
    await page.keyboard.press('KeyI');
    await expect(page.locator('#inventory .bag .item')).toHaveCount(3);
    const vest = page.locator('#inventory .bag [data-item=quiltedVest]');
    // It isn't magic yet.
    await page.mouse.click(...(await findCell(page, 0, 0)), { button: 'right' });
    await expect(vest).toHaveAttribute('data-useless');
    await page.mouse.click(...(await findCell(page, 1, 0)), { button: 'right' });
    await expect(vest).not.toHaveAttribute('data-useless');
    await page.mouse.click(...(await findCell(page, 3, 0)));
    await expect.poll(() => listAffixes(game, 9001)?.length).toBe(1);
    await expect(page.locator('#craft-picker')).toBeHidden();
    await expect(vest).toHaveAttribute('data-rarity', 'magic');

    await page.mouse.click(...(await findCell(page, 0, 0)), { button: 'right' });
    const spot = await findCell(page, 3, 0);
    await page.waitForTimeout(250);
    await page.mouse.click(...spot, { clickCount: 2, delay: 20 });
    await page.waitForTimeout(600);
    expect(listAffixes(game, 9001)).toHaveLength(2);
    expect(countKeys(game)).toBe(4);
    // It goes on with the next click.
    await page.mouse.click(...spot);
    await expect.poll(() => listAffixes(game, 9001)?.length).toBe(3);
    await expect(vest).toHaveAttribute('data-rarity', 'rare');
});

test('what the last memento did can still be read, until the next click', async ({
    page,
    game,
}) => {
    await page.goto('/?renderer=flat');
    setBag(game, [
        { x: 0, y: 0, turns: 0, item: { id: 9000, kind: 'windingKey' } },
        { x: 2, y: 0, turns: 0, item: vest },
    ]);
    await page.keyboard.press('KeyI');
    await expect(page.locator('#inventory .bag .item')).toHaveCount(2);
    await page.mouse.click(...(await findCell(page, 0, 0)), { button: 'right' });
    await page.mouse.click(...(await findCell(page, 2, 0)));
    await page.waitForTimeout(250);
    const list = page.locator('#craft-picker');
    await list.locator('[data-affix=insulated]').click();
    await expect.poll(() => countKeys(game)).toBeUndefined();
    await expect(list.locator('.turn[data-turned] .was')).toContainText('Static Resistance');
    await expect(list.locator('.turn .arrow')).toHaveText(['', '', '']);
    await expect(page.locator('#craft-cursor')).toBeHidden();
    await page.mouse.click(5, 5);
    await expect(list).toBeHidden();
});

test('an item of a higher level can be carried, but not put on, and says so', async ({
    page,
    game,
}) => {
    await page.goto('/?renderer=flat');
    const { from: level } = HIGHER_LEVELS;
    setBag(game, [{ x: 0, y: 0, turns: 0, item: { id: 9001, kind: 'overlock', level } }]);
    await page.keyboard.press('KeyI');
    await expect(page.locator('#inventory .bag .item')).toHaveCount(1);
    await page.mouse.move(...(await findCell(page, 0, 0)));
    await expect(page.locator('#item-tooltip .level.unfit')).toHaveText(
        `Requires level ${level - 2}`,
    );
    await page.mouse.click(...(await findCell(page, 0, 0)), { button: 'right' });
    await expect(page.locator('#message')).toContainText('level is too low');
    await page.waitForTimeout(400);
    expect(getInventory(game).bag.map(({ item }) => item.id)).toEqual([9001]);
});
