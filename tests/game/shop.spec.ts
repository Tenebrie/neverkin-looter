import type { Page } from '@playwright/test';
import { INTERACT } from '../../src/client/bindings.ts';
import { content } from '../../src/content/gameContent.ts';
import type { Game } from '../../src/server/game.ts';
import type { Account } from '../../src/sim/accounts.ts';
import { STORAGES } from '../../src/sim/inventory.ts';
import type { Item } from '../../src/sim/items.ts';
import { expect, test } from './fixtures.ts';

/** Fixed prices, whatever the live ones are. The client gets the same in `openShop`. */
const worth = { common: 10, magic: 20, rare: 60, legendary: 200 };
test.use({ spawns: false, lag: 100, changes: { trade: { ...content.trade, worth } } });

const getPlayer = (game: Game) => {
    const player = game.world.actors.find(({ kind }) => kind === 'player');
    if (!player) throw new Error('No player');
    return player;
};
const getAccount = (game: Game): Account => {
    const account = game.world.accounts?.[getPlayer(game).account ?? -1];
    if (!account) throw new Error('No account');
    return account;
};
const change = (game: Game, now: Partial<Account>) => {
    const { account = -1 } = getPlayer(game);
    game.world.accounts = {
        ...game.world.accounts,
        [account]: { ...getAccount(game), ...now },
    };
};
const listBag = (game: Game) =>
    (getPlayer(game).inventory?.bag ?? []).map(({ item }) => item.kind).sort();

/** Where the middle of a cell is on screen. */
async function findCell(page: Page, storage: 'bag' | 'shelf', x: number, y: number) {
    const box = await page.locator(`#inventory .${storage}`).boundingBox();
    if (!box) throw new Error(`No ${storage}`);
    const cell = box.width / STORAGES[storage].width;
    return [box.x + (x + 0.5) * cell, box.y + (y + 0.5) * cell] as const;
}

/** Fills the bag with these, 3 cells apart. */
function fillBag(game: Game, items: readonly Omit<Item, 'id'>[]) {
    const player = getPlayer(game);
    const bag = items.map((item, index) => ({
        ...{ item: { id: game.world.nextId++, ...item }, x: index * 3, y: 0 },
        turns: 0 as const,
    }));
    player.inventory = { worn: player.inventory?.worn ?? {}, bag };
}

/** Walks up to a keeper and opens their shop. */
async function openShop(page: Page, game: Game, keeper: string) {
    await page.evaluate((prices) => {
        Object.assign(window.game?.content.trade ?? {}, { worth: prices });
    }, worth);
    const person = game.world.plainEntities.find(({ kind }) => kind === keeper);
    if (!person) throw new Error(`No ${keeper}`);
    const { x, y } = person.position;
    getPlayer(game).position = { x, y: y + 2.5 };
    await expect(page.locator('#prompt')).toContainText('Talk');
    await page.keyboard.press(INTERACT.code);
    await page.locator('#choice').getByText('Buy & Sell').click();
    await expect(page.locator('#inventory .shelf')).toBeVisible();
    await expect(page.locator('#choice')).toBeHidden();
    return person;
}

