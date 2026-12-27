import type { Page } from '@playwright/test';
import { INTERACT } from '../../src/client/bindings.ts';
import { content } from '../../src/content/gameContent.ts';
import type { Game } from '../../src/server/game.ts';
import type { Account } from '../../src/sim/accounts.ts';
import { STORAGES } from '../../src/sim/inventory.ts';
import type { Item } from '../../src/sim/items.ts';
import { expect, test } from './fixtures.ts';

/** Fixed prices, whatever the live ones are. The client gets the same in `openShop`. */
const worth = { base: 10, affix: { worst: 2, average: 2, best: 2 }, unique: 0 };
/** The bartender as one who only buys, whatever they have for now. */
const { name, wish, loves, stock } = content.trade.shops.bartender;
const bartender = { name, wish, loves, stock };
const shops = { ...content.trade.shops, bartender };
test.use({ spawns: false, lag: 100, changes: { trade: { ...content.trade, worth, shops } } });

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

/** Gives what is there away: to the shop or the locker that is open. */
async function clickWithControl(page: Page, [x, y]: readonly [number, number]) {
    await page.keyboard.down('Control');
    await page.mouse.click(x, y);
    await page.keyboard.up('Control');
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
async function openShop(page: Page, game: Game, keeper: string, offer = 'Buy & Sell') {
    await page.evaluate((prices) => {
        const { trade } = window.game?.content ?? {};
        Object.assign(trade ?? {}, { worth: prices });
        delete trade?.shops.bartender?.supplies;
    }, worth);
    const person = game.world.plainEntities.find(({ kind }) => kind === keeper);
    if (!person) throw new Error(`No ${keeper}`);
    const { x, y } = person.position;
    getPlayer(game).position = { x, y: y + 2.5 };
    await expect(page.locator('#prompt')).toContainText('Talk');
    await page.keyboard.press(INTERACT.code);
    await page.locator('#choice').getByText(offer).click();
    await expect(page.locator('#inventory .shelf')).toBeVisible();
    await expect(page.locator('#choice')).toBeHidden();
    // Drawn a frame after the panel opens, which is sooner than anyone clicks but these tests.
    await expect(page.locator('#inventory .bag .item')).toHaveCount(listBag(game).length);
    return person;
}

test('things are sold, bought and bought back at a stall', async ({ page, game }, testInfo) => {
    await page.goto('/');
    fillBag(game, [
        { kind: 'softBoots', level: 1 },
        { kind: 'harbourCutlass', level: 11 },
        // What someone started with.
        { kind: 'pointedHat' },
    ]);
    const make = (kind: string) => ({ id: game.world.nextId++, kind, level: 1 });
    const partsDealer = [
        { item: make('fencingFoil'), x: 0, y: 0, price: 25 },
        { item: make('lightningStaff'), x: 2, y: 0, price: 500 },
    ].map((one) => ({ ...one, turns: 0 as const, from: 'shop' as const }));
    change(game, { scrap: 18, shelves: { ...getAccount(game).shelves, partsDealer } });
    const dealer = await openShop(page, game, 'partsDealer');
    const shop = page.locator('#inventory .shop');
    const scrap = page.locator('#inventory .purse .amount');
    const tags = shop.locator('.item .price');
    const tabs = shop.locator('.tab');
    const message = page.locator('#message');
    const tooltip = page.locator('#item-tooltip');
    await expect(scrap).toHaveText('18');
    await expect(tags).toHaveText(['25', '500']);
    await expect(shop.locator('[data-dear]')).toHaveCount(2);
    await expect(tabs).toHaveCount(0);
    await expect(page.locator('#character')).toBeHidden();
    const size = await shop.boundingBox();

    // What is too expensive says so, and stays.
    await page.mouse.click(...(await findCell(page, 'shelf', 0, 0)), { button: 'right' });
    await expect(message).toHaveText('Not enough scrap for it');
    await expect(tooltip.locator('.price')).toHaveText('25 scrap');
    await expect(tooltip.locator('.price')).toHaveAttribute('data-deal', 'false');
    await expect(tags).toHaveCount(2);

    // Sold with Ctrl and a click, for what the tooltip says, which is there at once.
    await page.mouse.move(...(await findCell(page, 'bag', 0, 0)));
    await expect(tooltip.locator('.price')).toHaveText('Sells for 10 scrap');
    await page.screenshot({ path: testInfo.outputPath('selling.png') });
    await clickWithControl(page, await findCell(page, 'bag', 0, 0));
    await expect(scrap).toHaveText('28');
    // It is on a page of its own, whose tab says so.
    await expect(tags).toHaveText(['25', '500']);
    await expect(tabs).toHaveText(['Goods', 'Sold1']);
    await expect(tabs.first()).toHaveAttribute('aria-selected', 'true');
    await expect(tabs.last()).toHaveAttribute('data-new', '');
    await page.screenshot({ path: testInfo.outputPath('sold.png') });
    await expect.poll(() => getAccount(game).scrap).toBe(28);
    expect(listBag(game)).toEqual(['harbourCutlass', 'pointedHat']);

    await page.mouse.click(...(await findCell(page, 'shelf', 0, 0)), { button: 'right' });
    await expect(scrap).toHaveText('3');
    await expect.poll(() => listBag(game)).toEqual(['fencingFoil', 'harbourCutlass', 'pointedHat']);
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
    await expect(tags).toHaveText(['500']);
    await tabs.getByText('Sold').click();
    await expect(tags).toHaveText(['10', '20']);
    await expect(tabs.last()).not.toHaveAttribute('data-new', '');
    await expect.poll(() => getAccount(game).scrap).toBe(23);
    expect(listBag(game)).toEqual(['fencingFoil', 'pointedHat']);

    // Bought back for as much.
    const boots = getAccount(game).shelves.partsDealer?.find(({ price }) => price === 10);
    if (!boots) throw new Error('No boots');
    await page.mouse.move(...(await findCell(page, 'shelf', boots.x, boots.y)));
    await expect(tooltip.locator('.price')).toHaveText('Buy back for 10 scrap');
    await page.screenshot({ path: testInfo.outputPath('buyingBack.png') });
    await page.mouse.down({ button: 'right' });
    await page.mouse.up({ button: 'right' });
    await expect(scrap).toHaveText('13');
    await expect.poll(() => listBag(game)).toEqual(['fencingFoil', 'pointedHat', 'softBoots']);
    expect(getAccount(game).scrap).toBe(13);
    // What one starts with can be got rid of, for nothing.
    await page.mouse.move(...(await findCell(page, 'bag', 6, 0)));
    await expect(tooltip.locator('.price')).toHaveText('Sells for 0 scrap');
    await clickWithControl(page, await findCell(page, 'bag', 6, 0));
    await expect.poll(() => listBag(game)).toEqual(['fencingFoil', 'softBoots']);
    expect(getAccount(game).scrap).toBe(13);
    expect(await shop.boundingBox()).toEqual(size);
    expect(game.world.drops).toEqual([]);
    // Each was heard once, and what was too expensive wasn't.
    const { buy, sell } = await page.evaluate(() => window.game?.sound.counts ?? {});
    expect({ buy, sell }).toEqual({ buy: 2, sell: 3 });

    // Out of reach it closes, and the bag stays open.
    getPlayer(game).position = { x: dealer.position.x, y: dealer.position.y + 14 };
    await expect(shop).toBeHidden();
    await expect(page.locator('#inventory .bag')).toBeVisible();
});

test('things are carried off the shelf, and paid for once they are put down', async ({
    page,
    game,
}, testInfo) => {
    await page.goto('/');
    fillBag(game, [{ kind: 'softBoots', level: 1 }]);
    getPlayer(game).inventory = { bag: getPlayer(game).inventory?.bag ?? [], worn: {} };
    const make = (kind: string, x: number, price: number) => ({
        ...{ item: { id: game.world.nextId++, kind, level: 1 }, x, y: 0, price },
        ...{ turns: 0 as const, from: 'shop' as const },
    });
    const gardener = [
        make('workGloves', 0, 25),
        make('softBoots', 3, 30),
        make('softBoots', 6, 500),
    ];
    change(game, { scrap: 60, shelves: { ...getAccount(game).shelves, gardener } });
    await openShop(page, game, 'gardener');
    const shop = page.locator('#inventory .shop');
    const scrap = page.locator('#inventory .purse .amount');
    const held = page.locator('#held-item');
    const lift = async (x: number) => {
        await expect(shop.locator('.item').first()).toBeVisible();
        await page.mouse.click(...(await findCell(page, 'shelf', x, 0)));
        await expect(held).toBeVisible();
        await expect(shop.locator('[data-lifted]')).toHaveCount(1);
    };

    // Let go of beside the panels or back on the shelf, it stays the shop's.
    await lift(0);
    await page.mouse.click(5, 5);
    await expect(held).toBeHidden();
    await lift(0);
    await page.mouse.click(...(await findCell(page, 'shelf', 5, 6)));
    await expect(held).toBeHidden();
    await expect(shop.locator('[data-lifted]')).toHaveCount(0);
    expect(game.world.drops).toEqual([]);
    expect(getAccount(game).scrap).toBe(60);

    // Into the bag, right where it is put.
    await lift(0);
    const [x, y] = await findCell(page, 'bag', 7, 3);
    await page.mouse.move(x, y);
    await expect(shop.locator('.hint')).toHaveText('25 scrap');
    await expect(page.locator('#inventory .bag .preview[data-state=free]').first()).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath('carrying.png') });
    await page.mouse.click(x, y);
    await expect(scrap).toHaveText('35');
    await expect(held).toBeHidden();
    await expect.poll(() => listBag(game)).toEqual(['softBoots', 'workGloves']);
    expect(getPlayer(game).inventory?.bag.at(-1)?.y).toBeGreaterThan(1);

    // Bought by accident, it goes back for what it cost.
    await page.mouse.click(x, y);
    await expect(held).toBeVisible();
    await page.mouse.move(...(await findCell(page, 'shelf', 5, 6)));
    await expect(shop.locator('.hint')).toHaveText('Give back for 25 scrap');
    await page.mouse.click(...(await findCell(page, 'shelf', 5, 6)));
    await expect(scrap).toHaveText('60');
    await expect.poll(() => getAccount(game).scrap).toBe(60);
    await shop.locator('.tab').getByText('Sold').click();
    await page.mouse.click(...(await findCell(page, 'shelf', 0, 0)), { button: 'right' });
    await expect(scrap).toHaveText('35');
    // That was all there was on that page, so the goods are back.
    await expect(shop.locator('.tab')).toHaveCount(0);
    await expect(shop.locator('.item')).toHaveCount(2);
    await expect.poll(() => listBag(game)).toEqual(['softBoots', 'workGloves']);

    // Too expensive, it stays in hand and says so.
    await lift(6);
    await page.mouse.move(x, y);
    await expect(shop.locator('.hint')).toHaveText('500 scrap');
    await page.screenshot({ path: testInfo.outputPath('tooExpensive.png') });
    await page.mouse.click(...(await findCell(page, 'bag', 9, 4)));
    await expect(page.locator('#message')).toHaveText('Not enough scrap for it');
    await expect(held).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#inventory')).toBeHidden();
    expect(getAccount(game).scrap).toBe(35);
    expect(game.world.drops).toEqual([]);

    // Straight on.
    await openShop(page, game, 'gardener');
    await lift(3);
    const { slots = [] } = content.actors.player?.body ?? {};
    const feet = slots.find(({ takes }) => takes === 'feet')?.name ?? '';
    await page.locator(`#inventory .slot[data-slot="${feet}"]`).click();
    await expect(scrap).toHaveText('5');
    await expect.poll(() => getPlayer(game).inventory?.worn[feet]?.kind).toBe('softBoots');
    expect(getAccount(game).scrap).toBe(5);
    expect(getAccount(game).shelves.gardener).toHaveLength(1);
});

