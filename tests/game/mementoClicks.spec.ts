import type { Page } from '@playwright/test';
import type { Game } from '../../src/server/game.ts';
import type { BagItem, Inventory } from '../../src/sim/inventory.ts';
import { STORAGES } from '../../src/sim/inventory.ts';
import { expect, test } from './fixtures.ts';

test.use({ spawns: false, lag: 800 });

const getPlayer = (game: Game) => {
    const player = game.world.actors.find(({ kind }) => kind === 'player');
    if (!player?.inventory) throw new Error('No player');
    return player as typeof player & { inventory: Inventory };
};
const setBag = (game: Game, bag: BagItem[]) => {
    const player = getPlayer(game);
    player.inventory = { ...player.inventory, bag };
};
const countAffixes = (game: Game) =>
    getPlayer(game).inventory.bag.find(({ item }) => item.id === 9001)?.item.affixes?.length;

async function findCell(page: Page, x: number, y: number) {
    const box = await page.locator('#inventory .bag').boundingBox();
    if (!box) throw new Error('No bag');
    const cell = box.width / STORAGES.bag.width;
    return [box.x + (x + 0.5) * cell, box.y + (y + 0.5) * cell] as const;
}
const buttons: BagItem = {
    x: 0,
    y: 0,
    turns: 0,
    item: { id: 9000, kind: 'blueThread', count: 5 },
};
const vest: BagItem = {
    ...{ x: 3, y: 0, turns: 0 },
    item: { id: 9001, kind: 'quiltedVest', level: 1, affixes: [{ id: 'insulated', value: 20 }] },
};
async function takeThread(page: Page, game: Game) {
    await page.goto('/?renderer=flat');
    setBag(game, [buttons, vest]);
    await page.keyboard.press('KeyI');
    await expect(page.locator('#inventory .bag .item')).toHaveCount(2);
    await page.mouse.click(...(await findCell(page, 0, 0)), { button: 'right' });
    await expect(page.locator('#craft-cursor')).toBeVisible();
    await page.waitForTimeout(300);
}

test('two quick clicks use one memento, also when something else in the bag changes', async ({
    page,
    game,
}) => {
    await takeThread(page, game);
    const spot = await findCell(page, 3, 0);
    // Something picked up a moment ago arrives between the clicks.
    const { bag } = getPlayer(game).inventory;
    setBag(game, [...bag, { x: 8, y: 0, turns: 0, item: { id: 9005, kind: 'whiteThread' } }]);
    await page.waitForTimeout(200);
    await expect(page.locator('#inventory .bag .item')).toHaveCount(2);
    await page.mouse.click(...spot);
    await expect(page.locator('#inventory .bag .item')).toHaveCount(3);
    await page.waitForTimeout(220);
    // The first one hasn't been answered yet.
    await expect(page.locator('#inventory .bag [data-item=quiltedVest]')).toHaveAttribute(
        'data-rarity',
        'magic',
    );
    await page.mouse.click(...spot);
    await page.waitForTimeout(2500);
    expect(countAffixes(game)).toBe(2);
});

test('a click that sends an item across does not use a memento on it', async ({ page, game }) => {
    await takeThread(page, game);
    await page.keyboard.down('ControlOrMeta');
    await page.mouse.click(...(await findCell(page, 3, 0)));
    await page.keyboard.up('ControlOrMeta');
    await page.waitForTimeout(2500);
    const kept = getPlayer(game).inventory.bag.find(({ item }) => item.id === 9000);
    expect(kept?.item.count).toBe(5);
});

test('two quick clicks on an affix use one memento, until the first is answered', async ({
    page,
    game,
}) => {
    await page.goto('/?renderer=flat');
    const lift: BagItem = {
        ...{ x: 0, y: 0, turns: 0 },
        item: { id: 9000, kind: 'elevatorButton', count: 5 },
    };
    const coat: BagItem = {
        ...{ x: 3, y: 0, turns: 0 },
        item: {
            ...{ id: 9001, kind: 'tidewardensCoat', level: 10 },
            affixes: [{ id: 'healthy', value: 5 }],
        },
    };
    setBag(game, [lift, coat]);
    await page.keyboard.press('KeyI');
    await expect(page.locator('#inventory .bag .item')).toHaveCount(2);
    await page.mouse.click(...(await findCell(page, 0, 0)), { button: 'right' });
    await page.mouse.click(...(await findCell(page, 3, 0)));
    const row = page.locator('#craft-picker [data-affix=healthy]');
    await expect(row).toBeEnabled();
    await page.waitForTimeout(300);
    await row.dblclick();
    await page.waitForTimeout(2500);
    const left = getPlayer(game).inventory.bag.find(({ item }) => item.id === 9000);
    expect(left?.item.count).toBe(4);
});
