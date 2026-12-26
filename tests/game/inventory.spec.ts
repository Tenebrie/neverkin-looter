import type { Page } from '@playwright/test';
import { PICK_UP_REACH } from '../../src/sim/loot.ts';
import { content } from '../../src/content/gameContent.ts';
import { getActorDefOfKind } from '../../src/sim/content.ts';
import { fitsSlot, getItemDef } from '../../src/sim/items.ts';
import { BAG } from '../../src/sim/inventory.ts';
import type { Actor } from '../../src/sim/world.ts';
import { expect, layOut, listCarried, runCommand, test } from './fixtures.ts';

test.use({ spawns: false, lag: 150 });

const readPlayer = (page: Page) =>
    page.evaluate(() => {
        const { world, playerId } = window.game ?? {};
        const player = world?.actors.find(({ id }) => id === playerId);
        if (!player) throw new Error('No player');
        return player;
    });

/** What lies on the ground, and where. */
const KINDS = [
    ...['patchworkSkirt', 'quiltedVest', 'ropeBelt', 'workGloves', 'softBoots', 'fencingFoil'],
    ...['harbourCutlass', 'frostMittens'],
];
const PILE = { x: 6.5, y: -4 };

for (const renderer of ['three', 'flat']) {
    test(`picks up, wears and drops with the ${renderer} renderer, despite lag`, async ({
        page,
        game,
    }, testInfo) => {
        const errors: string[] = [];
        page.on('pageerror', (error) => errors.push(error.message));
        page.on('console', (message) => {
            if (message.type() === 'error') errors.push(message.text());
        });
        await page.goto(`/?renderer=${renderer}`);
        await runCommand(page, 'class hexdealer');
        const witch = () => game.world.actors.find(({ kind }) => kind === 'hexdealer');
        await expect.poll(() => witch()?.inventory?.worn.head?.kind).toBe('pointedHat');
        // With something in every slot already, what she picks up goes in the bag.
        const { slots = [] } = getActorDefOfKind(content, 'hexdealer').body ?? {};
        const start = witch()?.inventory ?? { bag: [], worn: {} };
        const worn = { ...start.worn };
        for (const slot of slots) {
            const kind = KINDS.find((one) => fitsSlot(getItemDef(content, one), slot));
            if (kind) worn[slot.name] ??= { id: game.world.nextId++, kind };
        }
        Object.assign(witch() ?? {}, { inventory: { ...start, worn } });
        layOut(
            game,
            witch()?.id ?? 0,
            KINDS.map((kind) => ({ kind })),
            PILE,
        );
        const dropped = game.world.drops.length;
        await expect(page.locator('.drop-label')).toHaveCount(dropped);
        // Out of reach from where she starts, so step next to it first.
        const skirtDrop = game.world.drops.find(({ item }) => item.kind === 'patchworkSkirt');
        if (!skirtDrop) throw new Error('No skirt');
        const near = { x: skirtDrop.position.x, y: skirtDrop.position.y + 1 };
        Object.assign(witch() ?? {}, { position: near });
        await expect
            .poll(async () => {
                const { position } = await readPlayer(page);
                return Math.hypot(position.x - near.x, position.y - near.y);
            })
            .toBeLessThan(0.5);
        // Picked up at once on screen, although the server hears of it later.
        await page.locator('.drop-label', { hasText: 'Patchwork Skirt' }).click();
        await page.keyboard.press('KeyI');
        await expect(page.locator('#inventory .item')).toHaveCount(1);
        await expect.poll(() => witch()?.inventory?.bag.length).toBe(1);
        // F picks up the closest, so step next to each first.
        for (let taken = 2; taken <= dropped; taken++) {
            // The server hears of each pickup later than the screen shows it.
            await expect.poll(() => game.world.drops.length).toBe(dropped - taken + 1);
            const [next] = game.world.drops;
            if (!next) break;
            const spot = { x: next.position.x, y: next.position.y + 1 };
            Object.assign(witch() ?? {}, { position: spot });
            await expect
                .poll(async () => {
                    const { position } = await readPlayer(page);
                    const server = witch()?.position ?? spot;
                    return Math.hypot(position.x - server.x, position.y - server.y);
                })
                .toBeLessThan(0.1);
            await page.keyboard.press('KeyF');
            await expect(page.locator('#inventory .item')).toHaveCount(taken);
        }
        await expect.poll(() => game.world.drops.length).toBe(0);
        await page.screenshot({ path: testInfo.outputPath('bag.png') });

        // Shift-click wears it, without using the skill on Shift.
        const skirt = witch()?.inventory?.bag.find(({ item }) => item.kind === 'patchworkSkirt');
        const bag = await page.locator('#inventory .bag').boundingBox();
        if (!skirt || !bag) throw new Error('No skirt');
        const cell = bag.width / BAG.width;
        await page.keyboard.down('Shift');
        await page.mouse.click(bag.x + (skirt.x + 0.5) * cell, bag.y + (skirt.y + 0.5) * cell);
        await page.keyboard.up('Shift');
        await expect.poll(() => witch()?.inventory?.worn.legs?.id).toBe(skirt.item.id);
        expect(witch()?.action).toBeNull();

        // The hat goes into the hand, then onto the ground.
        const hat = page.locator('#inventory .slot[data-slot="head"]');
        await hat.click();
        await expect(page.locator('#held-item')).toBeVisible();
        await page.mouse.click(300, 600);
        await expect
            .poll(() => game.world.drops.map(({ item }) => item.kind))
            .toEqual(['pointedHat']);
        expect(witch()?.inventory?.worn.head).toBeUndefined();
        await page.screenshot({ path: testInfo.outputPath('dropped.png') });
        expect(errors).toEqual([]);
    });
}