test('a right click still wears things while a shop is open, and one can go on to talk to others', async ({
    page,
    game,
}, testInfo) => {
    await page.goto('/');
    fillBag(game, [{ kind: 'softBoots', level: 1 }]);
    const player = getPlayer(game);
    if (player.inventory) player.inventory = { ...player.inventory, worn: {} };
    await openShop(page, game, 'bartender');
    const { scrap } = getAccount(game);
    await page.mouse.click(...(await findCell(page, 'bag', 0, 0)), { button: 'right' });
    await expect.poll(() => listBag(game)).toEqual([]);
    const listWorn = () => Object.values(getPlayer(game).inventory?.worn ?? {});
    expect(listWorn().map(({ kind }) => kind)).toEqual(['softBoots']);
    // What is worn isn't sold by mistake.
    const box = await page.locator('#inventory .slot[data-slot="feet"]').boundingBox();
    if (!box) throw new Error('Nothing worn');
    await clickWithControl(page, [box.x + box.width / 2, box.y + box.height / 2]);
    await page.waitForTimeout(300);
    expect(listWorn()).toHaveLength(1);
    expect(getAccount(game).scrap).toBe(scrap);

    // With the bag still open, on to the gambler.
    const person = game.world.plainEntities.find(({ kind }) => kind === 'gambler');
    if (!person) throw new Error('No gambler');
    player.position = { x: person.position.x + 3, y: person.position.y + 1.5 };
    await expect(page.locator('#inventory .shop')).toBeHidden();
    await expect(page.locator('#inventory .bag')).toBeVisible();
    const name = page.locator('.overhead');
    await expect
        .poll(async () => {
            for (let x = 340; x <= 640; x += 20)
                for (let y = 200; y <= 340; y += 25) {
                    await page.mouse.move(x, y);
                    await page.waitForTimeout(30);
                    if ((await name.count()) > 0) return true;
                }
            return false;
        })
        .toBe(true);
    await expect(name).toHaveText('The gambler');
    await page.mouse.down();
    await page.mouse.up();
    const offer = page.locator('#choice').getByText('Feeling lucky?');
    await expect(offer).toBeVisible();
    await expect(page.locator('#character')).toBeHidden();
    await page.waitForTimeout(500);
    await page.screenshot({ path: testInfo.outputPath('talking.png') });
    await offer.click();
    await expect(page.locator('#inventory .shelf .item[data-bet]').first()).toBeVisible();
});

