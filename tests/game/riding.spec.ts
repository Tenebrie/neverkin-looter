import type { Page } from '@playwright/test';
import { rollItem } from '../../src/sim/affixes.ts';
import { content } from '../../src/content/gameContent.ts';
import { createRng } from '../../src/sim/rng.ts';
import { expect, runCommand, test } from './fixtures.ts';

test.use({ lag: 100, spawns: false });

const ownId = (page: Page) => page.evaluate(() => window.game?.playerId);

/** Of the top-down view, which has the player in the middle. */
const PIXELS_PER_UNIT = 32;
/** Where a page draws someone, in pixels. */
const spotOf = (page: Page, id: number) =>
    page.evaluate(
        ([wanted, scale]) => {
            const { world, playerId } = window.game ?? {};
            const [at, own] = [wanted, playerId].map(
                (one) => world?.actors.find((actor) => actor.id === one)?.position,
            );
            if (!at || !own) throw new Error('They should both be there');
            return {
                x: window.innerWidth / 2 + (at.x - own.x) * scale,
                y: window.innerHeight / 2 + (at.y - own.y) * scale,
            };
        },
        [id, PIXELS_PER_UNIT] as const,
    );

test('a friend hops on with a click, is carried along, and hops off again', async ({
    page,
    game,
    join,
}) => {
    await page.goto('/?renderer=flat');
    const friend = await join();
    await runCommand(page, 'class sentinel');
    await runCommand(friend, 'class hexdealer');
    const [mountId, riderId] = [await ownId(page), await ownId(friend)];
    const find = (id: number | undefined) => {
        const actor = game.world.actors.find((one) => one.id === id);
        if (!actor) throw new Error('They should both be there');
        return actor;
    };
    const [mount, rider] = [find(mountId), find(riderId)];
    mount.inventory = {
        bag: [],
        worn: { back: { id: 900, ...rollItem(content, 'highHorse', 1, 'rare', createRng(1)) } },
    };
    rider.position = { x: mount.position.x + 5, y: mount.position.y };
    const click = async () => {
        const { x, y } = await spotOf(friend, mount.id);
        await friend.mouse.move(x, y);
        await friend.waitForTimeout(150);
        await friend.mouse.down();
        await friend.mouse.up();
    };

    // From too far away, they walk there first.
    await friend.waitForTimeout(400);
    await click();
    await expect.poll(() => rider.ridesOn).toBe(mount.id);

    const from = mount.position.x;
    await page.keyboard.down('KeyD');
    await friend.keyboard.down('KeyA');
    await expect.poll(() => mount.position.x).toBeGreaterThan(from + 3);
    expect(rider.position).toEqual(mount.position);
    // Nobody sees them trail behind.
    for (const viewer of [page, friend]) {
        const apart = await viewer.evaluate(
            ([one, other]) => {
                const actors = window.game?.world.actors ?? [];
                const [a, b] = [one, other].map(
                    (id) => actors.find((actor) => actor.id === id)?.position,
                );
                return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : Infinity;
            },
            [mount.id, rider.id],
        );
        expect(apart).toBeLessThan(1);
    }
    await page.keyboard.up('KeyD');
    await friend.keyboard.up('KeyA');

    await friend.waitForTimeout(400);
    await click();
    await expect.poll(() => rider.ridesOn).toBeUndefined();

    // The key does the same, once they know that they stand.
    await friend.waitForFunction(() => {
        const { world, playerId } = window.game ?? {};
        const own = world?.actors.find(({ id }) => id === playerId);
        return own && own.ridesOn === undefined;
    });
    await friend.keyboard.press('KeyF');
    await expect.poll(() => rider.ridesOn).toBe(mount.id);
    mount.inventory = { bag: [], worn: {} };
    await expect.poll(() => rider.ridesOn).toBeUndefined();
});
