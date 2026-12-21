import { spawnActor } from '../../src/sim/world.ts';
import { getSkillIn } from '../../src/sim/skills.ts';
import { SLOTS } from '../../src/client/bindings.ts';
import { content } from '../../src/content/gameContent.ts';
import { expect, test, untilFree, untilUsed } from './fixtures.ts';

// Browsers only offer WebGPU on localhost and HTTPS, so players on a network get WebGL 2.
for (const backend of ['WebGPU if available', 'WebGL 2']) {
    test(`draws every ability without errors using ${backend}`, async ({
        page,
        game,
    }, testInfo) => {
        const errors: string[] = [];
        page.on('pageerror', (error) => errors.push(error.message));
        page.on('console', (message) => {
            if (message.type() === 'error') errors.push(message.text());
        });
        if (backend === 'WebGL 2') {
            await page.addInitScript(() =>
                Object.defineProperty(navigator, 'gpu', { value: undefined }),
            );
        }
        await page.goto('/');
        // However long this takes, the monsters don't wear the player down, as a fallen one can't
        // use skills.
        const player = game.world.actors.find(({ kind }) => kind === 'player');
        if (!player) throw new Error('No player');
        player.health = 1e6;
        await page.mouse.move(800, 330);
        for (const { code, slot } of SLOTS) {
            const skill = getSkillIn(content.actors.player, slot);
            if (skill === undefined) continue;
            for (const x of [1.5, 2, 2.5]) spawnActor(game.world, content, 'grunt', { x, y: 0 });
            const isMouse = code === 'Mouse0';
            await (isMouse ? page.mouse.down() : page.keyboard.down(code));
            await untilUsed(page, skill);
            await (isMouse ? page.mouse.up() : page.keyboard.up(code));
            await page.screenshot({ path: testInfo.outputPath(`${skill}.png`) });
            // The next one can't begin before this has ended.
            await untilFree(page);
        }
        // Long enough for the last explosions.
        const { tick } = game.world;
        await expect.poll(() => game.world.tick, { timeout: 15_000 }).toBeGreaterThan(tick + 120);
        expect(errors).toEqual([]);
    });
}