test('a shopkeeper puts on what they were sold, until it is bought back', async ({
    page,
    game,
}, testInfo) => {
    await page.goto('/');
    // They love only the skirt, and wear both.
    fillBag(game, [
        { kind: 'pointedHat', level: 1 },
        { kind: 'galaSkirt', level: 1 },
    ]);
    const says = page.locator('.overhead .says');
    const goodbye = page.locator('#choice').getByText('Goodbye');
    await openShop(page, game, 'gardener');
    // What they would love to wear says so, and nothing else does.
    const skirt = page.locator('#inventory .bag .item[data-item="galaSkirt"]');
    await expect(page.locator('#inventory .bag .loved-mark')).toHaveCount(1);
    await expect(skirt.locator('.loved-mark')).toBeVisible();
    // Below the mark of what the collection lacks, rather than over it.
    const [first, second] = await skirt
        .locator('.marks > *')
        .evaluateAll((marks) =>
            marks.map((mark) => mark.getBoundingClientRect().toJSON() as DOMRect),
        );
    expect(second?.top).toBeGreaterThanOrEqual(first?.bottom ?? Infinity);
    const wish = page.locator('.item-tooltip .wish');
    await page.mouse.move(...(await findCell(page, 'bag', 3, 0)));
    await expect(wish).toHaveText('They’d love to wear this');
    await page.screenshot({ path: testInfo.outputPath('loved.png') });
    await page.mouse.move(...(await findCell(page, 'bag', 0, 0)));
    await expect(page.locator('#item-tooltip')).toContainText('Pointed Hat');
    await expect(wish).toHaveCount(0);
    for (const x of [0, 3]) await clickWithControl(page, await findCell(page, 'bag', x, 0));
    await expect.poll(() => listBag(game)).toEqual([]);
    await page.keyboard.press('Escape');
    await page.keyboard.press(INTERACT.code);
    await expect(says).toHaveText(content.entities.gardener.interact.showsOff ?? '');
    await page.waitForTimeout(500);
    await page.screenshot({ path: testInfo.outputPath('dressedUp.png') });
    await goodbye.click();

    const scrap = getAccount(game).shelves.gardener?.map(({ price }) => price) ?? [];
    change(game, { scrap: scrap.reduce((sum, price) => sum + price) });
    await openShop(page, game, 'gardener');
    const shelf = getAccount(game).shelves.gardener ?? [];
    await page.locator('#inventory .shop .tab').getByText('Sold').click();
    const sold = shelf.filter(({ from }) => from === 'player');
    await expect(page.locator('#inventory .shelf .item')).toHaveCount(sold.length);
    for (const { x, y } of sold)
        await page.mouse.click(...(await findCell(page, 'shelf', x, y)), { button: 'right' });
    await expect.poll(() => listBag(game)).toEqual(['galaSkirt', 'pointedHat']);
    await page.keyboard.press('Escape');
    await page.keyboard.press(INTERACT.code);
    await expect(says).toHaveText(content.entities.gardener.interact.greeting);
});

