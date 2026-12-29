import type { Locator, Page } from '@playwright/test';
import { content } from '../../src/content/gameContent.ts';
import { giveBuff } from '../../src/sim/buffs.ts';
import { getItemDef } from '../../src/sim/items.ts';
import type { Actor } from '../../src/sim/world.ts';
import { spawnActor } from '../../src/sim/world.ts';
import { BAG } from '../../src/sim/inventory.ts';
import { expect, runCommand, listCarried, test } from './fixtures.ts';

test.use({ spawns: false });

const isBusy = (page: Page) =>
    page.evaluate(() => {
        const { world, playerId } = window.game ?? {};
        return world?.actors.find(({ id }) => id === playerId)?.action !== null;
    });

test('the item tooltip follows the pointer and lets it through, until it is pinned', async ({
    page,
    game,
}, testInfo) => {
    await page.goto('/?renderer=flat');
    const own = () => game.world.actors.find(({ kind }) => kind === 'player');
    await expect.poll(() => own()?.inventory).toBeDefined();
    const [first, second] = [game.world.nextId++, game.world.nextId++];
    const pouch = (id: number, x: number, y: number) => ({
        item: { id, kind: 'kindlingPouch' },
        x,
        y,
        turns: 0,
    });
    Object.assign(own() ?? {}, {
        inventory: { bag: [pouch(first, 0, 0), pouch(second, 1, 1)], worn: {} },
    });
    await page.keyboard.press('KeyI');
    await expect(page.locator('#inventory .item')).toHaveCount(2);
    const bag = await page.locator('#inventory .bag').boundingBox();
    if (!bag) throw new Error('No bag');
    const cell = bag.width / BAG.width;
    // Whole pixels, as Firefox tells of no others.
    const at = (x: number, y: number) => [
        Math.round(bag.x + (x + 0.5) * cell),
        Math.round(bag.y + (y + 0.5) * cell),
    ];
    const tooltip = page.locator('#item-tooltip');

    // It follows the pointer over the item, and the pointer goes through it to the next one.
    const [firstX, firstY] = at(0, 0) as [number, number];
    await page.mouse.move(firstX - 8, firstY - 8);
    await expect(tooltip).toBeVisible();
    const before = await tooltip.boundingBox();
    await page.mouse.move(firstX, firstY);
    await expect.poll(async () => (await tooltip.boundingBox())?.x).toBe((before?.x ?? 0) + 8);
    await expect(tooltip).not.toHaveAttribute('data-pinned');
    await expect(tooltip).toHaveCSS('pointer-events', 'none');
    const [secondX, secondY] = at(1, 1) as [number, number];
    await page.mouse.move(secondX, secondY, { steps: 3 });
    await page.mouse.down();
    await page.mouse.up();
    await expect.poll(() => own()?.inventory?.held?.id).toBe(second);
    await page.mouse.click(secondX, secondY);
    await expect.poll(() => own()?.inventory?.held).toBeUndefined();

    // Resting on something never pins it. The middle button does: it stays where it is, brightens, and
    // takes the pointer, so its keywords can be clicked.
    await page.mouse.move(firstX, firstY, { steps: 3 });
    await page.waitForTimeout(900);
    await expect(tooltip).not.toHaveAttribute('data-pinned');
    await page.mouse.click(firstX, firstY, { button: 'middle' });
    await expect(tooltip).toHaveAttribute('data-pinned');
    await expect(tooltip).toHaveCSS('pointer-events', 'auto');
    await page.screenshot({ path: testInfo.outputPath('pinned.png') });
    const pinned = await tooltip.boundingBox();
    if (!pinned) throw new Error('No tooltip');
    await page.mouse.move(pinned.x + pinned.width / 2, pinned.y + pinned.height / 2, {
        steps: 10,
    });
    expect(await tooltip.boundingBox()).toEqual(pinned);
    await tooltip.locator('.keyword').first().click();
    await expect(page.locator('#keyword-stack .explanation')).toHaveCount(1);
    await page.screenshot({ path: testInfo.outputPath('explained.png') });
    // A click elsewhere closes the explanation, and then another item unpins it.
    await page.mouse.click(5, 5);
    await expect(page.locator('#keyword-stack .explanation')).toHaveCount(0);
    await page.mouse.move(secondX, secondY, { steps: 3 });
    await expect(tooltip).not.toHaveAttribute('data-pinned');
    // Left of the pointer again.
    await expect
        .poll(async () => {
            const box = await tooltip.boundingBox();
            return box ? secondX - box.x - box.width : Infinity;
        })
        .toBeCloseTo(12, 0);
});

