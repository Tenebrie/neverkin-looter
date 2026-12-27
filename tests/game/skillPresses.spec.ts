import type { Page } from '@playwright/test';
import { content } from '../../src/content/gameContent.ts';
import { giveBuff } from '../../src/sim/buffs.ts';
import { getSkillChoice, placeSkill } from '../../src/sim/skillChoice.ts';
import type { Actor } from '../../src/sim/world.ts';
import type { Game } from '../../src/server/game.ts';
import { interrupt } from '../../src/sim/skills.ts';
import { expect, layOut, test, untilFree } from './fixtures.ts';

// How skill presses are remembered, see `createSkillPresses`.

test.use({ spawns: false, changes: { levels: { ...content.levels, start: 3 } } });

const find = (game: Game, kind: string): Actor => {
    const found = game.world.actors.find((actor) => actor.kind === kind);
    if (!found) throw new Error(`No ${kind}`);
    return found;
};

const start = async (page: Page, game: Game, kind: string) => {
    await page.addInitScript((it) => {
        localStorage.setItem('entailorment-class', it);
    }, kind);
    await page.goto('/?renderer=flat');
    await page.mouse.move(900, 350);
    await expect.poll(() => game.world.actors.some((actor) => actor.kind === kind)).toBe(true);
    return find(game, kind);
};

test('a channelled skill ends when its key is up, also if it was tapped twice', async ({
    page,
    game,
}) => {
    const briar = await start(page, game, 'warden');
    briar.chosenSkills = placeSkill(getSkillChoice(content, briar), 'stampede', 'dodge');
    /** How many ticks she runs after this many taps, with the key up at the end of each. */
    const run = async (taps: number) => {
        briar.position = { x: -5, y: 0 };
        briar.cooldowns = {};
        giveBuff(content, briar, 'sap', briar.id, { stacks: 100 });
        await page.waitForTimeout(500);
        await untilFree(page);
        await page.keyboard.press('Space');
        await expect.poll(() => briar.action?.skill, { intervals: [5] }).toBe('stampede');
        const { tick } = game.world;
        for (let tap = 1; tap < taps; tap++) await page.keyboard.press('Space');
        await expect.poll(() => briar.action, { intervals: [5] }).toBeNull();
        return game.world.tick - tick;
    };
    const once = await run(1);
    const twice = await run(2);
    // What a press was remembered for before is 18 ticks.
    expect(twice).toBeLessThan(once + 25);
});

for (const lag of [0, 100])
    test.describe(`with ${lag} ms of lag`, () => {
        test.use({ lag });
        test('one press attacks once, also if the skill before it was interrupted', async ({
            page,
            game,
        }) => {
            const player = await start(page, game, 'player');
            await untilFree(page);
            await page.keyboard.press('KeyT');
            await expect.poll(() => player.action?.skill, { intervals: [5] }).toBe('recall');
            const { luck } = player;
            await page.mouse.click(900, 350);
            // Soon enough for the click to be remembered still.
            await page.waitForTimeout(120);
            expect(player.action?.skill).toBe('recall');
            // What a hit does to it, which only the server knows of.
            interrupt(content, player);
            await page.waitForTimeout(2000);
            expect(player.luck - luck).toBe(1);
        });
    });

test('walks to an item that was clicked just after a skill was pressed', async ({ page, game }) => {
    const player = await start(page, game, 'player');
    layOut(game, player.id, [{ kind: 'ropeBelt' }], {
        x: player.position.x + 5,
        y: player.position.y,
    });
    const label = page.locator('.drop-label').first();
    await expect(label).toBeVisible();
    await untilFree(page);
    await page.keyboard.press('KeyT');
    await expect.poll(() => player.action?.skill, { intervals: [5] }).toBe('recall');
    await page.keyboard.press('KeyQ');
    const { x } = player.position;
    await label.click();
    await page.waitForTimeout(1000);
    expect(player.position.x - x).toBeGreaterThan(1);
});