test('nothing is bought or thrown away by a click that was meant for something else', async ({
    page,
    game,
}) => {
    await page.goto('/?renderer=flat');
    fillBag(game, [{ kind: 'softBoots', level: 1 }]);
    const stock = (kind: string) => [
        {
            ...{ item: { id: game.world.nextId++, kind, level: 1 }, x: 0, y: 0, turns: 0 as const },
            ...{ price: 10, from: 'shop' as const },
        },
    ];
    const restock = (kind: string) =>
        change(game, {
            scrap: 100,
            shelves: { ...getAccount(game).shelves, partsDealer: stock(kind) },
        });
    restock('fencingFoil');
    await openShop(page, game, 'partsDealer');
    await page.mouse.move(...(await findCell(page, 'shelf', 0, 0)));
    // The shelf changes under the pointer, as when a friend kills a boss, and a click comes right after.
    await page.evaluate(() => {
        const shelf = document.querySelector('#inventory .shelf');
        const press = () =>
            document
                .querySelector('#inventory .shelf .item')
                ?.dispatchEvent(new PointerEvent('pointerdown', { button: 2, bubbles: true }));
        const observer = new MutationObserver(() => {
            if (!shelf?.querySelector('[data-item="harbourCutlass"]')) return;
            observer.disconnect();
            // Once it is all drawn.
            setTimeout(press, 50);
        });
        if (shelf) observer.observe(shelf, { childList: true, subtree: true });
    });
    restock('harbourCutlass');
    await expect(page.locator('#inventory .shelf [data-item="harbourCutlass"]')).toBeVisible();
    await page.waitForTimeout(600);
    expect(getAccount(game).scrap).toBe(100);
    await page.mouse.click(...(await findCell(page, 'shelf', 0, 0)), { button: 'right' });
    await expect.poll(() => getAccount(game).scrap).toBe(90);

    // Walking away closes the shop under what was about to be sold.
    await page.mouse.click(...(await findCell(page, 'bag', 0, 0)));
    await expect(page.locator('#held-item')).toBeVisible();
    await page.mouse.move(...(await findCell(page, 'shelf', 5, 5)));
    await page.evaluate(() => {
        const shop = document.querySelector<HTMLElement>('#inventory .shop');
        const observer = new MutationObserver(() => {
            if (!shop?.hidden) return;
            observer.disconnect();
            document
                .querySelector('#item-catcher')
                ?.dispatchEvent(new PointerEvent('pointerdown', { button: 0, bubbles: true }));
        });
        if (shop) observer.observe(shop, { attributes: true });
    });
    const { x, y } = getPlayer(game).position;
    getPlayer(game).position = { x, y: y + 12 };
    await expect(page.locator('#inventory .shop')).toBeHidden();
    await page.waitForTimeout(600);
    expect(game.world.drops).toEqual([]);
    await expect(page.locator('#held-item')).toBeVisible();
});

