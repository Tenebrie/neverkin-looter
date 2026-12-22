import type { Page } from '@playwright/test';
import { dropTable } from '../../src/content/dropTable.ts';
import { getRarity } from '../../src/sim/affixes.ts';
import { getActorDef } from '../../src/sim/content.ts';
import { content } from '../../src/content/gameContent.ts';
import { expect, test } from './fixtures.ts';

// Every monster drops one rare, whatever its rank.
const always = { sure: 1 };
test.use({
    spawns: false,
    viewport: { width: 1280, height: 720 },
    changes: {
        loot: {
            ...dropTable,
            ordinary: always,
            ranks: { elite: always, titled: always, boss: always },
            rarities: { common: 0, magic: 0, rare: 1, legendary: 0 },
        },
    },
});

const positionOf = (page: Page) =>
    page.evaluate(() => {
        const { world, playerId } = window.game ?? {};
        const player = world?.actors.find(({ id }) => id === playerId);
        if (!player) throw new Error('No player');
        return player.position;
    });

test('a monster killed in the rift drops a rolled item that can be picked up', async ({
    page,
    game,
}, testInfo) => {
    await page.goto('/?renderer=flat');
    await page.keyboard.down('KeyW');
    await expect(page.getByText('Open a rift')).toBeVisible();
    await page.keyboard.up('KeyW');
    await page.keyboard.press('KeyF');
    await expect(page.getByText('Abandon the rift')).toBeVisible();

    const player = game.world.actors.find(({ kind }) => kind === 'player');
    const portal = game.world.plainEntities.find(({ kind }) => kind === 'portal');
    if (!player || !portal) throw new Error('Nothing to enter');
    player.position = { x: portal.position.x, y: portal.position.y + 3 };
    await page.keyboard.down('KeyW');
    await expect.poll(async () => (await positionOf(page)).x).toBeGreaterThan(900);
    await page.keyboard.up('KeyW');

    // One monster, brought next to the player, that one hit kills.
    const monster = game.world.actors.find(
        ({ kind, position }) => getActorDef(content, kind).team === 'monsters' && position.x > 900,
    );
    if (!monster) throw new Error('No monster');
    monster.position = { x: player.position.x + 1.5, y: player.position.y };
    monster.health = 1;
    await page.mouse.down();
    await expect
        .poll(
            async () => {
                // The flat view draws 32 pixels per unit around the player.
                const { x, y } = await positionOf(page);
                const [dx, dy] = [monster.position.x - x, monster.position.y - y];
                await page.mouse.move(640 + dx * 32, 360 + dy * 32);
                return game.world.actors.includes(monster);
            },
            { timeout: 10_000, intervals: [50] },
        )
        .toBe(false);
    await page.mouse.up();

    await expect.poll(() => game.world.drops.length).toBe(1);
    const [drop] = game.world.drops;
    if (!drop?.item.name) throw new Error('Nothing rolled');
    expect(getRarity(drop.item)).toBe('rare');
    expect(drop.item.level).toBe(content.rift.level);
    expect(drop.owner).toBe(player.id);
    const label = page.locator('.drop-label', { hasText: drop.item.name });
    await expect(label).toHaveAttribute('data-rarity', 'rare');
    await page.screenshot({ path: testInfo.outputPath('dropped.png') });

    await label.click();
    await expect.poll(() => game.world.drops.length).toBe(0);
    expect(player.inventory?.bag.some(({ item }) => item.id === drop.id)).toBe(true);
});