test('base stats explain themselves under the pointer, and edit mode finds their names', async ({
    page,
    game,
}, testInfo) => {
    await page.goto('/?renderer=flat');
    const own = () => game.world.actors.find(({ kind }) => kind === 'player');
    await expect.poll(() => own()?.inventory).toBeDefined();
    const item = { id: game.world.nextId++, kind: 'capacitorVest' };
    Object.assign(own() ?? {}, {
        inventory: { bag: [{ item, x: 0, y: 0, turns: 0 }], worn: {} },
    });
    await page.keyboard.press('KeyI');
    const tooltip = page.locator('#item-tooltip');
    const explanation = page.locator('#keyword-stack .explanation');
    // Its picture lets the pointer through to the cells under it.
    const itemElement = page.locator('#inventory .item');
    const pinItem = async () => {
        await itemElement.hover({ force: true });
        await expect(tooltip).toBeVisible();
        await itemElement.click({ button: 'middle', force: true });
    };
    await pinItem();
    await expect(tooltip).toHaveAttribute('data-pinned');
    await expect(tooltip.locator('.stat.main .label')).toHaveText('Armor');

    // By its exact name, and gone with the pointer. A click keeps it.
    const resistance = tooltip.locator('.stat[data-keyword="Static Resistance"]');
    await resistance.hover();
    await expect(explanation).toHaveAttribute('data-explains', 'Static Resistance');
    await expect(explanation).toHaveAttribute('data-peeking');
    await tooltip.locator('.name').hover();
    await expect(explanation).toHaveCount(0);
    await resistance.click();
    await expect(explanation).toHaveAttribute('data-explains', 'Static Resistance');
    await expect(explanation).not.toHaveAttribute('data-peeking');
    // As slowly as people do: only then has the browser noticed that the pointer is on the screen behind the explanation, and tells
    // of the label again once that is gone. It stays closed under the pointer that rests there, until that comes back.
    await page.waitForTimeout(200);
    await page.keyboard.press('Escape');
    await expect(explanation).toHaveCount(0);
    await page.waitForTimeout(500);
    await expect(explanation).toHaveCount(0);
    await tooltip.locator('.name').hover();
    await resistance.hover();
    await expect(explanation).toHaveAttribute('data-explains', 'Static Resistance');
    await tooltip.locator('.name').hover();
    await expect(explanation).toHaveCount(0);

    // The sheet's bar says that what bare hands deal is weak.
    await page.locator('#character .alignment-bar .part').hover();
    await expect(explanation.locator('.detail')).toHaveText('Weak Alignment 100%');

    await runCommand(page, 'edit');
    await pinItem();
    await expect(tooltip).toHaveAttribute('data-pinned');
    // By where it is, as edit mode takes the click before the label would.
    const label = resistance.locator('.label');
    const box = await label.boundingBox();
    if (!box) throw new Error('No label');
    const [labelX, labelY] = [box.x + box.width / 2, box.y + box.height / 2];
    await page.mouse.move(labelX, labelY, { steps: 4 });
    await page.mouse.click(labelX, labelY);
    await expect(page.locator('#edit-mode .rewording')).toBeFocused();
    await page.keyboard.press('ControlOrMeta+A');
    await page.keyboard.type('Warmth');
    await page.keyboard.press('Enter');
    // Only the name: the value beside it is a text of its own.
    await expect(label.locator('[data-new-text]')).toHaveText('Warmth');
    await expect(resistance.locator('.amount')).toHaveText(/^\d+%$/);
    await page.screenshot({ path: testInfo.outputPath('edited.png') });
});

