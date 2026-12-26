import { content } from '../../src/content/gameContent.ts';
import { spawnActor } from '../../src/sim/world.ts';
import { expect, test } from './fixtures.ts';

test.use({ spawns: false });

for (const renderer of ['three', 'flat']) {
    test(`fights all four of Wetfield at once with the ${renderer} renderer`, async ({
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
        const add = (kind: string, right: number, down: number) =>
            spawnActor(game.world, content, kind, { x: x + right, y: y + down });
        const pack = {
            browser: add('browser', 4, -2),
            stray: add('stray', 6, 0),
            vendling: add('vendling', 7, 2),
            floorModel: add('floorModel', 3, 2),
        };

        // Each does what only it does, and the client sees it.
        const seen = new Set<string>();
        const wanted = ['everythingMustGo', 'checkout', 'refreshments', 'unfold'];
        let wasCarried = false;
        const look = async () => {
            pack.browser.health = Math.min(pack.browser.health, 30);
            const now = await page.evaluate(() => ({
                skills: window.game?.world?.actors.map(({ action }) => action?.skill) ?? [],
                carried: window.game?.world?.actors.some((one) => one.carriedBy !== undefined),
            }));
            for (const skill of now.skills) if (skill) seen.add(skill);
            wasCarried ||= now.carried === true;
            return wasCarried && wanted.every((skill) => seen.has(skill));
        };
        // Someone who is hit makes the machine think of drinks.
        await page.mouse.move(800, 330);
        await page.mouse.down();
        await expect.poll(look, { timeout: 60_000, intervals: [60] }).toBe(true);
        await page.mouse.up();
        await page.screenshot({ path: testInfo.outputPath('pack.png') });

        // All of them can be beaten.
        for (const one of Object.values(pack)) one.health = 0.1;
        await page.mouse.down();
        for (const one of Object.values(pack)) {
            const isGone = () => !game.world.actors.includes(one);
            await expect
                .poll(
                    () => {
                        one.health = Math.min(one.health, 0.1);
                        one.position = { x: player.position.x + 1.2, y: player.position.y - 0.4 };
                        return isGone();
                    },
                    { timeout: 20_000 },
                )
                .toBe(true);
        }
        await page.mouse.up();
        expect(errors).toEqual([]);
    });
}
