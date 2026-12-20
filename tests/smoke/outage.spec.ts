import { expect, test } from './fixtures.ts';

test.use({ spawns: false });

test('waits for a server that stops answering, and then goes on at once', async ({
    page,
    game,
}) => {
    await page.goto('/?renderer=flat');
    const own = () => game.world.actors.find(({ kind }) => kind === 'player');
    const shownX = () =>
        page.evaluate(() => {
            const { world, playerId } = window.game ?? {};
            return world?.actors.find(({ id }) => id === playerId)?.position.x ?? 0;
        });

    // Like a computer that sleeps: time passes, but nothing happens.
    const tick = game.tick.bind(game);
    game.tick = () => {
        game.skip(1);
        return Promise.resolve();
    };
    await page.keyboard.down('KeyD');
    await expect(page.getByText('Connecting...')).toBeVisible();
    await page.keyboard.up('KeyD');
    const { x: before = 0 } = own()?.position ?? {};

    game.tick = tick;
    await expect(page.getByText('Connecting...')).toBeHidden();
    // What we did before it was noticed still counts.
    await expect.poll(() => own()?.position.x ?? 0).toBeGreaterThan(before + 5);
    await expect.poll(async () => Math.abs((await shownX()) - (own()?.position.x ?? 0))).toBe(0);

    const { y } = own()?.position ?? { y: 0 };
    await page.keyboard.down('KeyS');
    await expect.poll(() => own()?.position.y ?? 0, { timeout: 500 }).toBeGreaterThan(y + 0.5);
    await page.keyboard.up('KeyS');
});