test('an item on the ground shows its tooltip in the corner, and a click on its label picks it up', async ({
    page,
    game,
}, testInfo) => {
    await page.goto('/?renderer=flat');
    const own = () => game.world.actors.find(({ kind }) => kind === 'player');
    await expect.poll(() => own()?.inventory).toBeDefined();
    const { x, y } = own()?.position ?? { x: 0, y: 0 };
    const drop = (kind: string, position: { x: number; y: number }, owner?: number) => {
        const id = game.world.nextId++;
        return {
            id,
            item: { id, kind },
            position,
            from: position,
            droppedAt: game.world.tick,
            ...(owner !== undefined && { owner, freeAt: game.world.tick + 60 * 60 }),
        };
    };
    // One for somebody else, who isn't here, and one for us, both within reach.
    game.world.drops = [
        drop('softBoots', { x: x + 2, y }, 999),
        drop('kindlingPouch', { x: x - 1.5, y: y + 1.5 }),
    ];
    const tooltip = page.locator('#ground-tooltip');
    const name = (kind: string) => getItemDef(content, kind).name;

    // Somebody else's still says what it is.
    const reserved = page.locator('.drop-label', { hasText: name('softBoots') });
    await reserved.hover();
    await expect(tooltip).toBeVisible();
    await expect(tooltip.locator('.name')).toHaveText(name('softBoots'));

    const label = page.locator('.drop-label', { hasText: name('kindlingPouch') });
    await label.hover();
    await expect(tooltip.locator('.name')).toHaveText(name('kindlingPouch'));
    await expect(tooltip).toHaveCSS('pointer-events', 'none');
    const [shown, view] = [await tooltip.boundingBox(), page.viewportSize()];
    if (!shown || !view) throw new Error('No tooltip');
    expect(shown.x + shown.width).toBeCloseTo(view.width - 24, 0);
    // Pinned, it takes the pointer.
    await label.click({ button: 'middle' });
    await expect(tooltip).toHaveAttribute('data-pinned');
    await expect(tooltip).toHaveCSS('pointer-events', 'auto');
    await page.screenshot({ path: testInfo.outputPath('ground.png') });
    // The way there is long, here with nothing else on it, and it stays while the pointer comes closer.
    game.world.drops = game.world.drops.filter(({ item }) => item.kind === 'kindlingPouch');
    await expect(reserved).toHaveCount(0);
    await page.mouse.move(shown.x + 20, shown.y + 20, { steps: 12 });
    await expect(tooltip).toHaveAttribute('data-pinned');
    await label.click();
    await expect
        .poll(() => listCarried(own() as Actor).map(({ kind }) => kind))
        .toContain('kindlingPouch');
    await expect(tooltip).toBeHidden();
});

test('buff tiles explain themselves without keeping clicks from the game', async ({
    page,
    game,
}, testInfo) => {
    await page.goto('/?renderer=flat');
    const own = () => game.world.actors.find(({ kind }) => kind === 'player');
    await expect.poll(() => own()).toBeDefined();
    const player = own() as Actor;
    giveBuff(content, player, 'shielded', player.id);
    const lasting = player.buffs.shielded;
    if (lasting) lasting.ticksLeft = 60 * 60;
    const tile = page.locator('.buff[data-buff="shielded"]');
    const tooltip = tile.locator('.tooltip');
    await tile.hover();
    // A click on the tile attacks.
    await page.mouse.down();
    await expect.poll(() => isBusy(page)).toBe(true);
    await page.mouse.up();
    await expect(tooltip).toHaveCSS('opacity', '1');
    await tile.click({ button: 'middle' });
    await expect(tooltip).toHaveAttribute('data-pinned');
    await expect(tooltip).toHaveCSS('pointer-events', 'auto');
    await page.screenshot({ path: testInfo.outputPath('buff.png') });
    // Pinned, clicks on it are for it alone.
    await expect.poll(() => isBusy(page)).toBe(false);
    await tooltip.click({ position: { x: 10, y: 10 } });
    await page.waitForTimeout(200);
    expect(await isBusy(page)).toBe(false);
    // Moving away unpins it.
    await page.mouse.move(600, 300, { steps: 3 });
    await expect(tooltip).not.toHaveAttribute('data-pinned');
});

test('the target frame lets clicks through to monsters, except while locked on by any skill key', async ({
    page,
    game,
}) => {
    await page.goto('/?renderer=flat');
    const own = () => game.world.actors.find(({ kind }) => kind === 'player');
    await expect.poll(() => own()).toBeDefined();
    const player = own() as Actor;
    player.health = 1e6;
    const { x, y } = player.position;
    const brute = spawnActor(game.world, content, 'brute', { x: x + 4, y });
    brute.health = 1e6;
    // Straight above, 32 pixels to a unit, so the pointer is on its body.
    const size = page.viewportSize() ?? { width: 1280, height: 720 };
    const toBrute = async () => {
        const shown = await page.evaluate(() => {
            const { world, playerId } = window.game ?? {};
            return world?.actors.find(({ id }) => id === playerId)?.position;
        });
        const offset = {
            x: brute.position.x - (shown?.x ?? 0),
            y: brute.position.y - (shown?.y ?? 0),
        };
        await page.mouse.move(size.width / 2 + offset.x * 32, size.height / 2 + offset.y * 32 - 10);
    };
    const frame = page.locator('#target');
    const keyword = frame.locator('.keyword').first();
    await toBrute();
    await expect(frame).toBeVisible();
    await expect(frame).not.toHaveAttribute('data-locked');
    await expect(keyword).toHaveCSS('pointer-events', 'none');

    // Q is a key, and locks on all the same.
    await page.keyboard.down('KeyQ');
    await expect(frame).toHaveAttribute('data-locked');
    await expect(keyword).toHaveCSS('pointer-events', 'auto');
    // Its icons explain themselves under the pointer, and stop as soon as it leaves.
    const explanation = page.locator('#keyword-stack .explanation');
    await frame.locator('.guard[data-keyword="Armor"]').hover();
    await expect(explanation).toHaveAttribute('data-explains', 'Armor');
    await expect(explanation.locator('.detail')).toHaveText('Heavily Armored');
    await toBrute();
    await expect(explanation).toHaveCount(0);
    await page.keyboard.up('KeyQ');
    await expect(frame).not.toHaveAttribute('data-locked');
    await expect(keyword).toHaveCSS('pointer-events', 'none');
});

