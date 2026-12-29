import { content } from '../../src/content/gameContent.ts';
import type { Game } from '../../src/server/game.ts';
import { getSkillSpeed } from '../../src/sim/actorStats.ts';
import { getIncrease, getSkillMix, getSkillValues, getStats } from '../../src/sim/stats.ts';
import { spawnActor } from '../../src/sim/world.ts';
import { expect, runCommand, test } from './fixtures.ts';

test.use({ spawns: false });

/** Puts these in the hands of the player. */
function arm(game: Game, main: string, off?: string, wearer = 'warden') {
    const own = game.world.actors.find(({ kind }) => kind === wearer);
    if (!own) throw new Error(`No ${wearer}`);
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
    await runCommand(page, 'class warden');
    await expect(page.locator('.slot[data-skill="aerialSlam"]')).toBeVisible();
    // Of one kind, as each kind has a variation of its own.
    const own = arm(game, 'flarePistol', 'nailGun');
    const slot = page.locator('.slot[data-skill="aerialSlamHandgun"]');
    await expect(slot).toBeVisible();
    const amounts = [0, 1].map((turn) => {
        const mix = getSkillMix(content, own, 'aerialSlamHandgun', turn);
        const { damage = 0 } = getSkillValues(content, own, 'aerialSlamHandgun', 0.5, turn);
        return Math.round(damage * getIncrease(content, own, getStats(content, own), mix));
    });
    expect(amounts[0]).not.toBe(amounts[1]);
    const text = (await slot.locator('.tooltip').textContent()) ?? '';
    for (const amount of amounts) expect(text).toMatch(new RegExp(`\\b${amount}\\b`));
});

test('the tooltip of Judgement says what two weapons deal together', async ({ page, game }) => {
    await page.goto('/?renderer=flat');
    await runCommand(page, 'class hexdealer');
    await expect(page.locator('.slot[data-skill="judgement"]')).toBeVisible();
    arm(game, 'flarePistol', 'nailGun', 'hexdealer');
    const tooltip = page.locator('.slot[data-skill="judgementHandgun"] .tooltip');
    await expect(tooltip).toContainText(/for \d+ \(.+\) and \d+ \(.+\) damage/);
    arm(game, 'flarePistol', 'harbourCutlass', 'hexdealer');
    await expect(tooltip).toContainText('Together with Judgement');
});

test('the character sheet says how fast Thrust or Thorn Shot is with a sword and a pistol', async ({
    page,
    game,
}) => {
    await page.goto('/?renderer=flat');
    await runCommand(page, 'class warden');
    await expect(page.locator('.slot[data-skill="aerialSlam"]')).toBeVisible();
    const own = arm(game, 'harbourCutlass', 'flarePistol');
    await page.keyboard.press('KeyI');
    const sheet = page.locator('#character');
    await expect(sheet).toContainText(/\d+–\d+ \/ \d+–\d+/);
    // Both weapons are weakly aligned, one with physical and the other with kinetic.
    const hands = sheet.locator('.hand');
    await expect(hands).toHaveText(['Main Hand alignment', 'Off Hand alignment']);
    await expect(sheet.locator('.alignment-bar')).toHaveCount(2);
    const speeds = ['aerialSlamSword', 'aerialSlamHandgun'].map(
        (skill) => `${Math.round(getSkillSpeed(content, own, 'now', skill) * 100)}%`,
    );
    const line = await sheet.textContent();
    const shown = /Attack Speed(\d+%)/.exec(line ?? '')?.[1];
    expect(speeds).toContain(shown);

    arm(game, 'harbourCutlass', 'harbourCutlass');
    await expect(hands).toHaveCount(0);
    await expect(sheet.locator('.alignment-bar')).toHaveCount(1);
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
        await runCommand(page, 'class warden');
        await expect(page.locator('.slot[data-skill="aerialSlam"]')).toBeVisible();
        const own = arm(game, 'harbourCutlass', 'fencingFoil');
        const at = { x: own.position.x + 3, y: own.position.y };
        spawnActor(game.world, content, 'targetDummy', at);
        await page.mouse.move(900, 350);
        await page.mouse.down();
        const pairs = [
            ['flarePistol', 'silverNeedle'],
            ['harbourCutlass', 'flarePistol'],
            ['silverNeedle', undefined],
            ['harbourCutlass', 'fencingFoil'],
        ] as const;
        for (let round = 0; round < 24; round++) {
            const [main, off] = pairs[round % pairs.length] ?? ['harbourCutlass'];
            arm(game, main, off);
            // Another kind of weapon stops an attack that winds up, so this leaves time for some to land.
            await page.waitForTimeout(400);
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
