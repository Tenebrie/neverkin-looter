import { expect, test } from './fixtures.ts';

test.use({ spawns: false });

for (const renderer of ['three', 'flat']) {
    test(`the target dummy shows dps while it is hit with the ${renderer} renderer`, async ({
        page,
        game,
    }, testInfo) => {
        await page.goto(`/?renderer=${renderer}`);
        const find = (wanted: string) => game.world.actors.find(({ kind }) => kind === wanted);
        const [player, dummy] = [find('player'), find('targetDummy')];
        if (!player || !dummy) throw new Error('Someone is missing');
        player.position = { x: dummy.position.x - 1.6, y: dummy.position.y + 0.6 };

        const label = page.locator('.overhead');
        await expect(label).toHaveCount(0);
        await page.mouse.move(780, 320);
        await page.mouse.down();
        await expect(label).toHaveText(/^\d+ dps$/);
        await page.waitForTimeout(1500);
        await page.screenshot({ path: testInfo.outputPath('hitting.png') });
        await page.mouse.up();
        await expect(label).toHaveCount(0, { timeout: 8000 });
        await page.screenshot({ path: testInfo.outputPath('idle.png') });
    });
}