test('static buildup fills a line in the target frame, and its tile names its power with an icon', async ({
    page,
    game,
}) => {
    await page.goto('/?renderer=flat');
    const own = () => game.world.actors.find(({ kind }) => kind === 'player');
    await expect.poll(() => own()).toBeDefined();
    const player = own() as Actor;
    player.health = 1e6;
    const { x, y } = player.position;
    const brute = spawnActor(game.world, content, 'brute', { x: x + 4, y });
    brute.health = 1e6;
    // Half full, and kept from fading.
    for (const actor of [player, brute]) {
        giveBuff(content, actor, 'staticBuildUp', player.id, { stacks: 50 });
        const lasting = actor.buffs.staticBuildUp;
        if (lasting) lasting.ticksLeft = 60 * 60;
    }
    const tile = page.locator('.buff[data-buff="staticBuildUp"]');
    await tile.hover();
    const share = tile.locator('.tooltip .keyword.scaling[data-keyword="Attack Damage"]');
    await expect(share).toHaveText(/^\(\d+%\)$/);
    await expect(share.locator('svg.inline-icon')).toHaveCount(1);

    // Straight above, 32 pixels to a unit, so the pointer is on its body.
    const size = page.viewportSize() ?? { width: 1280, height: 720 };
    const shown = await page.evaluate(() => {
        const { world, playerId } = window.game ?? {};
        return world?.actors.find(({ id }) => id === playerId)?.position;
    });
    const offset = { x: brute.position.x - (shown?.x ?? 0), y: brute.position.y - (shown?.y ?? 0) };
    await page.mouse.move(size.width / 2 + offset.x * 32, size.height / 2 + offset.y * 32 - 10);
    const meter = page.locator('#target .meter');
    await expect(meter).toBeVisible();
    await expect(meter.locator('.fill')).toHaveAttribute('style', /width: 50(\.0)?%/);
});

const putKnives = async (page: Page, game: { world: { nextId: number; actors: Actor[] } }) => {
    const own = () => game.world.actors.find(({ kind }) => kind === 'player');
    await expect.poll(() => own()?.inventory).toBeDefined();
    const [worn, carried] = [game.world.nextId++, game.world.nextId++];
    Object.assign(own() ?? {}, {
        inventory: {
            bag: [{ item: { id: carried, kind: 'fencingFoil' }, x: 0, y: 0, turns: 0 }],
            worn: { mainHand: { id: worn, kind: 'fencingFoil' } },
        },
    });
    await page.keyboard.press('KeyI');
    await expect(page.locator('#inventory .item')).toHaveCount(1);
    return own;
};

test('an item in the bag shows above the pointer, with what is worn instead beside it', async ({
    page,
    game,
}, testInfo) => {
    await page.goto('/?renderer=flat');
    await putKnives(page, game);
    const tooltip = page.locator('#item-tooltip');
    const compared = page.locator('.item-tooltip.compared:visible');
    const item = await page.locator('#inventory .item').boundingBox();
    if (!item) throw new Error('No item');
    const at = { x: item.x + 10, y: item.y + 10 };
    await page.mouse.move(at.x, at.y);
    await expect(tooltip).toContainText('Shift to compare');
    await expect(compared).toHaveCount(0);
    const alone = await tooltip.boundingBox();
    expect((alone?.y ?? 0) + (alone?.height ?? 0)).toBeLessThan(at.y);
    await page.keyboard.down('Shift');
    await expect(compared).toHaveCount(1);
    await expect(compared).toContainText('Worn');
    const [main, other] = [await tooltip.boundingBox(), await compared.boundingBox()];
    // It stays where it is, with what is worn beside its top.
    expect([main?.x, main?.y]).toEqual([alone?.x, alone?.y]);
    expect(other?.y).toBeCloseTo(main?.y ?? 0, 0);
    expect((other?.x ?? 0) + (other?.width ?? 0)).toBeLessThan(main?.x ?? 0);
    await page.screenshot({ path: testInfo.outputPath('compared.png') });
    // What is worn has nothing to compare with, and shows below the pointer.
    const slot = await page.locator('#inventory .slot[data-state="worn"]').first().boundingBox();
    if (!slot) throw new Error('No slot');
    await page.mouse.move(slot.x + 10, slot.y + 10);
    await expect(compared).toHaveCount(0);
    await expect.poll(async () => (await tooltip.boundingBox())?.y).toBeGreaterThan(slot.y + 10);
    // Let go, nothing is beside the one in the bag either.
    await page.keyboard.up('Shift');
    await page.mouse.move(at.x, at.y);
    await expect(tooltip).toContainText('Shift to compare');
    await expect(compared).toHaveCount(0);
});