test('what is sold fills page after page, in a panel that keeps its size', async ({
    page,
    game,
}, testInfo) => {
    await page.goto('/?renderer=flat');
    fillBag(game, [{ kind: 'softBoots', level: 1 }]);
    await openShop(page, game, 'bartender');
    const shop = page.locator('#inventory .shop');
    const tabs = shop.locator('.tab');
    await expect(tabs).toHaveCount(0);
    const [size, grid] = [await shop.boundingBox(), await shop.locator('.grid').boundingBox()];

    // Two cells wide and high, so 36 to a page.
    const sell = (count: number) => {
        const bartender = Array.from({ length: count }, (_, index) => ({
            ...{ item: { id: 5000 + index, kind: 'softBoots', level: 1 }, turns: 0 as const },
            ...{ x: (index % 6) * 2, y: (Math.floor(index / 6) % 6) * 2 },
            ...{ price: 10, from: 'player' as const },
        }));
        change(game, { shelves: { ...getAccount(game).shelves, bartender } });
    };
    sell(36);
    await expect(shop.locator('.item')).toHaveCount(36);
    await expect(tabs).toHaveCount(0);
    await clickWithControl(page, await findCell(page, 'bag', 0, 0));
    await expect(tabs).toHaveText(['Sold36', '21']);
    await expect(tabs.last()).toHaveAttribute('data-new', '');
    await expect(shop.locator('.item')).toHaveCount(36);
    await expect.poll(() => listBag(game)).toEqual([]);

    // A tab only shows its page, also for what is held.
    fillBag(game, [{ kind: 'pointedHat', level: 1 }]);
    await expect(page.locator('#inventory .bag .item')).toHaveCount(1);
    await page.mouse.click(...(await findCell(page, 'bag', 0, 0)));
    await expect(page.locator('#held-item')).toBeVisible();
    await tabs.last().click();
    await expect(shop.locator('.item')).toHaveCount(1);
    await expect(page.locator('#held-item')).toBeVisible();
    await page.mouse.click(...(await findCell(page, 'shelf', 6, 6)));
    await expect(tabs).toHaveText(['Sold36', '22']);
    await expect.poll(() => getAccount(game).shelves.bartender?.length).toBe(38);

    // However many there are, they fit.
    for (const [count, pages] of [
        [36 * 4, 4],
        [36 * 14, 14],
    ] as const) {
        sell(count);
        await expect(tabs).toHaveCount(pages);
        await page.screenshot({ path: testInfo.outputPath(`pages${pages}.png`) });
        const last = await tabs.last().boundingBox();
        expect((last?.x ?? 0) + (last?.width ?? 0)).toBeLessThanOrEqual(
            (grid?.x ?? 0) + (grid?.width ?? 0) + 1,
        );
        expect(await shop.boundingBox()).toEqual(size);
        expect(await shop.locator('.grid').boundingBox()).toEqual(grid);
    }
});

