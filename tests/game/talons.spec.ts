import { content } from '../../src/content/gameContent.ts';
import { growItems } from '../../src/sim/grownItems.ts';
import { expect, runCommand, test } from './fixtures.ts';

test.use({ lag: 100, spawns: false });

test('talons show in their slot, and no click takes them, but a mask hides them for a while', async ({
    page,
    game,
}) => {
    await page.goto('/?renderer=flat');
    await runCommand(page, 'class dancer');
    const id = await page.evaluate(() => window.game?.playerId);
    const find = () => {
        const actor = game.world.actors.find((one) => one.id === id);
        if (!actor) throw new Error('They should be there');
        return actor;
    };
    find().body = 'avian';
    find().inventory = {
        bag: [{ item: { id: 900, kind: 'honseMask' }, x: 0, y: 0, turns: 0 }],
        worn: {},
    };
    growItems(content, find(), () => game.world.nextId++);
    const talons = find().inventory?.worn['feet'];
    expect(talons?.kind).toBe('talons');

    await page.keyboard.press('KeyI');
    // By the mouse alone, as the panel goes by where the pointer is.
    const point = async (selector: string) => {
        const box = await page.locator(selector).first().boundingBox();
        if (!box) throw new Error(`No ${selector}`);
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    };
    const click = async (button: 'left' | 'right') => {
        await page.mouse.down({ button });
        await page.mouse.up({ button });
    };
    const slot = page.locator('#inventory .slot[data-slot="feet"]');
    await expect(slot).toHaveAttribute('data-item', 'talons');
    await point('#inventory .slot[data-slot="feet"]');
    await expect(page.locator('#item-tooltip')).toContainText('Talons');
    await click('left');
    await click('right');
    await page.keyboard.down('Control');
    await click('left');
    await page.keyboard.up('Control');
    await expect(page.locator('#held-item')).toBeHidden();

    const mask = '#inventory [data-item="honseMask"]';
    await point(mask);
    await click('right');
    await expect.poll(() => find().inventory?.dormant?.['feet']).toEqual(talons);
    await expect(slot).toHaveCount(0);
    await point(mask);
    await click('right');
    await expect.poll(() => find().inventory?.worn['feet']).toEqual(talons);
    await expect(slot).toHaveAttribute('data-item', 'talons');
    expect(game.world.drops).toEqual([]);
});
