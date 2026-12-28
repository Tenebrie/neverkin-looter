import type { Page } from '@playwright/test';
import type { Game } from '../../src/server/game.ts';
import { expect, readPosition, runCommand, test } from './fixtures.ts';

test.use({ spawns: false });

/** Attacks the closest of a pack, over and over, until this holds. */
async function fightUntil(page: Page, game: Game, pen: number, check: () => boolean) {
    await page.mouse.down();
    await expect
        .poll(
            async () => {
                const { x, y } = await readPosition(page);
                const [closest] = game.world.actors
                    .filter((actor) => actor.pen === pen && actor.health > 0)
                    .map(({ position }) => ({ x: position.x - x, y: position.y - y }))
                    .sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y));
                const { width, height } = page.viewportSize() ?? { width: 1280, height: 720 };
                // The flat view draws 32 pixels per unit around the player, in the middle of the window.
                if (closest)
                    await page.mouse.move(width / 2 + closest.x * 32, height / 2 + closest.y * 32);
                return check();
            },
            { timeout: 20_000, intervals: [30] },
        )
        .toBe(true);
    await page.mouse.up();
}

test('the gym has a pack that wakes when hit and comes back twice, and one leaves it as a rift', async ({
    page,
    game,
}) => {
    await page.goto('/?renderer=flat');
    expect(await runCommand(page, 'gym drownedHarbour --level 1')).toContain('at level 1');
    await expect.poll(async () => (await readPosition(page)).x).toBeGreaterThan(900);
    await expect(page.locator('#rift-level')).toHaveText('Training level 1');
    await expect(page.locator('.overhead', { hasText: 'Grunt' })).toHaveCount(1);
    await runCommand(page, 'god');

    const { pens = [] } = game.world.rift?.training ?? {};
    const index = pens.findIndex(({ pack }) => pack === 'grunt');
    const area = pens[index]?.area;
    const player = game.world.actors.find(({ kind }) => kind === 'player');
    if (!area || !player) throw new Error('No pen, or nobody to walk into it');
    const listPack = () => game.world.actors.filter(({ pen }) => pen === index);
    const { experience } = player;
    for (let round = 0; round < 2; round++) {
        // Right beside the first one, who doesn't mind.
        const before = listPack().map(({ id }) => id);
        const [first] = listPack();
        if (!first) throw new Error('Nobody there');
        player.position = { x: first.position.x - 1.2, y: first.position.y };
        await page.waitForTimeout(500);
        expect(listPack().every(({ asleep }) => asleep)).toBe(true);
        await fightUntil(page, game, index, () =>
            listPack().every(({ id }) => !before.includes(id)),
        );
        expect(listPack().length).toBeGreaterThan(0);
        // Or the last swing would still go on beside those of the next round.
        await expect.poll(() => player.action).toBeNull();
        // It may still have hit someone. Outside, everybody forgets about it.
        await runCommand(page, 'gym drownedHarbour --level 1');
        await expect.poll(() => listPack().every(({ asleep }) => asleep)).toBe(true);
    }
    expect(player.experience).toBe(experience);
    expect(game.world.drops).toEqual([]);

    await page.keyboard.press('KeyT');
    await expect.poll(async () => (await readPosition(page)).x).toBeLessThan(100);
    await expect(page.locator('.overhead', { hasText: 'Grunt' })).toHaveCount(0);
});