test('walks to an item that is clicked out of reach, and picks it up there, despite lag', async ({
    page,
    game,
}) => {
    await page.goto('/?renderer=flat');
    const hero = () => game.world.actors.find(({ kind }) => kind === 'player');
    await expect.poll(() => hero()?.inventory).toBeDefined();
    const place = async (spot: { x: number; y: number }) => {
        Object.assign(hero() ?? {}, { position: { ...spot } });
        await expect
            .poll(async () => {
                const { position } = await readPlayer(page);
                return Math.hypot(position.x - spot.x, position.y - spot.y);
            })
            .toBeLessThan(0.5);
    };
    layOut(
        game,
        hero()?.id ?? 0,
        KINDS.map((kind) => ({ kind })),
        PILE,
    );
    await expect(page.locator('.drop-label')).toHaveCount(KINDS.length);
    const dropped = game.world.drops.length;

    // From the middle of the town, every item is out of reach.
    const start = { x: 0, y: 0 };
    await place(start);
    const distanceTo = ({ position }: { position: { x: number; y: number } }) =>
        Math.hypot(position.x - start.x, position.y - start.y);
    const [nearest] = [...game.world.drops].sort((a, b) => distanceTo(a) - distanceTo(b));
    if (!nearest) throw new Error('No drops');
    expect(distanceTo(nearest)).toBeGreaterThan(PICK_UP_REACH);
    const { kind } = nearest.item;
    const label = page.locator('.drop-label', { hasText: getItemDef(content, kind).name });
    // Any item of that kind will do, as all of them are out of reach.
    await label.first().click();

    await expect.poll(() => game.world.drops.length).toBe(dropped - 1);
    // Worn at once if there was nothing in its slot.
    await expect.poll(() => listCarried(hero() as Actor).map((item) => item.kind)).toContain(kind);
    expect(distanceTo(hero() ?? { position: start })).toBeGreaterThan(2);
});

