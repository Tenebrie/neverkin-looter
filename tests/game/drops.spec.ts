import { dropTable } from '../../src/content/dropTable.ts';
import { getRarity } from '../../src/sim/affixes.ts';
import { expect, killInRift, test } from './fixtures.ts';

// Every monster drops one rare, whatever its rank.
const always = { sure: 1 };
test.use({
    spawns: false,
    viewport: { width: 1280, height: 720 },
    changes: {
        loot: {
            ...dropTable,
            ordinary: always,
            ranks: { ...dropTable.ranks, elite: always, titled: always, boss: always },
            rarities: { common: 0, magic: 0, rare: 1, legendary: 0 },
        },
    },
});

test('a monster killed in the rift drops a rolled item that can be picked up', async ({
    page,
    game,
}, testInfo) => {
    const player = await killInRift(page, game);

    await expect.poll(() => game.world.drops.length).toBe(1);
    const [drop] = game.world.drops;
    if (!drop?.item.name) throw new Error('Nothing rolled');
    expect(getRarity(drop.item)).toBe('rare');
    expect(drop.item.level).toBe(game.world.rift?.level);
    expect(drop.owner).toBe(player.id);
    const label = page.locator('.drop-label', { hasText: drop.item.name });
    await expect(label).toHaveAttribute('data-rarity', 'rare');
    await page.screenshot({ path: testInfo.outputPath('dropped.png') });

    await label.click();
    await expect.poll(() => game.world.drops.length).toBe(0);
    expect(player.inventory?.bag.some(({ item }) => item.id === drop.id)).toBe(true);
});

test('a chest in a side room opens once, with three items for the player', async ({
    page,
    game,
}, testInfo) => {
    const player = await killInRift(page, game);
    const chest = game.world.plainEntities.find(({ kind }) => kind === 'sideChest');
    if (!chest) throw new Error('No chest');
    // Only the chest matters here.
    game.world.actors = [player];
    game.world.drops = [];
    const { x, y } = chest.position;
    player.position = { x, y: y + 1.6 };
    await expect(page.getByText('Open the chest')).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath('shut.png') });
    await page.keyboard.press('KeyF');
    await expect.poll(() => game.world.drops.length).toBe(3);
    expect(game.world.drops.every(({ owner }) => owner === player.id)).toBe(true);
    await expect(page.locator('.drop-label')).toHaveCount(3);
    await expect(page.getByText('Open the chest')).toBeHidden();
    await page.screenshot({ path: testInfo.outputPath('open.png') });
});

test('the bag on the ground lights up with its name, and a click on it picks it up', async ({
    page,
    game,
}, testInfo) => {
    const player = await killInRift(page, game);
    await expect.poll(() => game.world.drops.length).toBe(1);
    const label = page.locator('.drop-label');
    await expect(label).toBeVisible();
    // Once it has landed, and the camera stands still.
    await page.waitForTimeout(900);
    const bag = await label.locator('.bag').boundingBox();
    const name = await label.boundingBox();
    if (!bag || !name) throw new Error('No bag');
    const at = { x: bag.x + bag.width / 2, y: bag.y + bag.height / 2 };
    expect(at.y).toBeGreaterThan(name.y + name.height);
    await page.mouse.move(at.x, at.y);
    await expect(label).toHaveClass(/pointed-at/);
    await expect(page.locator('#ground-tooltip')).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath('pointedAt.png') });
    await page.mouse.click(at.x, at.y);
    await expect.poll(() => game.world.drops.length).toBe(0);
    expect(player.inventory?.bag).toHaveLength(1);
});

test('an item on the ground leaves the mouse alone while it is held to attack', async ({
    page,
    game,
}) => {
    await killInRift(page, game);
    const label = page.locator('.drop-label');
    await expect(label).toBeVisible();
    await page.waitForTimeout(900);
    const box = await label.boundingBox();
    if (!box) throw new Error('No label');
    await page.mouse.move(box.x + box.width / 2, box.y + box.height + 120);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForTimeout(200);
    await expect(label).not.toHaveClass(/pointed-at/);
    await page.mouse.up();
    await expect(label).toHaveClass(/pointed-at/);
});
