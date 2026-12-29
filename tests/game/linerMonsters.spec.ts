import { content } from '../../src/content/gameContent.ts';
import { spawnActor } from '../../src/sim/world.ts';
import { expect, test } from './fixtures.ts';

test.use({ spawns: false });

for (const renderer of ['three', 'flat']) {
    test(`fights all four of the liner at once with the ${renderer} renderer`, async ({
        page,
        game,
    }, testInfo) => {
        const errors: string[] = [];
        page.on('pageerror', (error) => errors.push(error.message));
        page.on('console', (message) => {
            if (message.type() === 'error') errors.push(message.text());
        });
        await page.goto(`/?renderer=${renderer}`);
        const player = game.world.actors.find(({ kind }) => kind === 'player');
        if (!player) throw new Error('No player');
        // Everyone in turn would take too long here.
        game.world.auction = 'off';
        player.health = 1e6;
        const { x, y } = player.position;
        const kinds = ['waiter', 'couple', 'steamerTrunk', 'footsteps'];
        for (const [index, kind] of kinds.entries())
            spawnActor(game.world, content, kind, { x: x + 3 + index, y: y - 3 + index * 1.5 });

        // Each attacks, and the client sees it.
        const seen = new Set<string>();
        const look = async () => {
            const attacking = await page.evaluate(
                () =>
                    window.game?.world?.actors.flatMap(({ kind, action }) =>
                        action ? [kind] : [],
                    ) ?? [],
            );
            for (const kind of attacking) seen.add(kind);
            return kinds.every((kind) => seen.has(kind));
        };
        await expect.poll(look, { timeout: 30_000, intervals: [60] }).toBe(true);
        await page.screenshot({ path: testInfo.outputPath('liner.png') });
        expect(errors).toEqual([]);
    });
}
