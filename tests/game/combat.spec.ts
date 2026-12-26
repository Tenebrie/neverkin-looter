import type { Page } from '@playwright/test';
import { content } from '../../src/content/gameContent.ts';
import { expect, test } from './fixtures.ts';

test.use({ viewport: { width: 1280, height: 720 } });

const readWorld = (page: Page) =>
    page.evaluate(() => {
        const { world, playerId } = window.game ?? {};
        const player = world?.actors.find(({ id }) => id === playerId);
        if (!world || !player) throw new Error('No game');
        return { player, monsters: world.actors.filter(({ id }) => id !== playerId) };
    });

for (const renderer of ['three', 'flat']) {
    test(`fights, dies and returns with the ${renderer} renderer`, async ({
        page,
        game,
    }, testInfo) => {
        const errors: string[] = [];
        page.on('pageerror', (error) => errors.push(error.message));
        page.on('console', (message) => {
            if (message.type() === 'error') errors.push(message.text());
        });
        await page.goto(`/?renderer=${renderer}`);
        await page.mouse.move(800, 360);
        await page.mouse.down();

        const health = async () => (await readWorld(page)).player.health;
        await expect.poll(health, { timeout: 15_000 }).toBeLessThan(100);
        // Checked every frame, because a wind-up is short.
        await page.waitForFunction(() =>
            window.game?.world.actors.some(
                ({ id, action }) => id !== window.game?.playerId && (action?.elapsed ?? 99) < 25,
            ),
        );
        await page.screenshot({ path: testInfo.outputPath('fighting.png') });

        await page.mouse.up();
        const player = game.world.actors.find(({ kind }) => kind === 'player');
        if (player) player.health = 1;
        await expect.poll(health, { timeout: 15_000 }).toBe(0);
        await page.screenshot({ path: testInfo.outputPath('dead.png') });
        await expect.poll(health).toBeGreaterThan(1);
        expect(errors).toEqual([]);
    });
}

test.describe('with monsters that bare hands can kill', () => {
    const { actors } = content;
    test.use({ changes: { actors: { ...actors, grunt: { ...actors.grunt, maxHealth: 40 } } } });

    test('kills a monster by aiming and holding the mouse button', async ({ page }) => {
        await page.goto('/?renderer=flat');
        await page.mouse.move(800, 360);
        await page.mouse.down();
        await expect.poll(async () => (await readWorld(page)).monsters.length).toBeGreaterThan(0);
        // Any of them will do: the first may keep its distance while others come and fight.
        const seen = new Set<number>();

        await expect
            .poll(
                async () => {
                    const { player, monsters } = await readWorld(page);
                    const offsets = monsters
                        .map(({ position }) => ({
                            x: position.x - player.position.x,
                            y: position.y - player.position.y,
                        }))
                        .sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y));
                    const [nearest] = offsets;
                    // The flat view draws 32 pixels per unit around the player. Stay inside the window.
                    if (nearest) {
                        const scale = Math.min(32, 300 / Math.hypot(nearest.x, nearest.y));
                        await page.mouse.move(640 + nearest.x * scale, 360 + nearest.y * scale);
                    }
                    for (const { id } of monsters) seen.add(id);
                    return monsters.length === seen.size;
                },
                { timeout: 20_000, intervals: [50] },
            )
            .toBe(false);
    });
});