test('Alt keeps a tooltip where it is, and Ctrl+click throws an item on the ground', async ({
    page,
    game,
}) => {
    await page.goto('/?renderer=flat');
    const own = await putKnives(page, game);
    const tooltip = page.locator('#item-tooltip');
    const item = await page.locator('#inventory .item').boundingBox();
    if (!item) throw new Error('No item');
    const at = { x: item.x + 10, y: item.y + 10 };
    await page.mouse.move(at.x, at.y);
    await expect(tooltip).toBeVisible();
    await page.keyboard.down('Alt');
    await expect(tooltip).toHaveAttribute('data-pinned', '');
    await page.mouse.move(200, 100, { steps: 5 });
    await page.waitForTimeout(200);
    await expect(tooltip).toBeVisible();
    await page.keyboard.up('Alt');
    await expect(tooltip).toBeHidden();

    await page.keyboard.down('Control');
    await page.mouse.click(at.x, at.y);
    await page.keyboard.up('Control');
    await expect.poll(() => game.world.drops.length).toBe(1);
    expect(own()?.inventory?.bag).toEqual([]);
    expect(own()?.inventory?.held).toBeUndefined();
});

test('keywords of an item have their colours at once, and are underlined with Alt', async ({
    page,
    game,
}, testInfo) => {
    await page.goto('/?renderer=flat');
    const own = await putKnives(page, game);
    const player = own();
    if (!player?.inventory) throw new Error('No player');
    const item = { id: game.world.nextId++, kind: 'copperAntenna', level: 1 };
    player.inventory = { ...player.inventory, bag: [{ item, x: 0, y: 0, turns: 0 }] };
    await expect(page.locator('#inventory .item[data-item="copperAntenna"]')).toBeVisible();
    await page.mouse.move(...(await getMiddle(page.locator('#inventory .bag .item'))));
    const keyword = page.locator('#item-tooltip .details .keyword').first();
    await expect(keyword).toBeVisible();
    const readLook = () =>
        keyword.evaluate((element) => {
            const { color, textDecorationLine: line } = getComputedStyle(element);
            const around = getComputedStyle(element.parentElement ?? element).color;
            return { color, line, isPlain: color === around };
        });
    const before = await readLook();
    expect(before).toMatchObject({ line: 'none', isPlain: false });
    await page.screenshot({ path: testInfo.outputPath('colours.png') });
    await page.keyboard.down('Alt');
    await expect(page.locator('#item-tooltip')).toHaveAttribute('data-pinned', '');
    expect(await readLook()).toEqual({ ...before, line: 'underline' });
    await page.keyboard.up('Alt');
});

async function getMiddle(element: Locator): Promise<[number, number]> {
    const box = await element.boundingBox();
    if (!box) throw new Error('Not on the page');
    return [box.x + box.width / 2, box.y + box.height / 2];
}

test('the middle button pins a tooltip and lets it go, and takes nothing in hand', async ({
    page,
    game,
}) => {
    await page.goto('/?renderer=flat');
    const own = await putKnives(page, game);
    const tooltip = page.locator('#item-tooltip');
    const item = await page.locator('#inventory .item').boundingBox();
    if (!item) throw new Error('No item');
    await page.mouse.move(item.x + 10, item.y + 10);
    await expect(tooltip).toBeVisible();
    await page.waitForTimeout(900);
    await expect(tooltip).not.toHaveAttribute('data-pinned');
    await page.mouse.click(item.x + 10, item.y + 10, { button: 'middle' });
    await expect(tooltip).toHaveAttribute('data-pinned');
    await page.mouse.click(item.x + 10, item.y + 10, { button: 'middle' });
    await expect(tooltip).not.toHaveAttribute('data-pinned');
    expect(own()?.inventory?.held).toBeUndefined();
    await page.keyboard.press('KeyI');

    const slot = page.locator('.slot[data-skill]').first();
    await slot.hover();
    await page.waitForTimeout(900);
    await expect(slot.locator('.tooltip')).not.toHaveAttribute('data-pinned');
    await slot.click({ button: 'middle' });
    await expect(slot.locator('.tooltip')).toHaveAttribute('data-pinned');

    // Browsers tell of a second button only through mouse events.
    await page.mouse.down({ button: 'right' });
    await page.mouse.click(...(await getMiddle(slot)), { button: 'middle' });
    await expect(slot.locator('.tooltip')).not.toHaveAttribute('data-pinned');
    await page.mouse.up({ button: 'right' });
});