test('holds what it picks up by its middle, and puts it down by it, also turned', async ({
    page,
    game,
}) => {
    await page.goto('/?renderer=flat');
    const hero = () => game.world.actors.find(({ kind }) => kind === 'player');
    await expect.poll(() => hero()?.inventory).toBeDefined();
    const id = game.world.nextId++;
    Object.assign(hero() ?? {}, {
        inventory: {
            bag: [{ item: { id, kind: 'firefightersCoat' }, x: 0, y: 0, turns: 0 }],
            worn: {},
        },
    });
    await page.keyboard.press('KeyI');
    await expect(page.locator('#inventory .item')).toHaveCount(1);
    const bag = await page.locator('#inventory .bag').boundingBox();
    if (!bag) throw new Error('No bag');
    const cell = bag.width / BAG.width;
    // Whole pixels, as Firefox tells of no others.
    const at = (x: number, y: number) =>
        [Math.round(bag.x + x * cell), Math.round(bag.y + y * cell)] as const;

    // Taken by its corner, two cells wide and three tall, it hangs from its middle.
    await page.mouse.click(...at(0.2, 0.2));
    const held = page.locator('#held-item');
    await expect(held).toBeVisible();
    await page.mouse.move(...at(5, 3.2));
    await expect
        .poll(async () => {
            const box = await held.boundingBox();
            return box && [box.x + box.width / 2, box.y + box.height / 2].map(Math.round);
        })
        .toEqual(at(5, 3.2).map(Math.round));
    // The cells under its middle are where it goes.
    await page.mouse.click(...at(5, 3.2));
    await expect
        .poll(() => hero()?.inventory?.bag.map(({ x, y, turns }) => ({ x, y, turns })))
        .toEqual([{ x: 4, y: 2, turns: 0 }]);

    // Turned, three wide and two tall, around its middle.
    await page.mouse.click(...at(4.5, 2.5));
    await expect(held).toBeVisible();
    await page.keyboard.press('KeyE');
    await page.mouse.click(...at(2.5, 1.1));
    await expect
        .poll(() => hero()?.inventory?.bag.map(({ x, y, turns }) => ({ x, y, turns })))
        .toEqual([{ x: 1, y: 0, turns: 1 }]);
});

test('shows where what is held goes only while the pointer is where a click puts it', async ({
    page,
    game,
}) => {
    await page.goto('/?renderer=flat');
    const hero = () => game.world.actors.find(({ kind }) => kind === 'player');
    await expect.poll(() => hero()?.inventory).toBeDefined();
    Object.assign(hero() ?? {}, {
        inventory: {
            bag: [
                { item: { id: game.world.nextId++, kind: 'patchworkSkirt' }, x: 0, y: 0, turns: 0 },
            ],
            worn: {},
        },
    });
    await page.keyboard.press('KeyI');
    await expect(page.locator('#inventory .item')).toHaveCount(1);
    const bag = await page.locator('#inventory .bag').boundingBox();
    const panel = await page.locator('#inventory').boundingBox();
    const legs = await page.locator('#inventory .slot[data-slot="legs"]').boundingBox();
    if (!bag || !panel || !legs) throw new Error('No inventory');
    const cell = bag.width / BAG.width;
    await page.mouse.click(bag.x + cell / 2, bag.y + cell / 2);
    await expect(page.locator('#held-item')).toBeVisible();
    const previews = page.locator('#inventory .preview');

    await page.mouse.move(bag.x + 4 * cell, bag.y + 2 * cell);
    await expect(previews).not.toHaveCount(0);
    // Off the panel, beside the bag, where a click drops it.
    await page.mouse.move(panel.x - cell / 2, bag.y + 2 * cell);
    await expect(previews).toHaveCount(0);
    await page.mouse.move(legs.x + legs.width / 2, legs.y + legs.height / 2);
    await expect(page.locator('#inventory .slot[data-drop]')).toHaveCount(1);
    await expect(previews).toHaveCount(0);
    await page.mouse.move(panel.x - cell / 2, legs.y + legs.height / 2);
    await expect(page.locator('#inventory .slot[data-drop]')).toHaveCount(0);
    await expect(previews).toHaveCount(0);
});

test('skills work as soon as the bag closes under a pointer that rests', async ({ page, game }) => {
    await page.goto('/?renderer=flat');
    const hero = () => game.world.actors.find(({ kind }) => kind === 'player');
    await expect.poll(hero).toBeDefined();
    await page.keyboard.press('KeyI');
    await expect(page.locator('#inventory')).toBeVisible();
    const panel = await page.locator('#inventory').boundingBox();
    if (!panel) throw new Error('No inventory');
    await page.mouse.move(panel.x + panel.width / 2, panel.y + panel.height / 2);
    // Over the bag, keys are for what is in it.
    await page.keyboard.press('KeyQ');
    await page.waitForTimeout(300);
    expect(hero()?.cooldowns).toEqual({});
    await page.keyboard.press('KeyI');
    await expect(page.locator('#inventory')).toBeHidden();
    await page.keyboard.press('KeyQ');
    await expect.poll(() => Object.keys(hero()?.cooldowns ?? {})).not.toEqual([]);
});
