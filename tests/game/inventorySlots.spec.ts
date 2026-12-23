import { content } from '../../src/content/gameContent.ts';
import { getActorDefOfKind } from '../../src/sim/content.ts';
import { fitsSlot } from '../../src/sim/items.ts';
import { BAG } from '../../src/sim/inventory.ts';
import { expect, test } from './fixtures.ts';

test.use({ spawns: false });

test('what is held goes into any slot it is clicked on, also those just above the bag', async ({
    page,
    game,
}) => {
    await page.goto('/?renderer=flat');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Briar' }).click();
    const briar = () => game.world.actors.find(({ kind }) => kind === 'briar');
    await expect.poll(() => briar()?.inventory).toBeDefined();
    const slots = getActorDefOfKind(content, 'briar').body?.slots;
    if (!slots) throw new Error('Briar has no body');
    await page.keyboard.press('KeyI');

    for (const slot of slots) {
        const kind = Object.entries(content.items ?? {}).find(
            ([, def]) => fitsSlot(def, slot) && (def.fills ?? 1) === 1,
        )?.[0];
        if (kind === undefined) throw new Error(`Nothing for ${slot.name}`);
        const own = briar();
        if (!own) throw new Error('No Briar');
        own.inventory = {
            bag: [{ item: { id: game.world.nextId++, kind }, x: 0, y: 0, turns: 0 }],
            worn: {},
        };
        await expect(page.locator('#inventory .item')).toHaveCount(1);
        const bag = await page.locator('#inventory .bag').boundingBox();
        if (!bag) throw new Error('No bag');
        const cell = bag.width / BAG.width;
        await page.mouse.click(bag.x + cell / 2, bag.y + cell / 2);
        await expect(page.locator('#held-item')).toBeVisible();
        // Low in the slot, which for the bottom row is within reach of the bag.
        const box = await page.locator(`#inventory .slot[data-slot="${slot.name}"]`).boundingBox();
        if (!box) throw new Error(`No ${slot.name}`);
        await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.9);
        await expect.poll(() => briar()?.inventory?.worn[slot.name]?.kind, slot.name).toBe(kind);
        await expect(page.locator('#held-item')).toBeHidden();
    }
});