test('large prices fit on narrow things', async ({ page, game }, testInfo) => {
    await page.goto('/?renderer=flat');
    const partsDealer = [999, 1791, 9999, 12_345].map((price, index) => ({
        ...{ item: { id: game.world.nextId++, kind: 'fencingFoil', level: 1 }, x: index, y: 0 },
        ...{ price, turns: 0 as const, from: 'shop' as const },
    }));
    change(game, { scrap: 1234567, shelves: { ...getAccount(game).shelves, partsDealer } });
    await openShop(page, game, 'partsDealer');
    for (const [width, height] of [
        [1024, 640],
        [1280, 720],
        [1920, 1080],
    ] as const) {
        await page.setViewportSize({ width, height });
        await page.waitForTimeout(100);
        const over = await page.locator('#inventory .shelf .price').evaluateAll((tags) =>
            tags.map((tag) => {
                const item = tag.parentElement?.getBoundingClientRect();
                return item ? item.left - tag.getBoundingClientRect().left : 0;
            }),
        );
        for (const by of over) expect(by, `at ${width}`).toBeLessThanOrEqual(1);
        await page.screenshot({ path: testInfo.outputPath(`large${width}.png`) });
    }
});

test('a bet at the gambler turns into something in the bag', async ({ page, game }, testInfo) => {
    await page.goto('/');
    fillBag(game, []);
    change(game, { scrap: 1000 });
    // A price that can be told from the others.
    const bets = (getAccount(game).shelves.gambler ?? []).map((bet) => ({ ...bet, price: 400 }));
    change(game, { shelves: { ...getAccount(game).shelves, gambler: bets } });
    await openShop(page, game, 'gambler', 'Feeling lucky?');
    const shelf = page.locator('#inventory .shelf');
    const scrap = page.locator('#inventory .purse .amount');
    await expect(shelf.locator('.item[data-bet]')).toHaveCount(bets.length);
    const [first, second] = bets;
    if (!first || !second) throw new Error('No bets');
    await page.mouse.move(...(await findCell(page, 'shelf', first.x, first.y)));
    await expect(page.locator('#item-tooltip .name')).toHaveText('Random Hat');
    await expect(page.locator('#item-tooltip .fit')).toHaveText('Head');
    await expect(page.locator('#item-tooltip .hint')).toHaveText('At least magic. No refunds.');
    await page.waitForTimeout(400);
    await page.screenshot({ path: testInfo.outputPath('bets.png') });

    await page.mouse.down({ button: 'right' });
    await page.mouse.up({ button: 'right' });
    await expect(scrap).toHaveText('600');
    await expect(page.locator('#inventory .bag .flash')).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath('flash.png') });
    await expect(page.locator('#inventory .bag .item')).toHaveCount(1);
    await expect(page.locator('#inventory .bag .flash')).toHaveCount(0);

    // Carried over by hand, and out of hand once it is paid.
    await page.mouse.click(...(await findCell(page, 'shelf', second.x, second.y)));
    await expect(page.locator('#held-item[data-bet]')).toBeVisible();
    await page.mouse.click(...(await findCell(page, 'bag', 8, 2)));
    await expect(page.locator('#held-item')).toBeHidden();
    await expect.poll(() => listBag(game).length).toBe(2);
    await expect(scrap).toHaveText('200');

    // The next one is too much, and all bets are still there.
    await page.mouse.click(...(await findCell(page, 'shelf', first.x, first.y)), {
        button: 'right',
    });
    await expect(page.locator('#message')).toHaveText('Not enough scrap for it');
    await expect(shelf.locator('.item[data-bet]')).toHaveCount(bets.length);
    expect(getAccount(game).scrap).toBe(200);
});

