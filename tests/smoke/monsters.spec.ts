import { content } from '../../src/content/gameContent.ts';
import { spawnActor } from '../../src/sim/world.ts';
import { expect, test } from './fixtures.ts';

test.use({ spawns: false });

for (const renderer of ['three', 'flat']) {
    test(`shows special monsters with the ${renderer} renderer`, async ({
        page,
        game,
    }, testInfo) => {
        const errors: string[] = [];
        page.on('pageerror', (error) => errors.push(error.message));
        page.on('console', (message) => {
            if (message.type() === 'error') errors.push(message.text());
        });
        await page.goto(`/?renderer=${renderer}`);
        await page.locator('body[data-ready="true"]').waitFor({ state: 'attached' });
        const player = game.world.actors.find(({ kind }) => kind === 'player');
        if (!player) throw new Error('No player');
        player.health = 1e6;
        const add = (kind: string, x: number, buffs: Record<string, number>, label?: string) =>
            spawnActor(
                game.world,
                content,
                kind,
                { x, y: -3 },
                { buffs, ...(label !== undefined && { label }) },
            );

        // Every modifier on someone, and every kind of monster.
        const boss = page.locator('#boss');
        await expect(boss).toBeHidden();
        add('spitter', -5, { magic: 1, volatile: 1, unshakable: 1 });
        add('grunt', -3, { magic: 1, frenzied: 1, frenzy: 3 });
        add('mender', 4, {});
        const rare = add(
            'brute',
            0,
            { rare: 1, splitting: 1, stormbound: 1, warding: 1 },
            'Sir Test the Temporary',
        );
        await expect(boss).toContainText('Sir Test the Temporary');
        await expect(boss).toContainText('Splitting · Stormbound · Warding');
        await expect(boss.locator('.stamina')).toBeVisible();
        const isWarded = () =>
            page.evaluate(() => window.game?.world?.actors.some(({ buffs }) => 'warded' in buffs));
        await expect.poll(isWarded).toBe(true);
        await page.waitForTimeout(1500);
        await page.screenshot({ path: testInfo.outputPath('special.png') });

        // What it leaves behind is ordinary, and everyone gets some health.
        player.health = 10;
        rare.health = 0.1;
        // Moving the player instead would look like cheating to the server.
        rare.position = { x: player.position.x, y: player.position.y - 2 };
        await page.mouse.move(640, 300);
        await page.mouse.down();
        const brutes = () => game.world.actors.filter(({ kind }) => kind === 'brute');
        await expect.poll(() => brutes().filter(({ buffs }) => 'splinter' in buffs).length).toBe(3);
        await page.mouse.up();
        await expect(boss).toBeHidden();
        await page.screenshot({ path: testInfo.outputPath('split.png') });
        expect(errors).toEqual([]);
    });
}