test('buffs that come and go leave nothing behind that listens to keys', async ({ page, game }) => {
    await page.addInitScript(() => {
        const add = window.addEventListener.bind(window);
        const counted = window as Window & { keyListeners?: number };
        counted.keyListeners = 0;
        window.addEventListener = (type: string, ...rest: [EventListenerOrEventListenerObject]) => {
            if (type === 'keydown') counted.keyListeners = (counted.keyListeners ?? 0) + 1;
            add(type, ...rest);
        };
    });
    await page.goto('/?renderer=flat');
    const own = () => game.world.actors.find(({ kind }) => kind === 'player');
    await expect.poll(() => own()).toBeDefined();
    const player = own() as Actor;
    const count = () =>
        page.evaluate(() => (window as Window & { keyListeners?: number }).keyListeners);
    const tile = page.locator('.buff[data-buff="shielded"]');
    const before = await count();
    expect(before).toBeGreaterThan(0);
    for (let round = 0; round < 3; round++) {
        giveBuff(content, player, 'shielded', player.id);
        await expect(tile).toBeVisible();
        player.buffs = {};
        await expect(tile).toHaveCount(0);
    }
    expect(await count()).toBe(before);
});

test('tooltips are as wide whatever they say, and two of them fit beside the inventory', async ({
    page,
    game,
}, testInfo) => {
    await page.setViewportSize({ width: 1463, height: 823 });
    await page.goto('/?renderer=flat');
    const own = () => game.world.actors.find(({ kind }) => kind === 'player');
    await expect.poll(() => own()?.inventory).toBeDefined();
    const make = (kind: string, affixes?: { id: string; value: number }[]) => ({
        ...{ id: game.world.nextId++, kind, level: 1 },
        ...(affixes && { affixes }),
    });
    // One that says little, and one that says as much as any.
    const [short, long] = [
        make('quiltedVest', [{ id: 'insulated', value: 15 }]),
        make('capacitorVest', [
            { id: 'sharing', value: 12 },
            { id: 'ofTheLifeline', value: 30 },
        ]),
    ];
    const worn = make('capacitorVest', [{ id: 'spiked', value: 4 }]);
    Object.assign(own() ?? {}, {
        inventory: {
            bag: [short, long].map((item, index) => ({ item, x: index * 3, y: 0, turns: 0 })),
            worn: { torso: worn },
        },
    });
    await page.keyboard.press('KeyI');
    const items = page.locator('#inventory .bag .item');
    const tooltip = page.locator('#item-tooltip');
    const compared = page.locator('.item-tooltip.compared:visible');
    const widths = new Set<number>();
    for (const viewport of [
        { width: 1463, height: 823 },
        { width: 1728, height: 909 },
    ]) {
        await page.setViewportSize(viewport);
        for (const index of [0, 1]) {
            await page.keyboard.up('Shift');
            await items.nth(index).hover({ force: true });
            await expect(tooltip).toBeVisible();
            await page.keyboard.down('Shift');
            await expect(compared).toHaveCount(1);
            const boxes = await Promise.all(
                [compared, tooltip, page.locator('#inventory')].map((one) => one.boundingBox()),
            );
            const [other, main, inventory] = boxes;
            if (!other || !main || !inventory) throw new Error('Something is missing');
            widths.add(other.width).add(main.width);
            expect(other.x).toBeGreaterThanOrEqual(0);
            expect(other.x + other.width).toBeLessThan(main.x);
            await page.screenshot({
                path: testInfo.outputPath(`compared-${viewport.width}-${index}.png`),
            });
        }
    }
    expect([...widths]).toHaveLength(1);
});