for (const keeper of ['partsDealer', 'gardener', 'curioDealer', 'bartender'])
    test(`the shop of the ${keeper} shows what it has`, async ({ page, game }, testInfo) => {
        await page.goto('/');
        fillBag(game, [
            { kind: 'softBoots', level: 1 },
            { kind: 'harbourCutlass', level: 3 },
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

test('a second bet by hand sells nothing that the first one swapped into the hand', async ({
    page,
    game,
}) => {
    await page.goto('/?renderer=flat');
    await expect.poll(() => game.world.actors.some(({ kind }) => kind === 'player')).toBe(true);
    const getPlayer = () => {
        const player = game.world.actors.find(({ kind }) => kind === 'player');
        if (!player) throw new Error('No player');
        return player;
    };
    const { account = -1 } = getPlayer();
    const getAccount = () => {
        const has = game.world.accounts?.[account];
        if (!has) throw new Error('No account');
        return has;
    };
    const boots = { id: game.world.nextId++, kind: 'softBoots', level: 1 };
    getPlayer().inventory = { worn: {}, bag: [{ item: boots, x: 0, y: 0, turns: 0 }] };
    game.world.accounts = { ...game.world.accounts, [account]: { ...getAccount(), scrap: 5000 } };
    const person = game.world.plainEntities.find(({ kind }) => kind === 'gambler');
    if (!person) throw new Error('No gambler');
    getPlayer().position = { x: person.position.x, y: person.position.y + 2.5 };
    await expect(page.locator('#prompt')).toContainText('Talk');
    await page.keyboard.press(INTERACT.code);
    await page.locator('#choice').getByText('Feeling lucky?').click();
    await expect(page.locator('#inventory .shelf .item').first()).toBeVisible();
    const cell = async (storage: 'bag' | 'shelf', x: number, y: number) => {
        const box = await page.locator(`#inventory .${storage}`).boundingBox();
        if (!box) throw new Error(`No ${storage}`);
        const size = box.width / STORAGES[storage].width;
        return [box.x + (x + 0.5) * size, box.y + (y + 0.5) * size] as const;
    };
    const [first, second] = getAccount().shelves.gambler ?? [];
    if (!first || !second) throw new Error('No bets');
    const [lift, put, next] = [
        await cell('shelf', first.x, first.y),
        await cell('bag', 0, 0),
        await cell('shelf', second.x, second.y),
    ];
    await page.mouse.click(...lift);
    await expect(page.locator('#held-item[data-bet]')).toBeVisible();
    await page.mouse.click(...put);
    // The hand is empty now, as far as anyone can see, and goes for the next bet.
    await expect(page.locator('#held-item')).toBeHidden();
    await page.mouse.move(...next);
    // As soon as the boots are in hand.
    await expect.poll(() => getPlayer().inventory?.held?.id).toBe(boots.id);
    await page.waitForTimeout(150);
    await page.mouse.click(...next);
    await page.waitForTimeout(600);
    const sold = Object.values(getAccount().shelves)
        .flat()
        .map(({ item }) => item.id);
    expect(sold).not.toContain(boots.id);
});

test('F is done with a shop before it picks up anything, and a click with Cmd or Ctrl trades', async ({
    page,
    game,
}, testInfo) => {
    await page.goto('/?renderer=flat');
    fillBag(game, [{ kind: 'softBoots', level: 1 }]);
    const item = { id: 990, kind: 'pointedHat', level: 1 };
    const cheap = { item, x: 0, y: 0, price: 5, turns: 0 as const, from: 'shop' as const };
    change(game, { shelves: { ...getAccount(game).shelves, gardener: [cheap] } });
    const inventory = page.locator('#inventory');
    const shop = inventory.locator('.shop');
    await openShop(page, game, 'gardener');

    await page.keyboard.down('Meta');
    await page.mouse.click(...(await findCell(page, 'bag', 0, 0)));
    await page.keyboard.up('Meta');
    await expect.poll(() => listBag(game)).toEqual([]);
    await clickWithControl(page, await findCell(page, 'shelf', 0, 0));
    await expect.poll(() => listBag(game)).toEqual(['pointedHat']);

    // Messages show over the panel.
    await page.keyboard.press('F8');
    await expect(page.locator('#report input')).toBeFocused();
    await page.keyboard.type('over the panel');
    await page.keyboard.press('Enter');
    const message = page.locator('#message');
    await expect(message).toContainText('Report saved');
    await page.screenshot({ path: testInfo.outputPath('message.png') });
    const layerOf = (id: string) =>
        page.locator(id).evaluate((element) => Number(getComputedStyle(element).zIndex));
    expect(await layerOf('#message')).toBeGreaterThan(await layerOf('#inventory'));

    // Something at their feet stays there while F closes the shop, along with the bag that came with it.
    const drop = { id: 991, item: { id: 991, kind: 'ropeBelt', level: 1 } };
    const position = { ...getPlayer(game).position };
    game.world.drops = [{ ...drop, position, from: position, droppedAt: 0 }];
    await expect(page.locator('#prompt')).toBeHidden();
    await page.waitForTimeout(400);
    await page.keyboard.press(INTERACT.code);
    await expect(shop).toBeHidden();
    await expect(inventory).toBeHidden();
    await page.waitForTimeout(300);
    expect(listBag(game)).toEqual(['pointedHat']);
    await expect(page.locator('#prompt')).toContainText('Pick up');
    await page.keyboard.press(INTERACT.code);
    await expect.poll(() => getPlayer(game).inventory?.worn['waist']?.kind).toBe('ropeBelt');
});