test('things are sold, bought and bought back at a stall', async ({ page, game }, testInfo) => {
    await page.goto('/');
    fillBag(game, [
        { kind: 'softBoots', level: 1 },
        { kind: 'hatchet', level: 11 },
        // What someone started with.
        { kind: 'pointedHat' },
    ]);
    const make = (kind: string) => ({ id: game.world.nextId++, kind, level: 1 });
    const partsDealer = [
        { item: make('paringKnife'), x: 0, y: 0, price: 25 },
        { item: make('lightningStaff'), x: 2, y: 0, price: 500 },
    ].map((one) => ({ ...one, turns: 0 as const, from: 'shop' as const }));
    change(game, { scrap: 18, shelves: { ...getAccount(game).shelves, partsDealer } });
    const dealer = await openShop(page, game, 'partsDealer');
    const shop = page.locator('#inventory .shop');
    const scrap = shop.locator('.scrap .amount');
    const tags = shop.locator('.item .price');
    const message = page.locator('#message');
    const tooltip = page.locator('#item-tooltip');
    await expect(scrap).toHaveText('18');
    await expect(tags).toHaveText(['25', '500']);
    await expect(shop.locator('[data-dear]')).toHaveCount(2);
    await expect(page.locator('#character')).toBeHidden();
    const size = await shop.boundingBox();

    // What is too expensive says so, and stays.
    await page.mouse.click(...(await findCell(page, 'shelf', 0, 0)), { button: 'right' });
    await expect(message).toHaveText('Not enough scrap for it');
    await expect(tooltip.locator('.price')).toHaveText('Costs 25 scrap, and you have 18');
    // So does what is worth nothing.
    await page.mouse.click(...(await findCell(page, 'bag', 6, 0)), { button: 'right' });
    await expect(message).toContainText('worth nothing');
    await expect(tooltip.locator('.price')).toHaveText('Worth nothing to a shop');
    await expect(tags).toHaveCount(2);

    // Sold with a right click, for what the tooltip says, which is there at once.
    await page.mouse.move(...(await findCell(page, 'bag', 0, 0)));
    await expect(tooltip.locator('.price')).toHaveText('Sells for 10 scrap');
    await page.screenshot({ path: testInfo.outputPath('selling.png') });
    await page.mouse.click(...(await findCell(page, 'bag', 0, 0)), { button: 'right' });
    await expect(scrap).toHaveText('28');
    await expect(tags).toHaveText(['25', '500', '10']);
    await expect.poll(() => getAccount(game).scrap).toBe(28);
    expect(listBag(game)).toEqual(['hatchet', 'pointedHat']);

    // A click alone buys nothing.
    await page.mouse.click(...(await findCell(page, 'shelf', 0, 0)));
    await page.waitForTimeout(300);
    expect(getAccount(game).scrap).toBe(28);
    await page.mouse.click(...(await findCell(page, 'shelf', 0, 0)), { button: 'right' });
    await expect(scrap).toHaveText('3');
    await expect.poll(() => listBag(game)).toEqual(['hatchet', 'paringKnife', 'pointedHat']);
    expect(getAccount(game).scrap).toBe(3);

    // What is held is sold wherever it is dropped on the shelf, and never swapped.
    await page.mouse.click(...(await findCell(page, 'bag', 3, 0)));
    await expect(page.locator('#held-item')).toBeVisible();
    await page.mouse.move(...(await findCell(page, 'shelf', 2, 1)));
    await expect(shop.locator('.hint')).toHaveText('Sells for 20 scrap');
    await page.screenshot({ path: testInfo.outputPath('holding.png') });
    await page.mouse.down();
    await page.mouse.up();
    await expect(page.locator('#held-item')).toBeHidden();
    await expect(scrap).toHaveText('23');
    await expect(tags).toHaveText(['500', '10', '20']);
    await expect.poll(() => getAccount(game).scrap).toBe(23);
    expect(listBag(game)).toEqual(['paringKnife', 'pointedHat']);

    // Bought back for as much.
    const boots = getAccount(game).shelves.partsDealer?.find(({ price }) => price === 10);
    if (!boots) throw new Error('No boots');
    await page.mouse.move(...(await findCell(page, 'shelf', boots.x, boots.y)));
    await expect(tooltip.locator('.price')).toHaveText('Buy back for 10 scrap');
    await page.screenshot({ path: testInfo.outputPath('buyingBack.png') });
    await page.mouse.down({ button: 'right' });
    await page.mouse.up({ button: 'right' });
    await expect(scrap).toHaveText('13');
    await expect.poll(() => listBag(game)).toEqual(['paringKnife', 'pointedHat', 'softBoots']);
    expect(getAccount(game).scrap).toBe(13);
    expect(await shop.boundingBox()).toEqual(size);
    expect(game.world.drops).toEqual([]);

    // Out of reach it closes, and the bag stays open.
    getPlayer(game).position = { x: dealer.position.x, y: dealer.position.y + 14 };
    await expect(shop).toBeHidden();
    await expect(page.locator('#inventory .bag')).toBeVisible();
});

for (const keeper of ['partsDealer', 'gardener', 'curioDealer', 'bartender'])
    test(`the shop of the ${keeper} shows what it has`, async ({ page, game }, testInfo) => {
        await page.goto('/');
        fillBag(game, [
            { kind: 'softBoots', level: 1 },
            { kind: 'hatchet', level: 3 },
        ]);
        change(game, { scrap: 120 });
        await openShop(page, game, keeper);
        const shelf = page.locator('#inventory .shelf');
        const stock = getAccount(game).shelves[keeper] ?? [];
        await expect(shelf.locator('.item')).toHaveCount(stock.length);
        await expect(shelf.locator('.price')).toHaveText(stock.map(({ price }) => `${price}`));
        const fits = await shelf.locator('.price').evaluateAll((tags) =>
            tags.every((tag) => {
                const item = tag.parentElement?.getBoundingClientRect();
                return item && tag.getBoundingClientRect().left >= item.left - 1;
            }),
        );
        expect(fits, 'a price is wider than its item').toBe(true);
        await page.waitForTimeout(500);
        await page.screenshot({ path: testInfo.outputPath(`${keeper}.png`) });
        // Its price is in the tooltip as well.
        const [first] = stock;
        await page.mouse.move(...(await findCell(page, first ? 'shelf' : 'bag', 0, 0)));
        await expect(page.locator('#item-tooltip .price')).toContainText('scrap');
        await page.screenshot({ path: testInfo.outputPath(`${keeper}Tooltip.png`) });
    });