test('one weapon compares with both that are worn, wherever it lies in the bag', async ({
    page,
    game,
}, testInfo) => {
    await page.goto('/?renderer=flat');
    const own = () => game.world.actors.find(({ kind }) => kind === 'player');
    await expect.poll(() => own()?.inventory).toBeDefined();
    const make = () => ({ id: game.world.nextId++, kind: 'fencingFoil' });
    Object.assign(own() ?? {}, {
        inventory: {
            bag: [0, 11].map((x) => ({ item: make(), x, y: 0, turns: 0 })),
            worn: { mainHand: make(), offHand: make() },
        },
    });
    await page.keyboard.press('KeyI');
    const items = page.locator('#inventory .bag .item');
    await expect(items).toHaveCount(2);
    for (const width of [1280, 1463, 1728])
        for (const index of [0, 1]) {
            await page.keyboard.up('Shift');
            await page.setViewportSize({ width, height: 800 });
            await items.nth(index).hover({ force: true });
            await page.keyboard.down('Shift');
            await expect(page.locator('.item-tooltip.compared:visible')).toHaveCount(2);
            const found = await page.locator('.item-tooltip:visible').all();
            const boxes = (await Promise.all(found.map((one) => one.boundingBox()))).map(
                (box) => box ?? { x: 0, y: 0, width: 0, height: 0 },
            );
            expect(boxes).toHaveLength(3);
            for (const [at, one] of boxes.entries()) {
                expect(one.x).toBeGreaterThanOrEqual(0);
                expect(one.y).toBeGreaterThanOrEqual(0);
                expect(one.x + one.width).toBeLessThanOrEqual(width);
                expect(one.y + one.height).toBeLessThanOrEqual(800);
                // Beside each other, or below.
                for (const other of boxes.slice(at + 1)) {
                    const isApart =
                        one.x + one.width <= other.x ||
                        other.x + other.width <= one.x ||
                        one.y + one.height <= other.y ||
                        other.y + other.height <= one.y;
                    expect(isApart).toBe(true);
                }
            }
            await page.screenshot({ path: testInfo.outputPath(`both-${width}-${index}.png`) });
        }
});

test('an implicit says how much of its outfit is there, also while it is pinned', async ({
    page,
    game,
}) => {
    await page.goto('/?renderer=flat');
    const own = await putKnives(page, game);
    const make = (kind: string) => ({ id: game.world.nextId++, kind, level: 6 });
    const bag = [{ item: make('weldersGauntlets'), x: 0, y: 0, turns: 0 as const }];
    const head = make('weldersMask');
    Object.assign(own() ?? {}, { inventory: { bag, worn: { head } } });
    const tooltip = page.locator('#item-tooltip');
    const [effect, need] = [tooltip.locator('.implicit .affix'), tooltip.locator('.need')];
    const item = page.locator('#inventory .item');
    await expect(item).toHaveAttribute('data-item', 'weldersGauntlets');
    const box = await item.boundingBox();
    if (!box) throw new Error('No item');
    await page.mouse.move(box.x + 10, box.y + 10);
    await expect(effect).toHaveText(/^Gain \+\d+ Attack Damage while Unarmed$/);
    await expect(effect).toHaveAttribute('data-holds', 'false');
    await expect(need).toHaveText('With 3 Welder’s pieces (2 on)');
    await page.keyboard.down('Alt');
    await expect(tooltip).toHaveAttribute('data-pinned', '');

    const worn = { head, torso: make('weldersApron') };
    Object.assign(own() ?? {}, { inventory: { bag, worn } });
    await expect(need).toHaveText('With 3 Welder’s pieces (3 on)');
    await expect(effect).toHaveAttribute('data-holds', 'true');
    const armed = { ...worn, mainHand: make('fencingFoil') };
    Object.assign(own() ?? {}, { inventory: { bag, worn: armed } });
    await expect(effect).toHaveAttribute('data-holds', 'false');
    await expect(need).toHaveAttribute('data-met', 'true');
    await page.keyboard.up('Alt');
});

