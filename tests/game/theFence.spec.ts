import type { Page } from '@playwright/test';
import { content } from '../../src/content/gameContent.ts';
import type { Game } from '../../src/server/game.ts';
import { STORAGES } from '../../src/sim/inventory.ts';
import { expect, test } from './fixtures.ts';

/** Fixed prices and a fixed share of them, whatever the live ones are. The client gets the same in `prepare`. */
const worth = { common: 10, magic: 20, rare: 60, legendary: 200 };
const buys = { share: 0.5, gives: 'hotGoods' };
const items = { ...content.items, theFence: { ...content.items.theFence, buys } };
test.use({ spawns: false, lag: 100, changes: { trade: { ...content.trade, worth }, items } });

const getPlayer = (game: Game) => {
    const player = game.world.actors.find(({ kind }) => kind === 'player');
    if (!player) throw new Error('No player');
    return player;
};
const getAccount = (game: Game) => {
    const account = game.world.accounts?.[getPlayer(game).account ?? -1];
    if (!account) throw new Error('No account');
    return account;
};
const countStacks = (game: Game) => getPlayer(game).buffs.hotGoods?.stacks ?? 0;

/** Someone with it in both hands and these in the bag, 3 cells apart. Their collection lacks only the hat. */
async function prepare(page: Page, game: Game, kinds: readonly string[]) {
    await page.evaluate(
        ({ prices, buyer }) => {
            const its = window.game?.content;
            Object.assign(its?.trade ?? {}, { worth: prices });
            Object.assign(its?.items?.theFence ?? {}, { buys: buyer });
        },
        { prices: worth, buyer: buys },
    );
    const player = getPlayer(game);
    const make = (kind: string) => ({ id: game.world.nextId++, kind, level: 1 });
    const fence = make('theFence');
    const bag = kinds.map((kind, index) => ({
        ...{ item: make(kind), x: index * 3, y: 0, turns: 0 as const },
    }));
    player.inventory = { worn: { mainHand: fence, offHand: fence }, bag };
    const has = getAccount(game);
    const known = Object.keys(content.items).filter((kind) => kind !== 'pointedHat');
    game.world.accounts = {
        ...game.world.accounts,
        [player.account ?? -1]: { ...has, collection: { ...has.collection, kinds: known } },
    };
    await page.keyboard.press('KeyI');
    await expect(page.locator('#inventory .bag .item')).toHaveCount(kinds.length);
}

async function findCell(page: Page, x: number, y: number) {
    const box = await page.locator('#inventory .bag').boundingBox();
    if (!box) throw new Error('No bag');
    const cell = box.width / STORAGES.bag.width;
    return [box.x + (x + 0.5) * cell, box.y + (y + 0.5) * cell] as const;
}

async function clickWithControl(page: Page, x: number, y: number) {
    await page.keyboard.down('Control');
    await page.mouse.click(...(await findCell(page, x, y)));
    await page.keyboard.up('Control');
}

test('things are sold to it by dropping them on it and with Ctrl and a click, away from any shop', async ({
    page,
    game,
}, testInfo) => {
    await page.goto('/');
    await prepare(page, game, ['softBoots', 'softBoots', 'harbourCutlass']);
    const slot = page.locator('#inventory .slot[data-slot="offHand"]');
    const heldPrice = page.locator('#held-item .price');

    // Held over it, it says what it pays.
    await page.mouse.click(...(await findCell(page, 0, 0)));
    await expect(page.locator('#held-item')).toBeVisible();
    await expect(heldPrice).toBeHidden();
    await slot.hover();
    await expect(slot).toHaveAttribute('data-drop', 'free');
    await expect(heldPrice).toHaveText('Sells for 5 scrap');
    await page.screenshot({ path: testInfo.outputPath('holding.png') });
    await page.mouse.down();
    await page.mouse.up();
    await expect(page.locator('#held-item')).toBeHidden();
    await expect.poll(() => getAccount(game).scrap).toBe(5);
    expect(countStacks(game)).toBe(1);
    await expect(page.locator('#inventory .purse .amount')).toHaveText('5');

    await page.mouse.move(...(await findCell(page, 3, 0)));
    await expect(page.locator('#item-tooltip .price')).toHaveText('Sells for 5 scrap');
    await clickWithControl(page, 3, 0);
    await expect.poll(() => getAccount(game).scrap).toBe(10);
    expect(countStacks(game)).toBe(2);
    // Nothing is on the ground.
    expect(game.world.drops ?? []).toHaveLength(0);

    // A weapon is sold like anything else.
    await page.mouse.click(...(await findCell(page, 6, 0)));
    await slot.hover();
    await expect(heldPrice).toHaveText('Sells for 5 scrap');
    await page.mouse.down();
    await page.mouse.up();
    await expect.poll(() => getAccount(game).scrap).toBe(15);
    expect(countStacks(game)).toBe(3);
    expect(getPlayer(game).inventory?.worn.offHand?.kind).toBe('theFence');
});

test('it buys from inside the bag too, and a right click swaps it for a weapon', async ({
    page,
    game,
}) => {
    await page.goto('/');
    await prepare(page, game, ['harbourCutlass', 'softBoots']);
    await page.mouse.click(...(await findCell(page, 0, 0)), { button: 'right' });
    await expect.poll(() => getPlayer(game).inventory?.worn.mainHand?.kind).toBe('harbourCutlass');
    const lying = getPlayer(game).inventory?.bag.find(({ item }) => item.kind === 'theFence');
    if (!lying) throw new Error('It is not in the bag');

    await page.mouse.click(...(await findCell(page, 3, 0)));
    await expect(page.locator('#held-item')).toBeVisible();
    await page.mouse.move(...(await findCell(page, lying.x + 1, lying.y + 1)));
    await expect(page.locator('#held-item .price')).toHaveText('Sells for 5 scrap');
    await page.mouse.down();
    await page.mouse.up();
    await expect.poll(() => getAccount(game).scrap).toBe(5);
    await expect(page.locator('#held-item')).toBeHidden();
    expect(countStacks(game)).toBe(0);
    expect(getPlayer(game).inventory?.bag.map(({ item }) => item.kind)).toEqual(['theFence']);
});

test('it asks before it takes a unique, and nothing else', async ({ page, game }, testInfo) => {
    await page.goto('/');
    await prepare(page, game, ['overlock', 'pointedHat']);
    const confirm = page.locator('#confirm');
    const count = () => getPlayer(game).inventory?.bag.length;

    await clickWithControl(page, 0, 0);
    await expect(confirm).toBeVisible();
    await expect(confirm).toContainText('Overlock');
    await page.screenshot({ path: testInfo.outputPath('asking.png') });
    await confirm.getByText('Keep it').click();
    await expect(confirm).toBeHidden();
    await page.waitForTimeout(300);
    expect([count(), countStacks(game)]).toEqual([2, 0]);

    await clickWithControl(page, 0, 0);
    await confirm.getByText('Sell it').click();
    await expect.poll(count).toBe(1);
    expect(countStacks(game)).toBe(1);

    // Not even about what the collection lacks, which has a mark.
    await expect(page.locator('#inventory .bag .missing-mark')).toHaveCount(1);
    await clickWithControl(page, 3, 0);
    await expect.poll(count).toBe(0);
    await expect(confirm).toBeHidden();
    expect(countStacks(game)).toBe(2);
});
