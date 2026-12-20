import type { Page } from '@playwright/test';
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
        await expect(page.getByText('Return to town')).toBeVisible();
        await page.keyboard.up('KeyW');
        expect((await positionOf(page)).x).toBeGreaterThan(900);
        await page.screenshot({ path: testInfo.outputPath('inside.png') });

        // A refresh continues the same game.
        await page.goto(`/?renderer=${renderer}`);
        await expect(page.getByText('Return to town')).toBeVisible();
        expect((await positionOf(page)).x).toBeGreaterThan(900);

        await page.keyboard.press('KeyT');
        await expect.poll(async () => (await positionOf(page)).x).toBeLessThan(100);
        await expect(page.getByText('Return to town')).toBeHidden();
        expect(errors).toEqual([]);
    });
}