test('while comparing, a tooltip lists what would change, for the hand that a right click takes or the one it is held over', async ({
    page,
    game,
}, testInfo) => {
    await page.goto('/?renderer=flat');
    const own = await putKnives(page, game);
    const make = (affixes: Record<string, number>) => ({
        ...{ id: game.world.nextId++, kind: 'harbourCutlass', level: 1 },
        affixes: Object.entries(affixes).map(([id, value]) => ({ id, value })),
    });
    const item = make({ mighty: 5 });
    const worn = { mainHand: make({ mighty: 3 }), offHand: make({ vampiric: 2 }) };
    Object.assign(own() ?? {}, { inventory: { bag: [{ item, x: 0, y: 0, turns: 0 }], worn } });
    const tooltip = page.locator('#item-tooltip');
    const [title, changes] = [
        tooltip.locator('.changes .title'),
        tooltip.locator('.changes .change'),
    ];
    const mark = page.locator('.item-tooltip.compared:visible .worn-mark');
    const inBag = page.locator('#inventory .bag .item[data-item="harbourCutlass"]');
    await expect(inBag).toHaveCount(1);
    await inBag.hover({ force: true });
    await expect(tooltip.locator('.main-stats .stat')).toHaveCount(3);
    // Alone, it is only about the item.
    await expect(tooltip.locator('.hint')).toHaveText('Hold Shift to compare');
    await expect(title).toHaveCount(0);
    const name = tooltip.locator('.name');
    const before = await name.boundingBox();

    await page.keyboard.down('Shift');
    await expect(title).toHaveText('If you wear it');
    await expect(changes).toHaveText(['+2Might']);
    await expect(changes).toHaveAttribute('data-is', 'gain');
    await expect(tooltip.locator('.hint.how')).toHaveCount(0);
    // Nothing moves under whoever reads it.
    expect(await name.boundingBox()).toEqual(before);
    await expect(mark).toHaveText(['Worn · Main Hand · Comes off', 'Worn · Off Hand · Stays on']);
    await expect(mark.locator('xpath=..').locator('.changes')).toHaveCount(0);
    // Pinned, the list explains itself.
    await page.keyboard.down('Alt');
    await expect(tooltip).toHaveAttribute('data-pinned', '');
    await title.hover();
    const explanation = page.locator('#keyword-stack .explanation');
    await expect(explanation).toHaveAttribute('data-explains', 'Comparing');
    await page.keyboard.up('Alt');
    await page.keyboard.up('Shift');

    await inBag.click({ force: true });
    await expect(page.locator('#held-item')).toBeVisible();
    await page.locator('#inventory .slot[data-slot="offHand"]').hover({ force: true });
    await expect(tooltip).toBeHidden();
    await page.keyboard.down('Shift');
    await expect(changes).toHaveText(['+5Might', '−2%Vampirism']);
    await expect(mark).toHaveText(['Worn · Off Hand · Comes off', 'Worn · Main Hand · Stays on']);
    await page.screenshot({ path: testInfo.outputPath('held.png') });
    await page.keyboard.up('Shift');
    await expect(tooltip).toBeHidden();
});

test('the numbers of a weapon are three groups on one line, however long they are', async ({
    page,
    game,
}, testInfo) => {
    await page.goto('/?renderer=flat');
    const own = await putKnives(page, game);
    const [usual, longest] = ['ballastGun', 'fencingFoil'];
    // Longer than those of any weapon yet.
    await page.evaluate((kind) => {
        const def = window.game?.content.items?.[kind];
        if (def?.weapon)
            Object.assign(def, {
                weapon: { ...def.weapon, damage: { min: 102, max: 148.5 }, speed: 1.25 },
            });
    }, longest);
    const bag = [usual, longest].map((kind, index) => ({
        ...{ item: { id: game.world.nextId++, kind }, x: index * 6, y: 0 },
        turns: 0 as const,
    }));
    Object.assign(own() ?? {}, { inventory: { bag, worn: {} } });
    for (const kind of [usual, longest]) {
        const item = page.locator(`#inventory .bag .item[data-item="${kind}"]`);
        await expect(item).toHaveCount(1);
        await item.hover({ force: true });
        const tooltip = page.locator(`#item-tooltip[data-item="${kind}"]`);
        await expect(tooltip.locator('.main-stats .stat')).toHaveCount(3);
        await page.screenshot({ path: testInfo.outputPath(`numbers-${kind}.png`) });
        const { room, groups } = await tooltip.locator('.main-stats').evaluate((row) => ({
            room: row.getBoundingClientRect().right,
            groups: [...row.children].map((group) => {
                const amount = group.querySelector('.amount');
                // What is drawn, wherever its box is.
                const icon = group.querySelector('svg path')?.getBoundingClientRect();
                if (!amount || !icon) throw new Error('Something is missing');
                const { left, right } = amount.getBoundingClientRect();
                // As high as a digit, on the baseline.
                const probe = document.createElement('span');
                probe.style.cssText = 'display: inline-block; height: 1cap';
                amount.append(probe);
                const { top, bottom } = probe.getBoundingClientRect();
                probe.remove();
                const over = { top: icon.top - top, bottom: icon.bottom - bottom };
                return { left: icon.left, right, bottom, over, gap: left - icon.right };
            }),
        }));
        for (const [index, { left, right, bottom, over, gap }] of groups.entries()) {
            expect(bottom).toBeCloseTo(groups[0]?.bottom ?? 0, 0);
            // Each icon stands on that line too, and is as tall as the digits beside it.
            expect(Math.abs(over.top)).toBeLessThan(1);
            expect(Math.abs(over.bottom)).toBeLessThan(1);
            expect(right).toBeLessThanOrEqual(room);
            const before = groups[index - 1];
            if (before) expect(left - before.right).toBeGreaterThan(gap * 2);
        }
    }
});
