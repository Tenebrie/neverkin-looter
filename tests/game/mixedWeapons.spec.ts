import { content } from '../../src/content/gameContent.ts';
import type { Game } from '../../src/server/game.ts';
import { getSkillSpeed } from '../../src/sim/actorStats.ts';
import {
    getIncrease,
    getLane,
    getSkillMix,
    getSkillValues,
    getStats,
} from '../../src/sim/stats.ts';
import { spawnActor } from '../../src/sim/world.ts';
import { expect, runCommand, test } from './fixtures.ts';

test.use({ spawns: false });

/** Puts these in the hands of the Sentinel. */
function arm(game: Game, main: string, off?: string) {
    const own = game.world.actors.find(({ kind }) => kind === 'sentinel');
    if (!own) throw new Error('No Sentinel');
    const mainHand = { id: game.world.nextId++, kind: main };
    own.inventory = {
        bag: [],
        worn: {
            mainHand,
            ...(off !== undefined && { offHand: { id: game.world.nextId++, kind: off } }),
        },
    };
    return own;
}

test('the tooltip of a shot says what either of two different weapons deals', async ({
    page,
    game,
}) => {
    await page.goto('/?renderer=flat');
    await runCommand(page, 'class sentinel');
    await expect(page.locator('.slot[data-skill="spearThrust"]')).toBeVisible();
    const own = arm(game, 'flarePistol', 'tarotDeck');
    const slot = page.locator('.slot[data-skill="thornShot"]');
    await expect(slot).toBeVisible();
    const amounts = [0, 1].map((turn) => {
        const lane = getLane(content, own, 'thornShot', turn);
        const mix = getSkillMix(content, own, 'thornShot');
        const { damage = 0 } = getSkillValues(content, own, 'thornShot', 0.5, turn);
        return Math.round(damage * getIncrease(getStats(content, own), lane, mix));
    });
    expect(amounts[0]).not.toBe(amounts[1]);
    const text = (await slot.locator('.tooltip').textContent()) ?? '';
    for (const amount of amounts) expect(text).toMatch(new RegExp(`\\b${amount}\\b`));
});

test('the character sheet says how fast Thrust or Thorn Shot is with a sword and a pistol', async ({
    page,
    game,
}) => {
    await page.goto('/?renderer=flat');
    await runCommand(page, 'class sentinel');
    await expect(page.locator('.slot[data-skill="spearThrust"]')).toBeVisible();
    const own = arm(game, 'harbourCutlass', 'flarePistol');
    await page.keyboard.press('KeyI');
    const sheet = page.locator('#character');
    await expect(sheet).toContainText('9–12 / 10–14');
    const speeds = ['spearThrust', 'thornShot'].map(
        (skill) => `${Math.round(getSkillSpeed(content, own, skill) * 100)}%`,
    );
    const line = await sheet.textContent();
    const shown = /Attack Speed(\d+%)/.exec(line ?? '')?.[1];
    expect(speeds).toContain(shown);
});

test.describe('under lag', () => {
    test.use({ lag: 150 });
    test('weapons that change in the middle of attacks cause no errors', async ({
        page,
        game,
        join,
    }) => {
        const errors: string[] = [];
        const friend = await join();
        for (const one of [page, friend])
            one.on('pageerror', (error) => errors.push(error.message));
        await page.goto('/');
        await runCommand(page, 'class sentinel');
        await expect(page.locator('.slot[data-skill="spearThrust"]')).toBeVisible();
        const own = arm(game, 'harbourCutlass', 'paringKnife');
        const at = { x: own.position.x + 3, y: own.position.y };
        spawnActor(game.world, content, 'targetDummy', at);
        await page.mouse.move(900, 350);
        await page.mouse.down();
        const pairs = [
            ['flarePistol', 'tarotDeck'],
            ['harbourCutlass', 'flarePistol'],
            ['silverNeedle', undefined],
            ['hatchet', 'paringKnife'],
        ] as const;
        for (let round = 0; round < 24; round++) {
            const [main, off] = pairs[round % pairs.length] ?? ['hatchet'];
            arm(game, main, off);
            await page.waitForTimeout(230);
        }
        await page.mouse.up();
        const swingsIn = (one: typeof page) =>
            one.evaluate(
                (id) => window.game?.world.actors.find((actor) => actor.id === id)?.swings,
                own.id,
            );
        await expect.poll(() => own.action).toBeNull();
        expect(own.swings).toBeGreaterThan(8);
        await expect.poll(() => swingsIn(page)).toBe(own.swings);
        expect(errors).toEqual([]);
    });
});
