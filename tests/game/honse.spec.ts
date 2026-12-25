import { expect, runCommand, test } from './fixtures.ts';

test.use({ lag: 100, spawns: false });

test('a mask makes a honse, which can only walk, until it is taken off', async ({ page, game }) => {
    await page.goto('/?renderer=flat');
    await runCommand(page, 'class hexdealer');
    const id = await page.evaluate(() => window.game?.playerId);
    const find = () => {
        const actor = game.world.actors.find((one) => one.id === id);
        if (!actor) throw new Error('They should be there');
        return actor;
    };
    const listWorn = () => Object.values(find().inventory?.worn ?? {}).map(({ kind }) => kind);
    find().inventory = {
        bag: [{ item: { id: 900, kind: 'honseMask' }, x: 0, y: 0, turns: 0 }],
        worn: { torso: { id: 901, kind: 'quiltedVest' } },
    };
    await page.keyboard.press('KeyI');
    const clickMask = async () => {
        const mask = page.locator('#inventory [data-item="honseMask"]').first();
        await mask.waitFor();
        const box = await mask.boundingBox();
        if (!box) throw new Error('It should be in the inventory');
        const at = [box.x + box.width / 2, box.y + box.height / 2] as const;
        await page.mouse.click(...at, { button: 'right' });
    };
    await clickMask();
    await expect.poll(listWorn).toEqual(['honseMask']);
    expect(game.world.drops.map(({ item }) => item.id)).toContain(901);
    await page.keyboard.press('KeyI');

    // Nothing but walking.
    await page.keyboard.press('Space');
    await page.mouse.click(700, 200);
    const from = find().position.x;
    await page.keyboard.down('KeyD');
    await expect.poll(() => find().position.x).toBeGreaterThan(from + 1);
    await page.keyboard.up('KeyD');
    expect(find().action).toBeNull();
    expect(find().cooldowns).toEqual({});

    await page.keyboard.press('KeyI');
    await clickMask();
    await expect.poll(listWorn).toEqual([]);
});
