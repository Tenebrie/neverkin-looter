import { content } from '../../src/content/gameContent.ts';
import { getMaxHealth } from '../../src/sim/actorStats.ts';
import { getActorDef } from '../../src/sim/content.ts';
import { giveBuff } from '../../src/sim/buffs.ts';
import { expect, openRift, test } from './fixtures.ts';
import { getSpotBesideRiftstone } from '../support/besideRiftstone.ts';

test.use({ spawns: false });

test('shows how a friend is doing, what dying means, and how a rift ends', async ({
    page,
    game,
    join,
}, testInfo) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text());
    });
    await page.goto('/');
    const players = () => game.world.actors.filter(({ kind }) => kind === 'player');
    const [self] = players();
    const friendPage = await join();
    const friend = players().find((actor) => actor !== self);
    if (!self || !friend) throw new Error('Not enough players');

    const bar = page.locator('.friend');
    const arrow = bar.locator('svg');
    await expect(bar).toHaveCount(1);
    await expect(arrow).toBeHidden();
    self.position = getSpotBesideRiftstone();
    await expect(page.getByText('Open a rift')).toBeVisible();
    await openRift(page);
    await expect.poll(() => game.world.rift).not.toBeNull();
    const boss = game.world.actors.find((actor) => getActorDef(content, actor).loot === 'boss');
    const { rift } = game.world;
    if (!boss || !rift) throw new Error('No boss');
    // Only the boss matters here, and it stays asleep.
    game.world.actors = [self, friend, boss];
    const { x, y } = boss.position;

    friend.position = { ...rift.dungeon.entrance };
    friend.health = 40;
    await expect(bar).toContainText('In the rift');
    await expect(arrow).toBeHidden();
    self.position = { x: x - 4, y: y + 3 };
    await expect(bar).not.toContainText('In the');
    await expect(arrow).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath('friend.png') });

    Object.assign(self, { health: 0, respawnIn: 90 });
    await expect(page.getByText('You return to the entrance')).toBeVisible();
    await page.waitForTimeout(500);
    await page.screenshot({ path: testInfo.outputPath('fallen.png') });
    await expect(page.getByText('You return to the entrance')).toBeHidden();

    self.position = { x: x - 4, y: y + 3 };
    friend.position = { x: x + 4, y: y + 3 };
    Object.assign(friend, { health: 0, respawnIn: 6000 });
    await expect(bar).toContainText('Fallen');
    boss.health = 0.01;
    giveBuff(content, boss, 'withered', self.id);
    await expect(page.locator('#victory')).toContainText(
        content.rift.getVictory?.(rift.tileset) ?? 'No victory',
    );
    await expect(friendPage.locator('#victory')).toContainText(/Rift completed in \d+:\d\d/);
    await page.waitForTimeout(700);
    await page.screenshot({ path: testInfo.outputPath('heart.png') });
    await page.waitForTimeout(900);
    await page.screenshot({ path: testInfo.outputPath('burst.png') });
    await page.waitForTimeout(700);
    await page.screenshot({ path: testInfo.outputPath('rain.png') });
    await expect(bar).not.toContainText('Fallen');
    // The boss may have brought them a level.
    expect(friend.health).toBe(getMaxHealth(content, friend));
    await expect(page.locator('#victory')).toBeHidden();
    expect(errors).toEqual([]);
});
