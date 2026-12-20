import type { Page } from '@playwright/test';
import { content } from '../../src/content/gameContent.ts';
import { giveBuff } from '../../src/sim/buffs.ts';
import { expect, test } from './fixtures.ts';

const positionOf = (page: Page) =>
    page.evaluate(() => {
        const { world, playerId } = window.game ?? {};
        const player = world?.actors.find(({ id }) => id === playerId);
        if (!player) throw new Error('No player');
        return player.position;
    });

// Monsters from the spawner would get in the way here.
test.use({ spawns: false });

for (const renderer of ['three', 'flat']) {
    test(`opens a rift, enters it and returns with the ${renderer} renderer`, async ({
        page,
        game,
    }, testInfo) => {
        const errors: string[] = [];
        page.on('pageerror', (error) => errors.push(error.message));
        page.on('console', (message) => {
            if (message.type() === 'error') errors.push(message.text());
        });
        await page.goto(`/?renderer=${renderer}`);

        await page.keyboard.down('KeyW');
        await expect(page.getByText('Open a rift')).toBeVisible();
        await page.keyboard.up('KeyW');
        await page.keyboard.press('KeyF');
        await expect(page.getByText('Abandon the rift')).toBeVisible();
        await page.screenshot({ path: testInfo.outputPath('opened.png') });

        const player = game.world.actors.find(({ kind }) => kind === 'player');
        const portal = game.world.rift?.objects.find(({ kind }) => kind === 'portal');
        if (!player || !portal) throw new Error('Nothing to enter');
        player.position = { x: portal.position.x, y: portal.position.y + 3 };
        await page.keyboard.down('KeyW');
        await expect(page.getByText('Town portal')).toBeVisible();
        await page.keyboard.up('KeyW');
        expect((await positionOf(page)).x).toBeGreaterThan(900);

        // The hint has the corner for itself.
        giveBuff(content, player, 'sap', player.id, { stacks: 70 });
        giveBuff(content, player, 'tower', player.id, { stacks: 5 });
        await expect(page.locator('.buff.card')).toHaveCount(5);
        const hint = await page.locator('#hint').boundingBox();
        for (const bar of ['#buff-bar', '#skill-bar']) {
            const box = await page.locator(bar).boundingBox();
            if (!hint || !box) throw new Error('Nothing to compare');
            expect(box.x + box.width).toBeLessThan(hint.x);
        }
        await page.screenshot({ path: testInfo.outputPath('inside.png') });

        // A refresh continues the same game.
        await page.goto(`/?renderer=${renderer}`);
        await expect(page.getByText('Town portal')).toBeVisible();
        expect((await positionOf(page)).x).toBeGreaterThan(900);

        await page.keyboard.press('KeyT');
        await expect.poll(async () => (await positionOf(page)).x).toBeLessThan(100);
        await expect(page.getByText('Town portal')).toBeHidden();
        expect(errors).toEqual([]);
    });
}
